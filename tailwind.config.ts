import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#FAF5EB",
        "paper-deep": "#F2E9D8",
        cream: "#FDFAF3",
        ink: "#2C231C",
        "ink-soft": "#6E5D4E",
        "ink-faint": "#9C8B7A",
        terracotta: {
          DEFAULT: "#BC4B26",
          deep: "#9A3A1B",
          soft: "#E8CDBE",
          wash: "#F6E8DF",
        },
        olive: {
          DEFAULT: "#6F7A4B",
          deep: "#55603A",
          wash: "#EDEEDF",
        },
        apricot: "#E8A05C",
        line: "rgba(44,35,28,0.14)",
        "line-soft": "rgba(44,35,28,0.08)",
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        warm: "0 2px 24px -6px rgba(90,55,30,0.18)",
        "warm-lg": "0 12px 48px -12px rgba(90,55,30,0.28)",
        lift: "0 1px 3px rgba(60,40,25,0.10), 0 8px 24px -8px rgba(90,55,30,0.22)",
      },
      borderRadius: {
        soft: "1.1rem",
      },
      maxWidth: {
        page: "76rem",
      },
    },
  },
  plugins: [],
};

export default config;
