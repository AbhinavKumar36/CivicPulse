/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#F8FAFC",
        surface: "#FFFFFF",
        "primary-text": "#0F172A",
        "secondary-text": "#64748B",
        "primary-accent": "#4F46E5",
        success: "#15803D",
        warning: "#D97706",
        danger: "#DC2626",
        border: "#E2E8F0",
        "dark-background": "#0B1220",
        "dark-surface": "#111827",
      },
    },
  },
  plugins: [],
};
