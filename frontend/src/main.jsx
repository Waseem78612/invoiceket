// ── main.jsx ─────────────────────────────────────────────────────────────────
// PURPOSE: Entry point of the React application — mounts the root component into the HTML page
// This is the FIRST file that runs when the browser loads the app

import React from 'react'                          // Import React library (required for JSX to work)
import ReactDOM from 'react-dom/client'            // Import ReactDOM for rendering React components into real DOM
import App from './App.jsx'                        // Import root App component (contains all routes and providers)
import './index.css'                               // Import global CSS styles (Tailwind base + custom styles)

// Find the <div id="root"> in index.html and mount the entire React app inside it
// React.StrictMode wraps App to detect potential problems during development:
//   - Highlights deprecated lifecycle methods
//   - Warns about unexpected side effects
//   - Does NOT affect production builds (no performance impact in production)
// ✅ PERFORMANCE: Mark when JS starts executing — used to measure TTI
performance.mark('app-js-start');

const root = document.getElementById('root');
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// ✅ PERFORMANCE: Report web vitals to console in development
if (import.meta.env.DEV) {
  // Observe LCP
  try {
    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const lcp = entries[entries.length - 1];
      console.log(`📊 LCP: ${Math.round(lcp.startTime)}ms`);
    }).observe({ type: 'largest-contentful-paint', buffered: true });

    // Observe FID/INP
    new PerformanceObserver((list) => {
      list.getEntries().forEach(e => {
        console.log(`📊 FID: ${Math.round(e.processingStart - e.startTime)}ms`);
      });
    }).observe({ type: 'first-input', buffered: true });
  } catch {}
}
