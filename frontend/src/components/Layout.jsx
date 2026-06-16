// Import React hooks: useState for state management, useCallback for memoized functions
import { useState, useCallback } from "react";

// Import routing components: NavLink (styled active links), useNavigate (programmatic navigation)
import { NavLink, useNavigate } from "react-router-dom";

// Import authentication context to get user data and logout function
import { useAuth } from "../context/AuthContext";

// Import data caching context to prefetch and cache API responses
import { useDataCache } from "../context/DataCacheContext";

// Import Avatar component for user profile picture/initials
import { Avatar } from "./UI";

// Import API client for making HTTP requests to backend
import api from "../utils/api";

// ──────────────────────────────────────────────────────────────────────────────
// NAVIGATION MENU ITEMS
// ──────────────────────────────────────────────────────────────────────────────
// Define main navigation links:
// to: route path, icon: emoji icon, label: display text
const NAV = [
  { to: "/dashboard", icon: "📊", label: "Dashboard" },
  { to: "/invoices", icon: "🧾", label: "Invoices" },
  { to: "/clients", icon: "👥", label: "Clients" },
  { to: "/products", icon: "📦", label: "Products" },
  { to: "/settings", icon: "⚙️", label: "Settings" },
];

// ──────────────────────────────────────────────────────────────────────────────
// PREFETCH CONFIGURATION - Loads data BEFORE user clicks (makes app feel instant)
// ──────────────────────────────────────────────────────────────────────────────
// Each route has a function that prefetches its data and stores in cache
const PREFETCHERS = {
  // Dashboard prefetch: loads stats + recent invoices
  "/dashboard": (cache) =>
    Promise.all([
      api
        .get("/invoices/stats")
        .then((r) => cache.setCache("dashboard:stats", r.data))
        .catch(() => {}),
      api
        .get("/invoices")
        .then((r) => cache.setCache("dashboard:invoices", r.data))
        .catch(() => {}),
    ]),

  // Invoices prefetch: loads all invoices
  "/invoices": (cache) =>
    api
      .get("/invoices")
      .then((r) => cache.setCache("invoices:all", r.data))
      .catch(() => {}),

  // Clients prefetch: loads all clients
  "/clients": (cache) =>
    api
      .get("/clients")
      .then((r) => cache.setCache("clients:all", r.data))
      .catch(() => {}),

  // Products prefetch: loads all products (including inactive ones)
  "/products": (cache) =>
    api
      .get("/products?active=false")
      .then((r) => cache.setCache("products:all", r.data))
      .catch(() => {}),
};

// Maps each route to its cache key for checking if data is already cached
const CACHE_KEYS = {
  "/dashboard": "dashboard:stats",
  "/invoices": "invoices:all",
  "/clients": "clients:all",
  "/products": "products:all",
};

