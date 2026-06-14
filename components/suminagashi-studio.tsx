"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BreathIcon,
  DropIcon,
  RakeIcon,
  ResetIcon,
  UndoIcon,
} from "./icons";

type Tool = "ink" | "breath" | "rake";

type FluidSnapshot = {
  u: Float32Array;
  v: Float32Array;
  red: Float32Array;
  green: Float32Array;
  blue: Float32Array;
  density: Float32Array;
};

type FluidControls = {
  reset: () => void;
  undo: () => boolean;
};

const COLORS = ["#1f1e1b", "#8f2831", "#31565d", "#bb7a3b", "#556046"];
const PAPER_RGB = [242, 238, 229] as const;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function pigmentFromHex(hex: string) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const rgb = [(value >> 16) & 255, (value >> 8) & 255, value & 255];

  return rgb.map((channel) => {
    const reflectance = clamp((channel + 12) / 267, 0.025, 0.98);
    return -Math.log(reflectance);
  }) as [number, number, number];
}

class FluidField {
  width: number;
  height: number;
  size: number;
  u: Float32Array;
  v: Float32Array;
  uNext: Float32Array;
  vNext: Float32Array;
  red: Float32Array;
  green: Float32Array;
  blue: Float32Array;
  density: Float32Array;
  redNext: Float32Array;
  greenNext: Float32Array;
  blueNext: Float32Array;
  densityNext: Float32Array;
  pressure: Float32Array;
  pressureNext: Float32Array;
  divergence: Float32Array;
  curl: Float32Array;
  history: FluidSnapshot[] = [];
  elapsed = 0;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.size = width * height;
    this.u = new Float32Array(this.size);
    this.v = new Float32Array(this.size);
    this.uNext = new Float32Array(this.size);
    this.vNext = new Float32Array(this.size);
    this.red = new Float32Array(this.size);
    this.green = new Float32Array(this.size);
    this.blue = new Float32Array(this.size);
    this.density = new Float32Array(this.size);
    this.redNext = new Float32Array(this.size);
    this.greenNext = new Float32Array(this.size);
    this.blueNext = new Float32Array(this.size);
    this.densityNext = new Float32Array(this.size);
    this.pressure = new Float32Array(this.size);
    this.pressureNext = new Float32Array(this.size);
    this.divergence = new Float32Array(this.size);
    this.curl = new Float32Array(this.size);
  }

  index(x: number, y: number) {
    return x + y * this.width;
  }

  sample(field: Float32Array, x: number, y: number) {
    const px = clamp(x, 0.5, this.width - 1.5);
    const py = clamp(y, 0.5, this.height - 1.5);
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const x1 = x0 + 1;
    const y1 = y0 + 1;
    const tx = px - x0;
    const ty = py - y0;
    const top =
      field[this.index(x0, y0)] * (1 - tx) +
      field[this.index(x1, y0)] * tx;
    const bottom =
      field[this.index(x0, y1)] * (1 - tx) +
      field[this.index(x1, y1)] * tx;
    return top * (1 - ty) + bottom * ty;
  }

  snapshot() {
    this.history.push({
      u: this.u.slice(),
      v: this.v.slice(),
      red: this.red.slice(),
      green: this.green.slice(),
      blue: this.blue.slice(),
      density: this.density.slice(),
    });
    if (this.history.length > 12) this.history.shift();
  }

  undo() {
    const previous = this.history.pop();
    if (!previous) return false;
    this.u.set(previous.u);
    this.v.set(previous.v);
    this.red.set(previous.red);
    this.green.set(previous.green);
    this.blue.set(previous.blue);
    this.density.set(previous.density);
    return this.hasInk();
  }

  reset() {
    this.u.fill(0);
    this.v.fill(0);
    this.red.fill(0);
    this.green.fill(0);
    this.blue.fill(0);
    this.density.fill(0);
    this.history = [];
  }

  hasInk() {
    for (let i = 0; i < this.size; i += 19) {
      if (this.density[i] > 0.008) return true;
    }
    return false;
  }

  addDrop(x: number, y: number, radius: number, pigment: number[]) {
    this.snapshot();
    const minX = Math.max(1, Math.floor(x - radius * 2.8));
    const maxX = Math.min(this.width - 2, Math.ceil(x + radius * 2.8));
    const minY = Math.max(1, Math.floor(y - radius * 2.8));
    const maxY = Math.min(this.height - 2, Math.ceil(y + radius * 2.8));
    const phase = Math.random() * Math.PI * 2;
    const spin = (Math.random() - 0.5) * 0.6;

    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const dx = px - x;
        const dy = py - y;
        const angle = Math.atan2(dy, dx);
        const wobble =
          1 +
          Math.sin(angle * 3 + phase) * 0.11 +
          Math.sin(angle * 7 - phase * 1.7) * 0.055;
        const distance = Math.hypot(dx, dy) / wobble;
        const index = this.index(px, py);

        if (distance < radius * 1.35) {
          const core = 1 - clamp(distance / (radius * 1.35), 0, 1);
          const film = Math.pow(core, 0.42) * 0.78;
          this.red[index] += pigment[0] * film;
          this.green[index] += pigment[1] * film;
          this.blue[index] += pigment[2] * film;
          this.density[index] += film;
        }

        if (distance < radius * 2.8 && distance > 0.1) {
          const wave = Math.exp(
            -Math.pow((distance - radius * 1.15) / (radius * 0.9), 2),
          );
          const nx = dx / distance;
          const ny = dy / distance;
          const impulse = wave * (0.7 + radius * 0.035);
          this.u[index] += nx * impulse - ny * spin * wave;
          this.v[index] += ny * impulse + nx * spin * wave;
        }
      }
    }
  }

  addForce(
    x: number,
    y: number,
    dx: number,
    dy: number,
    radius: number,
    turbulence: number,
  ) {
    const minX = Math.max(1, Math.floor(x - radius));
    const maxX = Math.min(this.width - 2, Math.ceil(x + radius));
    const minY = Math.max(1, Math.floor(y - radius));
    const maxY = Math.min(this.height - 2, Math.ceil(y + radius));

    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const rx = px - x;
        const ry = py - y;
        const distance = Math.hypot(rx, ry);
        if (distance >= radius) continue;
        const falloff = Math.pow(1 - distance / radius, 2);
        const index = this.index(px, py);
        const curl = turbulence * falloff;
        this.u[index] += dx * falloff - ry * curl;
        this.v[index] += dy * falloff + rx * curl;
      }
    }
  }

  project(iterations = 14) {
    const { width, height } = this;
    this.pressure.fill(0);

    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const i = this.index(x, y);
        this.divergence[i] =
          -0.5 *
          (this.u[i + 1] -
            this.u[i - 1] +
            this.v[i + width] -
            this.v[i - width]);
      }
    }

    for (let iteration = 0; iteration < iterations; iteration += 1) {
      for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
          const i = this.index(x, y);
          this.pressureNext[i] =
            (this.divergence[i] +
              this.pressure[i - 1] +
              this.pressure[i + 1] +
              this.pressure[i - width] +
              this.pressure[i + width]) *
            0.25;
        }
      }
      [this.pressure, this.pressureNext] = [
        this.pressureNext,
        this.pressure,
      ];
    }

    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const i = this.index(x, y);
        this.u[i] -= 0.5 * (this.pressure[i + 1] - this.pressure[i - 1]);
        this.v[i] -=
          0.5 * (this.pressure[i + width] - this.pressure[i - width]);
      }
    }
  }

  addVorticity(dt: number) {
    const { width, height } = this;
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const i = this.index(x, y);
        this.curl[i] =
          0.5 *
          (this.v[i + 1] -
            this.v[i - 1] -
            this.u[i + width] +
            this.u[i - width]);
      }
    }

    for (let y = 2; y < height - 2; y += 1) {
      for (let x = 2; x < width - 2; x += 1) {
        const i = this.index(x, y);
        let nx =
          Math.abs(this.curl[i + 1]) - Math.abs(this.curl[i - 1]);
        let ny =
          Math.abs(this.curl[i + width]) - Math.abs(this.curl[i - width]);
        const length = Math.hypot(nx, ny) + 0.0001;
        nx /= length;
        ny /= length;
        const force = this.curl[i] * 0.19 * dt;
        this.u[i] += ny * force;
        this.v[i] -= nx * force;
      }
    }
  }

  advectVelocity(dt: number) {
    const { width, height } = this;
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const i = this.index(x, y);
        const backX = x - this.u[i] * dt;
        const backY = y - this.v[i] * dt;
        this.uNext[i] = this.sample(this.u, backX, backY) * 0.996;
        this.vNext[i] = this.sample(this.v, backX, backY) * 0.996;
      }
    }
    [this.u, this.uNext] = [this.uNext, this.u];
    [this.v, this.vNext] = [this.vNext, this.v];
  }

  advectPigment(dt: number) {
    const { width, height } = this;
    const diffusion = 0.035;

    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const i = this.index(x, y);
        const backX = x - this.u[i] * dt;
        const backY = y - this.v[i] * dt;

        const r = this.sample(this.red, backX, backY);
        const g = this.sample(this.green, backX, backY);
        const b = this.sample(this.blue, backX, backY);
        const d = this.sample(this.density, backX, backY);

        this.redNext[i] =
          (r +
            diffusion *
              (this.red[i - 1] +
                this.red[i + 1] +
                this.red[i - width] +
                this.red[i + width] -
                4 * r)) *
          0.99982;
        this.greenNext[i] =
          (g +
            diffusion *
              (this.green[i - 1] +
                this.green[i + 1] +
                this.green[i - width] +
                this.green[i + width] -
                4 * g)) *
          0.99982;
        this.blueNext[i] =
          (b +
            diffusion *
              (this.blue[i - 1] +
                this.blue[i + 1] +
                this.blue[i - width] +
                this.blue[i + width] -
                4 * b)) *
          0.99982;
        this.densityNext[i] =
          (d +
            diffusion *
              (this.density[i - 1] +
                this.density[i + 1] +
                this.density[i - width] +
                this.density[i + width] -
                4 * d)) *
          0.9997;
      }
    }

    [this.red, this.redNext] = [this.redNext, this.red];
    [this.green, this.greenNext] = [this.greenNext, this.green];
    [this.blue, this.blueNext] = [this.blueNext, this.blue];
    [this.density, this.densityNext] = [
      this.densityNext,
      this.density,
    ];
  }

  step(dt: number) {
    this.elapsed += dt;

    // A near-imperceptible current keeps the water alive after the gesture ends.
    const cx = this.width * (0.5 + Math.sin(this.elapsed * 0.011) * 0.16);
    const cy = this.height * (0.48 + Math.cos(this.elapsed * 0.009) * 0.13);
    this.addForce(
      cx,
      cy,
      Math.sin(this.elapsed * 0.027) * 0.004,
      Math.cos(this.elapsed * 0.021) * 0.004,
      Math.min(this.width, this.height) * 0.32,
      0.000035,
    );

    this.addVorticity(dt);
    this.project();
    this.advectVelocity(dt);
    this.project(10);
    this.advectPigment(dt);
  }
}

