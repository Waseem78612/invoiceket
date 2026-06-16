// ── pages/Auth.jsx ────────────────────────────────────────────────────────────
// PURPOSE: Login and Registration pages for user authentication

import { useState } from "react"; // Manages form fields, loading, and error state
import { Link } from "react-router-dom"; // Enables navigation between login/register without page reload
import { useAuth } from "../context/AuthContext"; // Provides login() to save token after authentication
import { useTheme } from "../context/ThemeContext"; // Provides dark mode state and toggle function
import api from "../utils/api"; // Axios instance for making backend API calls
import toast from "react-hot-toast"; // Shows success popup notifications
import { Spinner } from "../components/UI"; // Animated loading spinner for button states

// ── Sun Icon SVG ──────────────────────────────────────────────────────────────
// Displayed in theme button when dark mode is active (click to switch to light)
const SunIcon = () => (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707M17.657 17.657l-.707-.707M6.343 6.343l-.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z"
    />
  </svg>
);

// ── Moon Icon SVG ─────────────────────────────────────────────────────────────
// Displayed in theme button when light mode is active (click to switch to dark)
const MoonIcon = () => (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
    />
  </svg>
);

// ── AuthLayout ─────────────────────────────────────────────────────────────────
// Shared wrapper component for both login and register pages
const AuthLayout = ({ children, title, subtitle }) => {
  const { dark, toggle } = useTheme(); // Get current theme and toggle function
  return (
    // Full-screen gradient background that changes with theme
    <div className="min-h-screen bg-gradient-to-br from-brand-900 via-brand-700 to-violet-800 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 flex items-center justify-center p-4 relative overflow-hidden transition-colors duration-200">
      {/* Decorative dot pattern overlay for visual interest */}
      <div
        className="absolute inset-0 opacity-10 pointer-events-none"
        style={{
          backgroundImage:
            "radial-gradient(circle at 2px 2px, white 1px, transparent 0)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Theme toggle button in top-right corner */}
      <button
        onClick={toggle}
        className="absolute top-4 right-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
        title={dark ? "Switch to light mode" : "Switch to dark mode"}
      >
        {dark ? <SunIcon /> : <MoonIcon />}{" "}
        {/* Show opposite icon of current mode */}
      </button>

      {/* Form card container - maximum 448px wide */}
      <div className="relative w-full max-w-md">
        {/* White/dark card with shadow and rounded corners */}
        <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl p-8 sm:p-10 border border-transparent dark:border-gray-800 transition-colors duration-200">
          {/* Logo and page title section */}
          <div className="text-center mb-8">
            {/* IK logo circle with brand color */}
            <div className="inline-flex items-center justify-center w-14 h-14 bg-brand-500 rounded-2xl shadow-lg shadow-brand-200/50 mb-4">
              <span className="text-white text-xl font-black">IK</span>
            </div>
            {/* Main heading - changes based on login vs register */}
            <h1 className="text-2xl font-black text-slate-900 dark:text-white">
              {title}
            </h1>
            {/* Subtitle description text */}
            <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">
              {subtitle}
            </p>
          </div>
          {children} {/* Form content (login or register form) injected here */}
        </div>
        {/* Footer text */}
        <p className="text-center text-white/50 text-xs mt-5">
          InvoiceKit — Professional Invoice Generator
        </p>
      </div>
    </div>
  );
};

// ── ErrorBox ───────────────────────────────────────────────────────────────────
// Displays error message in red box, returns null when no error
const ErrorBox = ({ msg }) =>
  msg ? (
    <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 rounded-xl px-4 py-3 text-sm font-medium flex items-start gap-2">
      <span className="mt-0.5 flex-shrink-0">⚠️</span>
      <span>{msg}</span>
    </div>
  ) : null;

// ── parseErr ───────────────────────────────────────────────────────────────────
// Extracts user-friendly error message from Axios error object
const parseErr = (err) => {
  if (!err.response)
    return "Cannot reach the server. Is the backend running on port 5000?"; // Network offline
  return (
    err.response?.data?.message ||
    err.response?.data?.error ||
    `Error ${err.response.status}`
  ); // Server error
};

// ── LoginPage ──────────────────────────────────────────────────────────────────
// Handles user login with email and password
export const LoginPage = () => {
  const [form, setForm] = useState({ email: "", password: "" }); // Stores email and password input
  const [loading, setLoading] = useState(false); // True during API call, disables button
  const [error, setError] = useState(""); // Stores error message to display
  const { login } = useAuth(); // Get login function from auth context

  // Updates specific form field and clears any existing error
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError("");
  };

  // Handles form submission when user clicks Sign In
  const submit = async (e) => {
    e.preventDefault(); // Prevents page reload on form submission
    setError(""); // Clear previous errors

    // Client-side validation before API call
    if (!form.email.trim()) return setError("Email is required");
    if (!form.password) return setError("Password is required");

    setLoading(true); // Show spinner and disable button
    try {
      // Send credentials to backend
      const { data } = await api.post("/auth/login", {
        email: form.email.trim().toLowerCase(), // Normalize email (remove spaces, lowercase)
        password: form.password, // Password sent as-is (case sensitive)
      });
      // Validate response has required fields
      if (!data?.token || !data?.user)
        return setError("Unexpected response from server.");
      login(data.user, data.token); // Save token to localStorage and update auth state
      toast.success(`Welcome back, ${data.user.username}! 👋`); // Show success notification
    } catch (err) {
      console.error("Login:", err.response ?? err.message); // Log error for debugging
      setError(parseErr(err)); // Show user-friendly error message
      setLoading(false); // Re-enable button so user can retry
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your InvoiceKit account"
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {" "}
        {/* noValidate = disable browser validation */}
        <ErrorBox msg={error} /> {/* Show error if exists */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">
            Email
          </label>
          <input
            type="email"
            placeholder="you@example.com"
            className="input"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            autoComplete="email"
            autoFocus
            disabled={loading}
          />{" "}
          {/* autoFocus puts cursor here on page load */}
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">
            Password
          </label>
          <input
            type="password"
            placeholder="••••••••"
            className="input"
            value={form.password}
            onChange={(e) => set("password", e.target.value)}
            autoComplete="current-password"
            disabled={loading}
          />
        </div>
        {/* Submit button - shows spinner and changes text while loading */}
        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full flex items-center justify-center gap-2 py-3 mt-2"
        >
          {loading && <Spinner size="sm" />}
          {loading ? "Signing in…" : "Sign In"}
        </button>
      </form>
      {/* Link to registration page for new users */}
      <p className="text-center text-sm text-slate-400 dark:text-slate-500 mt-6">
        Don't have an account?{" "}
        <Link
          to="/register"
          className="text-brand-500 font-semibold hover:underline"
        >
          Create one free
        </Link>
      </p>
    </AuthLayout>
  );
};

// ── RegisterPage ───────────────────────────────────────────────────────────────
// Handles new user registration with username, email, and password
export const RegisterPage = () => {
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    confirm: "",
  }); // All 4 form fields
  const [loading, setLoading] = useState(false); // True during API call
  const [error, setError] = useState(""); // Stores error message
  const { login } = useAuth(); // Auto-login after successful registration

  // Updates specific form field and clears error
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError("");
  };

  // Handles form submission when user clicks Create Account
  const submit = async (e) => {
    e.preventDefault(); // Prevent page reload
    setError(""); // Clear previous errors

    // Client-side validation before API call
    if (!form.username.trim()) return setError("Username is required");
    if (!form.email.trim()) return setError("Email is required");
    if (!form.password) return setError("Password is required");
    if (form.password.length < 6)
      return setError("Password must be at least 6 characters");
    if (form.password !== form.confirm)
      return setError("Passwords do not match"); // Confirm password check

    setLoading(true); // Show spinner and disable button
    try {
      // Send registration data to backend
      const { data } = await api.post("/auth/register", {
        username: form.username.trim(), // Remove spaces from username
        email: form.email.trim().toLowerCase(), // Normalize email
        password: form.password, // Backend will hash this with bcrypt
      });
      if (!data?.token || !data?.user)
        return setError("Unexpected response from server.");
      login(data.user, data.token); // Auto-login after registration (no separate login needed)
      toast.success("Account created! Welcome to InvoiceKit 🎉");
    } catch (err) {
      console.error("Register:", err.response ?? err.message);
      setError(parseErr(err));
      setLoading(false); // Re-enable button so user can retry
    }
  };

  return (
    <AuthLayout
      title="Create account"
      subtitle="Start generating professional invoices for free"
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <ErrorBox msg={error} />
        {/* Generate all 4 form fields from array configuration (DRY principle) */}
        {[
          {
            k: "username",
            l: "Username",
            t: "text",
            p: "yourname",
            ac: "username",
          },
          {
            k: "email",
            l: "Email",
            t: "email",
            p: "you@example.com",
            ac: "email",
          },
          {
            k: "password",
            l: "Password",
            t: "password",
            p: "min 6 chars",
            ac: "new-password",
          },
          {
            k: "confirm",
            l: "Confirm Password",
            t: "password",
            p: "repeat password",
            ac: "new-password",
          },
        ].map((f, i) => (
          <div key={f.k}>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">
              {f.l}
            </label>
            <input
              type={f.t}
              placeholder={f.p}
              className="input"
              value={form[f.k]}
              onChange={(e) => set(f.k, e.target.value)}
              autoComplete={f.ac}
              autoFocus={i === 0} // Only first field (username) gets auto-focus
              disabled={loading}
            />
          </div>
        ))}
        {/* Submit button with loading state */}
        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full flex items-center justify-center gap-2 py-3 mt-2"
        >
          {loading && <Spinner size="sm" />}
          {loading ? "Creating account…" : "Create Free Account"}
        </button>
      </form>
      {/* Link to login page for existing users */}
      <p className="text-center text-sm text-slate-400 dark:text-slate-500 mt-6">
        Already have an account?{" "}
        <Link
          to="/login"
          className="text-brand-500 font-semibold hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
};
