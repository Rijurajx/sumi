import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function DropIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 3.2S6.5 9.35 6.5 14.1a5.5 5.5 0 0 0 11 0C17.5 9.35 12 3.2 12 3.2Z" />
      <path d="M9.2 15.1c.25 1.2 1.15 2 2.45 2.25" />
    </svg>
  );
}

export function BreathIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3.5 8.5h9.3c2 0 2.65-2.8.6-3.25-.85-.18-1.5.2-1.85.85" />
      <path d="M3.5 12h14.1c2.75 0 3 4.2.2 4.2-.95 0-1.65-.45-1.95-1.1" />
      <path d="M3.5 15.5h6.2" />
    </svg>
  );
}

export function RakeIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M5 4v7M9.7 4v7M14.3 4v7M19 4v7" />
      <path d="M3 11h18M12 11v9" />
    </svg>
  );
}

export function UndoIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="m8 7-4 4 4 4" />
      <path d="M4 11h8.5a6 6 0 0 1 6 6" />
    </svg>
  );
}

export function ResetIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M19 8.5A8 8 0 1 0 20 15" />
      <path d="M19 4v4.5h-4.5" />
    </svg>
  );
}