function SuminagashiCanvas({
  color,
  tool,
  size,
  desktopPointerActive,
  controlsRef,
  onInkState,
}: {
  color: string;
  tool: Tool;
  size: number;
  desktopPointerActive: boolean;
  controlsRef: React.MutableRefObject<FluidControls | null>;
  onInkState: (hasInk: boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<FluidField | null>(null);
  const imageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef({ x: 0, y: 0, time: 0 });
  const propsRef = useRef({ color, tool, size });
  propsRef.current = { color, tool, size };

  const render = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      field: FluidField,
      width: number,
      height: number,
    ) => {
      const imageCanvas =
        imageCanvasRef.current ?? document.createElement("canvas");
      imageCanvasRef.current = imageCanvas;
      if (
        imageCanvas.width !== field.width ||
        imageCanvas.height !== field.height
      ) {
        imageCanvas.width = field.width;
        imageCanvas.height = field.height;
      }
      const imageCtx = imageCanvas.getContext("2d");
      if (!imageCtx) return;
      const image = imageCtx.createImageData(field.width, field.height);

      for (let i = 0; i < field.size; i += 1) {
        const density = Math.max(0, field.density[i]);
        const edge =
          density > 0.006
            ? clamp(
                Math.abs(
                  density -
                    field.density[Math.max(0, i - 1)] +
                    density -
                    field.density[Math.min(field.size - 1, i + 1)],
                ) * 0.2,
                0,
                0.08,
              )
            : 0;
        const strength = 0.72 + edge;
        const offset = i * 4;
        image.data[offset] = clamp(
          PAPER_RGB[0] * Math.exp(-field.red[i] * strength),
          12,
          255,
        );
        image.data[offset + 1] = clamp(
          PAPER_RGB[1] * Math.exp(-field.green[i] * strength),
          10,
          255,
        );
        image.data[offset + 2] = clamp(
          PAPER_RGB[2] * Math.exp(-field.blue[i] * strength),
          8,
          255,
        );
        image.data[offset + 3] = 255;
      }

      imageCtx.putImageData(image, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(imageCanvas, 0, 0, width, height);
    },
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let lastTime = performance.now();
    let accumulator = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const gridWidth = clamp(Math.round(rect.width / 5), 76, 220);
      const gridHeight = clamp(
        Math.round(gridWidth * (rect.height / rect.width)),
        76,
        180,
      );
      fieldRef.current = new FluidField(gridWidth, gridHeight);
      onInkState(false);
    };

    controlsRef.current = {
      reset: () => {
        fieldRef.current?.reset();
        onInkState(false);
      },
      undo: () => {
        const hasInk = fieldRef.current?.undo() ?? false;
        onInkState(hasInk);
        return hasInk;
      },
    };

    const animate = (time: number) => {
      const field = fieldRef.current;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const elapsed = Math.min(40, time - lastTime);
      lastTime = time;
      accumulator += elapsed;

      if (field) {
        while (accumulator >= 16.67) {
          field.step(0.72);
          accumulator -= 16.67;
        }
        render(ctx, field, width, height);
      }
      frameRef.current = requestAnimationFrame(animate);
    };

    resize();
    window.addEventListener("resize", resize);
    frameRef.current = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener("resize", resize);
      controlsRef.current = null;
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [controlsRef, onInkState, render]);

  const gridPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const field = fieldRef.current;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!field) return { x: 0, y: 0 };
    return {
      x: ((event.clientX - rect.left) / rect.width) * field.width,
      y: ((event.clientY - rect.top) / rect.height) * field.height,
    };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const field = fieldRef.current;
    if (
      !field ||
      (!desktopPointerActive && event.pointerType !== "touch")
    ) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    const point = gridPoint(event);
    lastRef.current = { ...point, time: performance.now() };

    if (propsRef.current.tool === "ink") {
      const radius =
        1.5 + (propsRef.current.size / 72) * Math.min(field.width, field.height) * 0.055;
      field.addDrop(
        point.x,
        point.y,
        radius,
        pigmentFromHex(propsRef.current.color),
      );
      onInkState(true);
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const field = fieldRef.current;
    if (
      !field ||
      !drawingRef.current ||
      (!desktopPointerActive && event.pointerType !== "touch")
    ) {
      return;
    }
    const point = gridPoint(event);
    const last = lastRef.current;
    const dx = point.x - last.x;
    const dy = point.y - last.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.3) return;

    if (propsRef.current.tool === "ink") {
      if (distance > 2.2) {
        const radius =
          1.2 +
          (propsRef.current.size / 72) *
            Math.min(field.width, field.height) *
            0.042;
        field.addDrop(
          point.x,
          point.y,
          radius,
          pigmentFromHex(propsRef.current.color),
        );
      }
    } else {
      const isBreath = propsRef.current.tool === "breath";
      const radius =
        (isBreath ? 8 : 3.2) +
        (propsRef.current.size / 72) * (isBreath ? 10 : 5);
      const speed = clamp(0.45 + distance * 0.34, 0.45, 2.6);
      field.addForce(
        point.x,
        point.y,
        dx * speed,
        dy * speed,
        radius,
        isBreath ? 0.0025 : 0.018 * (dx >= 0 ? 1 : -1),
      );
    }

    lastRef.current = { ...point, time: performance.now() };
    onInkState(true);
  };

  const stopDrawing = () => {
    drawingRef.current = false;
  };

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 z-[1] h-full w-full touch-none ${
        desktopPointerActive ? "" : "md:pointer-events-none"
      }`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopDrawing}
      onPointerCancel={stopDrawing}
      aria-label="Interactive suminagashi canvas"
    />
  );
}

function ToolButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex min-w-[48px] flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-[9px] font-medium uppercase tracking-[0.14em] transition ${
        active
          ? "bg-[#292621] text-[#f8f4eb]"
          : "text-[#716b62] hover:bg-black/[0.045] hover:text-[#27231f]"
      }`}
      aria-pressed={active}
      aria-label={`${label} tool`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}

