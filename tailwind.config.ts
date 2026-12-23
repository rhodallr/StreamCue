import type { Config } from "tailwindcss";

// Loaded by the `@config` line in app/globals.css.
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#101317",
        surface: "#181c21",
        raised: "#21262d",
        line: "#2c333b",
        ink: "#f3f1ec",
        muted: "#a0a8b1",
        cue: "#ff9b42",
        "cue-ink": "#1f1003",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
};

export default config;
