const { heroui } = require("@heroui/react");

const generateGrid = (size) => {
  const gridColumn = {};
  const gridTemplateColumns = {};
  const gridRow = {};
  const gridTemplateRows = {};
  const gridRowStart = {};
  const gridRowEnd = {};
  const gridColumnStart = {};
  const gridColumnEnd = {};
  for (let i = 1; i <= size; i++) {
    gridRow[`span-${i}`] = `span ${i} / span ${i}`;
    gridColumn[`span-${i}`] = `span ${i} / span ${i}`;
    gridTemplateColumns[i] = `repeat(${i}, minmax(0, 1fr))`;
    gridTemplateRows[i] = `repeat(${i}, minmax(0, 1fr))`;
    gridRowStart[i] = `${i}`;
    gridRowEnd[i] = `${i}`;
    gridColumnStart[i] = `${i}`;
    gridColumnEnd[i] = `${i}`;
  }
  return {
    gridColumn,
    gridTemplateColumns,
    gridRow,
    gridTemplateRows,
    gridRowStart,
    gridRowEnd,
    gridColumnStart,
    gridColumnEnd,
  };
}

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./node_modules/@heroui/theme/dist/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      ...generateGrid(24),
    },
  },
  darkMode: "class",
  plugins: [heroui({
    themes: {
      light: {
        colors: {
          primary: {
            50: "#F4F7FA",
            100: "#E9EEF4",
            200: "#D5DEEA",
            300: "#A7B2C2",
            400: "#6E7685",
            500: "#282C34",
            600: "#1D212C",
            700: "#141825",
            800: "#0C101E",
            900: "#070B18",
            DEFAULT: "#282C34",
          }
        }
      },
      dark: {
        colors: {
          // same palette, scale flipped (50 darkest → 900 lightest) like
          // HeroUI's built-in dark theme, so numbered tokens stay readable.
          // 400 is lifted to the brand mid-tone: a strict mirror would put
          // near-black #282C34 there, but HeroUI's calendar renders hovered
          // days as text-primary-400 on bg-primary-50 — illegible at 1.4:1.
          primary: {
            50: "#070B18",
            100: "#0C101E",
            200: "#141825",
            300: "#1D212C",
            400: "#6E7685",
            500: "#6E7685",
            600: "#A7B2C2",
            700: "#D5DEEA",
            800: "#E9EEF4",
            900: "#F4F7FA",
            DEFAULT: "#6E7685",
          }
        }
      }
    }
  })],
}