// ──────────────────────────────────────────────────────────────────────────────
// SIDEBAR CONTENT COMPONENT - Navigation menu + user info
// ──────────────────────────────────────────────────────────────────────────────
// onClose prop: closes mobile sidebar when a link is clicked
const SidebarContent = ({ onClose }) => {
  // Get user data and logout function from auth context
  const { user, logout } = useAuth();

  // Hook for programmatic navigation (redirect after logout)
  const navigate = useNavigate();

  // Get cache functions for prefetching/storing data
  const cache = useDataCache();

  // Handle user logout: clear session, redirect to login, close mobile menu
  const handleLogout = () => {
    logout(); // Clear authentication state
    navigate("/login"); // Redirect to login page
    onClose?.(); // Close mobile sidebar if open (optional chaining)
  };

  // ──────────────────────────────────────────────────────────────────────────
  // PREFETCH ON HOVER - Performance optimization
  // ──────────────────────────────────────────────────────────────────────────
  // useCallback prevents recreation of this function on every render
  const handlePrefetch = useCallback(
    (to) => {
      // Defer prefetch to avoid blocking user interaction (fixes INP - Interaction to Next Paint)
      const run = () => {
        // Get prefetch function for this route
        const prefetch = PREFETCHERS[to];
        if (!prefetch) return; // Exit if no prefetch defined

        // Check if data is already cached and fresh
        const key = CACHE_KEYS[to];
        const cached = key ? cache.getCache(key) : null;

        // Only prefetch if data is missing or stale
        if (!cached || !cached.isFresh) prefetch(cache);
      };

      // Priority: Yield to browser first (let it paint/respond to click), then prefetch
      // This makes the hover/click feel instant (fixes 448ms INP delay)
      if ("scheduler" in window && "postTask" in window.scheduler) {
        // Modern browsers: run prefetch as background task (low priority)
        window.scheduler.postTask(run, { priority: "background" });
      } else {
        // Fallback for older browsers: defer to next event loop
        setTimeout(run, 0);
      }
    },
    [cache],
  ); // Re-run if cache changes

  return (
    // Sidebar container: full height, white/dark background, border on right
    <div className="flex flex-col h-full bg-white dark:bg-gray-900 border-r border-slate-100 dark:border-gray-800 px-3 py-5 transition-colors duration-200">
      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* LOGO SECTION */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2.5 px-3 mb-8">
        {/* Logo box with gradient/shadow */}
        <div className="w-9 h-9 bg-brand-500 rounded-xl flex items-center justify-center shadow-lg shadow-brand-200/50">
          <span className="text-white text-base font-bold">IK</span>
        </div>
        {/* Business name + plan */}
        <div>
          <span className="font-black text-slate-900 dark:text-white text-base leading-none block">
            InvoiceKit
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
            Unlimited
          </span>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* NAVIGATION LINKS */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      <nav className="flex-1 space-y-1">
        {NAV.map((n) => (
          <NavLink
            key={n.to} // Unique key for React list rendering
            to={n.to} // Route path (e.g., "/invoices")
            onClick={onClose} // Close mobile menu when clicked
            onMouseEnter={() => handlePrefetch(n.to)} // Prefetch on hover (desktop)
            onFocus={() => handlePrefetch(n.to)} // Prefetch on keyboard focus (accessibility)
            // Dynamic classes based on active state
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 ${
                isActive
                  ? "bg-brand-500 text-white shadow-md shadow-brand-200/40" // Active: brand color
                  : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-gray-800 hover:text-slate-800 dark:hover:text-slate-100" // Inactive: subtle hover
              }`
            }
          >
            <span className="text-base w-5 text-center">{n.icon}</span>
            {n.label}
          </NavLink>
        ))}
      </nav>

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* USER SECTION + LOGOUT */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      <div className="mt-4 border-t border-slate-100 dark:border-gray-800 pt-4 space-y-2">
        {/* User profile link to settings */}
        <NavLink
          to="/settings"
          onClick={onClose}
          className="flex items-center gap-2.5 px-2 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-gray-800 transition group"
        >
          {/* Avatar: shows user initials or email */}
          <Avatar name={user?.username || user?.email} size="sm" />
          <div className="flex-1 min-w-0">
            {/* Truncated username */}
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
              {user?.username}
            </div>
            {/* Truncated email */}
            <div className="text-xs text-slate-400 dark:text-slate-500 truncate">
              {user?.email}
            </div>
          </div>
        </NavLink>

        {/* Sign out button */}
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition font-medium"
        >
          <span>🚪</span> Sign Out
        </button>
      </div>
    </div>
  );
};

// ──────────────────────────────────────────────────────────────────────────────
// MAIN LAYOUT COMPONENT - Wraps all pages with sidebar + responsive design
// ──────────────────────────────────────────────────────────────────────────────
export const Layout = ({ children }) => {
  // State for mobile sidebar (open/closed)
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  return (
    // Main container: full screen, light/dark background, prevent overflow
    <div className="flex h-screen bg-slate-50 dark:bg-gray-950 overflow-hidden transition-colors duration-200">
      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* DESKTOP SIDEBAR - Hidden on mobile, visible on large screens */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      <aside className="hidden lg:flex lg:flex-col w-60 flex-shrink-0">
        <SidebarContent />
      </aside>

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* MOBILE SIDEBAR OVERLAY - Shown when mobileOpen is true */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          {/* Backdrop: semi-transparent black with blur, closes when clicked */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          {/* Sidebar panel: slides in from left */}
          <div className="relative w-64 z-50">
            <SidebarContent onClose={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* MAIN CONTENT AREA */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* ────────────────────────────────────────────────────────────────── */}
        {/* MOBILE HEADER - Only visible on small screens (lg:hidden) */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <header className="lg:hidden bg-white dark:bg-gray-900 border-b border-slate-100 dark:border-gray-800 px-4 h-14 flex items-center justify-between flex-shrink-0 z-30 transition-colors duration-200">
          {/* Hamburger menu button - opens sidebar */}
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-gray-800 rounded-xl transition"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>

          {/* Mobile logo */}
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-brand-500 rounded-lg flex items-center justify-center">
              <span className="text-white text-xs font-bold">IK</span>
            </div>
            <span className="font-black text-slate-900 dark:text-white text-sm">
              InvoiceKit
            </span>
          </div>

          {/* Quick "New Invoice" button on mobile */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => navigate("/invoices/new")}
              className="p-2 bg-brand-500 text-white rounded-xl hover:bg-brand-600 transition"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  d="M12 4v16m8-8H4"
                />
              </svg>
            </button>
          </div>
        </header>

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* PAGE CONTENT - Where route components are rendered */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <main className="flex-1 overflow-y-auto">
          <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto">
            {children}{" "}
            {/* This renders the actual page (Dashboard, Invoices, etc.) */}
          </div>
        </main>

        {/* ────────────────────────────────────────────────────────────────── */}
        {/* MOBILE BOTTOM NAVIGATION BAR - Fixed at bottom on phones */}
        {/* ────────────────────────────────────────────────────────────────── */}
        <nav className="lg:hidden bg-white dark:bg-gray-900 border-t border-slate-100 dark:border-gray-800 flex flex-shrink-0 z-30 transition-colors duration-200">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                `flex-1 flex flex-col items-center py-2.5 text-[10px] font-semibold transition ${
                  isActive
                    ? "text-brand-500"
                    : "text-slate-400 dark:text-slate-500"
                }`
              }
            >
              <span className="text-xl leading-none mb-0.5">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
};

// Default export for the Layout component
export default Layout;
