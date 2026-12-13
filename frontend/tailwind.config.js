/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#F8FAFC",
        surface: "#FFFFFF",
        "soft-green": "#F0FDF4",
        muted: "#F1F5F9",
        "primary-text": "#0F172A",
        "secondary-text": "#475569",
        "muted-text": "#64748B",
        border: "#E2E8F0",
        "gov-blue": "#2563EB",
        "gov-blue-deep": "#1E40AF",
        "civic-emerald": "#16A34A",
        "civic-emerald-deep": "#047857",
        "primary-accent": "#2563EB",
        success: "#15803D",
        warning: "#D97706",
        danger: "#DC2626",
        info: "#2563EB",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
