/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#F7F5F0",
        surface: "#FFFEFA",
        "soft-green": "#EFF3EC",
        muted: "#F0EEE8",
        "primary-text": "#20392F",
        "secondary-text": "#67746A",
        "muted-text": "#858A7F",
        border: "#E6E3DA",
        "gov-blue": "#30634B",
        "gov-blue-deep": "#204633",
        "civic-emerald": "#638265",
        "civic-emerald-deep": "#46654D",
        "primary-accent": "#30634B",
        success: "#52734E",
        warning: "#987040",
        danger: "#AE574B",
        info: "#637C7A",
      },
      fontFamily: {
        sans: ["Segoe UI", "Noto Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
