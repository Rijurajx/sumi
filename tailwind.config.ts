import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "sans-serif"],
        serif: ["var(--font-serif)", "serif"],
      },
      boxShadow: {
        dock: "0 18px 50px rgba(33, 29, 24, 0.14), 0 2px 8px rgba(33, 29, 24, 0.07)",
      },
    },
  },
  plugins: [],
};

export default config;
