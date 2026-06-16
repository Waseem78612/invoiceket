// ── context/ThemeContext.jsx ──────────────────────────────────────────────────
// PURPOSE: Global dark/light theme management using React Context
// Provides: current theme state (dark=true/false) and toggle function
// Theme preference is persisted to localStorage so it survives page refresh
// Uses Tailwind's 'class' dark mode strategy — adds/removes 'dark' class on <html>

import { createContext, useContext, useState, useEffect } from "react";

// Create the theme context object
// null = default value when no provider is found (shouldn't happen in normal use)
const ThemeContext = createContext(null);

// ThemeProvider — wraps the entire app to provide theme state everywhere
export const ThemeProvider = ({ children }) => {
  // Initialize dark mode from localStorage (lazy initialization — function runs once)
  // If user has a saved preference, use it. Otherwise default to dark mode (true)
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("ik_theme"); // Check for saved preference
    return saved ? saved === "dark" : true; // Saved value exists? Use it. Otherwise default = dark
  });

  // When dark state changes, update the HTML element and persist the preference
  // This runs every time dark changes (and once on initial mount)
  useEffect(() => {
    const root = document.documentElement; // Get the <html> element
    if (dark) {
      root.classList.add("dark"); // Add 'dark' class → Tailwind dark: variants activate
    } else {
      root.classList.remove("dark"); // Remove 'dark' class → Tailwind uses light mode styles
    }
    localStorage.setItem("ik_theme", dark ? "dark" : "light"); // Persist preference for next visit
  }, [dark]); // Only re-run when dark value changes

  // Toggle function — switches between dark and light mode
  // Uses functional update (d => !d) to safely flip the current value
  const toggle = () => setDark((d) => !d);

  // Provide theme values to all child components
  // dark = boolean (true = dark mode, false = light mode)
  // toggle = function to switch between modes
  return (
    <ThemeContext.Provider value={{ dark, toggle }}>
      {children}{" "}
      {/* All child components can access theme via useTheme() hook */}
    </ThemeContext.Provider>
  );
};

// Custom hook — simplifies consuming theme context in any component
// Usage: const { dark, toggle } = useTheme()
export const useTheme = () => useContext(ThemeContext);
