/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#08111f",
        slateDeep: "#0f172a",
        signal: "#f97316",
        mist: "#dbe7f5",
        grid: "#1f2f46",
      },
      boxShadow: {
        panel: "0 24px 80px rgba(8, 17, 31, 0.28)",
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "Noto Sans SC", "PingFang SC", "sans-serif"],
      },
    },
  },
  plugins: [],
};