export function SuminagashiStudio() {
  const [color, setColor] = useState(COLORS[0]);
  const [tool, setTool] = useState<Tool>("ink");
  const [size, setSize] = useState(38);
  const [hasCreated, setHasCreated] = useState(false);
  const [desktopPointerActive, setDesktopPointerActive] = useState(true);
  const controlsRef = useRef<FluidControls | null>(null);

  const updateInkState = useCallback((hasInk: boolean) => {
    setHasCreated(hasInk);
  }, []);

  const toolHint = useMemo(() => {
    if (tool === "ink") return "Tap or trail pigment onto the water";
    if (tool === "breath") return "Drag softly to carry the whole surface";
    return "Drag through the ink to comb a turbulent wake";
  }, [tool]);

  return (
    <main className="paper-surface relative h-[100svh] w-screen overflow-hidden">
      <SuminagashiCanvas
        color={color}
        tool={tool}
        size={size}
        desktopPointerActive={desktopPointerActive}
        controlsRef={controlsRef}
        onInkState={updateInkState}
      />

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between px-5 py-5 sm:px-8 sm:py-7">
        <div className="fade-up">
          <div className="flex items-center gap-3">
            <span className="font-serif text-[28px] font-medium leading-none tracking-[-0.03em]">
              Sumi
            </span>
            <span className="h-4 w-px bg-[#4c4842]/25" />
            <span className="text-[9px] font-medium uppercase tracking-[0.28em] text-[#777168]">
              墨流し
            </span>
          </div>
          <p className="mt-2 text-[10px] tracking-[0.06em] text-[#8a8378]">
            floating ink studio
          </p>
        </div>

        <div className="pointer-events-auto fade-up flex items-center gap-1 rounded-full border border-black/[0.06] bg-[#f8f4ec]/70 p-1 shadow-sm backdrop-blur-md">
          <button
            type="button"
            onClick={() => setDesktopPointerActive((active) => !active)}
            className="hidden h-8 items-center gap-2 rounded-full px-3 text-[#706a61] transition hover:bg-white/70 hover:text-[#26231f] md:flex"
            aria-label={
              desktopPointerActive
                ? "Disable desktop canvas pointer"
                : "Enable desktop canvas pointer"
            }
            aria-pressed={desktopPointerActive}
          >
            <span
              className={`relative block h-4 w-7 shrink-0 rounded-full transition-colors ${
                desktopPointerActive ? "bg-[#393530]" : "bg-[#c9c2b7]"
              }`}
              aria-hidden="true"
            >
              <span
                className={`absolute left-0 top-0.5 size-3 rounded-full bg-[#f8f4ec] shadow-sm transition-transform ${
                  desktopPointerActive
                    ? "translate-x-3.5"
                    : "translate-x-0.5"
                }`}
              />
            </span>
            <span className="text-[8px] font-semibold uppercase tracking-[0.16em] leading-none">
              Canvas
            </span>
          </button>
          <span className="mx-0.5 hidden h-5 w-px bg-black/[0.08] md:block" />
          <button
            type="button"
            onClick={() => controlsRef.current?.undo()}
            className="grid size-8 place-items-center rounded-full text-[#706a61] transition hover:bg-white/70 hover:text-[#26231f]"
            aria-label="Undo last ink drop"
          >
            <UndoIcon />
          </button>
          <button
            type="button"
            onClick={() => controlsRef.current?.reset()}
            className="grid size-8 place-items-center rounded-full text-[#706a61] transition hover:bg-white/70 hover:text-[#26231f]"
            aria-label="Clear canvas"
          >
            <ResetIcon />
          </button>
        </div>
      </header>

      <div
        className={`pointer-events-none absolute inset-0 z-[3] grid place-items-center px-6 text-center transition duration-700 ${
          hasCreated ? "translate-y-2 opacity-0" : "opacity-100"
        }`}
      >
        <div className="mb-24 sm:mb-20">
          <p className="font-serif text-3xl font-medium tracking-[-0.02em] text-[#3b3732]/80 sm:text-[42px]">
            Let the ink find its form.
          </p>
          <p className="mt-3 text-[10px] font-medium uppercase tracking-[0.23em] text-[#7d766c]">
            {toolHint}
          </p>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-3 pb-[max(14px,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
        <div className="dock-scroll pointer-events-auto fade-up flex max-w-full items-center gap-2 overflow-x-auto rounded-[30px] border border-white/80 bg-[#f8f4ec]/88 p-2 shadow-dock backdrop-blur-xl sm:gap-3 sm:p-2.5">
          <div className="flex shrink-0 items-center gap-1">
            <ToolButton
              active={tool === "ink"}
              label="Ink"
              onClick={() => setTool("ink")}
            >
              <DropIcon />
            </ToolButton>
            <ToolButton
              active={tool === "breath"}
              label="Breath"
              onClick={() => setTool("breath")}
            >
              <BreathIcon />
            </ToolButton>
            <ToolButton
              active={tool === "rake"}
              label="Rake"
              onClick={() => setTool("rake")}
            >
              <RakeIcon />
            </ToolButton>
          </div>

          <span className="h-9 w-px shrink-0 bg-[#4c4842]/10" />

          <div className="flex shrink-0 items-center gap-2 px-1">
            {COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                className={`relative size-6 rounded-full border border-black/10 transition hover:scale-110 ${
                  color === swatch
                    ? "ring-2 ring-[#f8f4ec] ring-offset-1 ring-offset-[#46413b]"
                    : ""
                }`}
                style={{ backgroundColor: swatch }}
                aria-label={`Select color ${swatch}`}
              />
            ))}
            <label
              className="relative grid size-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-black/10 bg-[conic-gradient(#d94c43,#e8a944,#6c9e62,#427f99,#775486,#d94c43)] transition hover:scale-105"
              aria-label="Choose a custom color"
            >
              <span className="size-3.5 rounded-full bg-[#f8f4ec]" />
              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
          </div>

          <span className="h-9 w-px shrink-0 bg-[#4c4842]/10" />

          <label className="flex min-w-[112px] shrink-0 items-center gap-3 px-2 text-[#6e685f]">
            <span className="text-[9px] font-medium uppercase tracking-[0.16em]">
              Flow
            </span>
            <input
              type="range"
              min="12"
              max="72"
              value={size}
              onChange={(event) => setSize(Number(event.target.value))}
              className="h-1 w-16 cursor-pointer appearance-none rounded-full bg-[#d5cec2] accent-[#393530]"
              aria-label="Brush flow size"
            />
          </label>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-28 left-1/2 z-10 hidden -translate-x-1/2 text-[9px] uppercase tracking-[0.2em] text-[#766f65]/60 sm:block">
        {toolHint}
      </div>
    </main>
  );
}
