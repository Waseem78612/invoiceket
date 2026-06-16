/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  // "class" strategy — dark mode toggled by adding class="dark" on <html>
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        display: ["Inter", "Segoe UI", "system-ui", "-apple-system", "sans-serif"],
        body:    ["Inter", "Segoe UI", "system-ui", "-apple-system", "sans-serif"],
        sans:    ["Inter", "Segoe UI", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        brand: {
          50:  "#f0f4ff",
          100: "#e0e9ff",
          200: "#c7d7fe",
          500: "#4361ee",
          600: "#3451d1",
          700: "#2541b2",
          900: "#0d1b6e"
        }
      }
    }
  },
  plugins: []
}
