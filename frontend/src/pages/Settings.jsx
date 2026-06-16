import { useState, useCallback } from "react";
// WHY: useState manages form data and UI state; useCallback memoizes functions to prevent child re-renders

import { useNavigate } from "react-router-dom";
// WHY: Enables programmatic navigation to invoices page after save or login page after logout

import { useAuth } from "../context/AuthContext";
// WHY: Provides user data (profile, business info) and auth methods (update profile, logout)

import { useTheme } from "../context/ThemeContext";
// WHY: Provides dark mode state and toggle function for theme switching across the app

import api from "../utils/api";
// WHY: Pre-configured Axios instance with baseURL and auth interceptors for making API calls

import toast from "react-hot-toast";
// WHY: Shows beautiful notification popups for success/error feedback instead of browser alerts

import { PageHeader, Avatar, Spinner } from "../components/UI";
// WHY: Reusable UI components - PageHeader for consistent titles, Avatar for user image, Spinner for loading states

// ── Inline success popup — redirects when CSS animation ends (no timer) ─────
const SavedPopup = ({ onDone }) => {
  // WHY: Uses CSS animation's onAnimationEnd event instead of setTimeout - more reliable and performant
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      {/* WHY: fixed inset-0 covers entire viewport; z-50 ensures popup appears above everything; backdrop-blur creates frosted glass effect */}
      <div className="bg-white dark:bg-gray-900 border border-slate-100 dark:border-gray-800 rounded-2xl shadow-2xl p-8 max-w-sm w-full mx-4 text-center">
        {/* WHY: max-w-sm limits width on desktop; mx-4 adds margin on mobile; responsive card design */}
        <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/40 rounded-full flex items-center justify-center mx-auto mb-4">
          {/* WHY: Circular green background behind checkmark - visual confirmation of success */}
          <span className="text-3xl">✅</span>
          {/* WHY: Large checkmark emoji - universal success symbol */}
        </div>
        <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">
          Business Info Saved!
        </h3>
        {/* WHY: Bold heading announces success - users immediately know operation completed */}
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
          This info appears on your invoices and PDFs.
        </p>
        {/* WHY: Informs users where this data will be used - sets expectations */}
        <p className="text-xs text-slate-400 dark:text-slate-500">
          Redirecting to Invoices…
        </p>
        {/* WHY: Explains what happens next - prevents confusion about automatic navigation */}
        {/* Progress bar — onAnimationEnd triggers redirect without setTimeout */}
        <div className="mt-4 h-1 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
          {/* WHY: h-1 creates thin progress bar track; overflow-hidden keeps animation inside */}
          <div
            className="h-full bg-brand-500 rounded-full animate-shrink"
            onAnimationEnd={onDone}
          />
          {/* WHY: animate-shrink shrinks width from 100% to 0% over 2.5s; onAnimationEnd triggers redirect without setTimeout */}
        </div>
      </div>
    </div>
  );
};

export default function Settings() {
  const { user, updateUser, logout } = useAuth();
  // WHY: Destructures auth context - user data, function to update user state, logout function

  const { dark, toggle } = useTheme();
  // WHY: dark is boolean for current theme; toggle function switches between light/dark modes

  const navigate = useNavigate();
  // WHY: Navigation function for programmatic routing without page reloads

  const [form, setForm] = useState({
    username: user?.username || "",
    businessName: user?.businessName || "",
    businessEmail: user?.businessEmail || "",
    businessPhone: user?.businessPhone || "",
    businessAddress: user?.businessAddress || "",
  });
  // WHY: Creates reactive form state populated with existing user data; optional chaining prevents errors if user is null

  const [saving, setSaving] = useState(false);
  // WHY: Tracks API call state - disables button and shows spinner during save to prevent double submission

  const [showPopup, setShowPopup] = useState(false);
  // WHY: Controls success popup visibility - shows after successful save, hides after animation completes

  // WHY: Memoized field updater - prevents recreation on each render
  const set = useCallback((k, v) => setForm((f) => ({ ...f, [k]: v })), []);
  // WHY: Takes field key and value, merges into form state using functional update; empty deps means function never changes reference

  const submit = async (e) => {
    e.preventDefault();
    // WHY: Prevents browser from refreshing page on form submission

    if (!form.username.trim()) return toast.error("Username required");
    // WHY: trim() removes whitespace; early return prevents API call if validation fails

    setSaving(true);
    // WHY: Disables submit button and shows spinner before API call

    try {
      const { data } = await api.put("/auth/profile", form);
      // WHY: PUT request updates user profile; await pauses until response returns; destructuring extracts data

      updateUser(data);
      // WHY: Updates user state in AuthContext with fresh server data - keeps UI in sync

      setShowPopup(true); // Show popup — auto-redirects after animation
      // WHY: Shows success popup which auto-redirects when CSS animation completes
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save");
      // WHY: Optional chaining prevents error if response undefined; shows specific API error or generic message
    } finally {
      setSaving(false);
      // WHY: finally runs whether success or error - always re-enables the save button
    }
  };

  // WHY: Memoized popup handler - redirects to invoices when animation completes
  const handlePopupDone = useCallback(() => {
    setShowPopup(false);
    // WHY: Hides popup after animation completes

    navigate("/invoices");
    // WHY: Redirects to invoices page without page reload (SPA navigation)
  }, [navigate]);
  // WHY: Only recreates function if navigate function changes (rare)

  // WHY: Memoized logout handler - prevents multiple clicks and uses SPA navigation
  const handleLogout = useCallback(() => {
    logout();
    // WHY: Clears authentication state and removes token from storage

    navigate("/login");
    // WHY: Redirects to login page without page reload
  }, [logout, navigate]);
  // WHY: Recreates function if logout or navigate functions change

  const fields = [
    {
      key: "username",
      label: "Username",
      placeholder: "yourname",
      type: "text",
    },
    {
      key: "businessName",
      label: "Business Name",
      placeholder: "Your Company",
      type: "text",
    },
    {
      key: "businessEmail",
      label: "Business Email",
      placeholder: "billing@yourco.com",
      type: "email",
    },
    {
      key: "businessPhone",
      label: "Business Phone",
      placeholder: "+1 555-0100",
      type: "tel",
    },
    {
      key: "businessAddress",
      label: "Business Address",
      placeholder: "123 Main St, City",
      type: "text",
    },
  ];
  // WHY: Array of field configurations defined outside component (doesn't recreate on renders); makes form easy to modify

  return (
    <div className="space-y-6 max-w-2xl pb-8">
      {/* WHY: space-y-6 adds vertical spacing between sections; max-w-2xl limits width for better readability */}

      {/* Auto-dismissing popup after save - conditionally rendered */}
      {showPopup && <SavedPopup onDone={handlePopupDone} />}
      {/* WHY: Short-circuit evaluation - only renders popup when showPopup is true; passes callback for animation end */}

      <PageHeader
        title="Settings"
        subtitle="Manage your account and business info"
      />
      {/* WHY: Consistent page header with title and subtitle across all pages */}

      {/* Profile + Business Info */}
      <div className="card p-5 sm:p-6">
        {/* WHY: card provides white background, border, shadow, rounded corners; responsive padding */}

        <div className="flex items-center gap-4 mb-6 pb-5 border-b border-slate-100 dark:border-gray-800">
          {/* WHY: flex for horizontal layout; gap-4 for spacing; border-b creates separator line */}

          <Avatar name={user?.username} size="xl" />
          {/* WHY: Shows user avatar or initials; size="xl" makes it extra large */}

          <div>
            <div className="font-bold text-slate-900 dark:text-white text-lg">
              {user?.username}
            </div>
            {/* WHY: Displays username with fallback if undefined */}

            <div className="text-slate-400 dark:text-slate-500 text-sm">
              {user?.email}
            </div>
            {/* WHY: Displays user email with smaller text for visual hierarchy */}

            <span className="inline-block mt-1.5 px-2.5 py-0.5 bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-400 text-xs font-bold rounded-full border border-brand-200 dark:border-brand-800">
              Unlimited Plan
            </span>
            {/* WHY: Plan badge shows subscription tier; rounded-full creates pill shape */}
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {/* WHY: onSubmit triggers submit function; space-y-4 adds spacing between form sections */}

          <div>
            <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm uppercase tracking-wider">
              Business Information
            </h3>
            {/* WHY: Section heading; uppercase tracking-wider for label style */}

            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
              📄 This info appears on your invoices and PDFs.
            </p>
            {/* WHY: Helper text explains where this data is used */}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* WHY: CSS Grid - 1 column on mobile, 2 columns on desktop for responsive layout */}

            {fields.map((field) => (
              <div
                key={field.key}
                className={
                  field.key === "businessAddress" ? "sm:col-span-2" : ""
                }
              >
                {/* WHY: key helps React identify items; businessAddress spans both columns on desktop */}

                <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">
                  {field.label}
                </label>
                {/* WHY: block makes label full-width; uppercase creates label styling; mb-1.5 adds margin below */}

                <input
                  type={field.type}
                  placeholder={field.placeholder}
                  className="input"
                  value={form[field.key]}
                  onChange={(e) => set(field.key, e.target.value)}
                />
                {/* WHY: Controlled component - value bound to state; onChange updates state on every keystroke */}
              </div>
            ))}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex items-center justify-center gap-2 sm:w-auto"
            >
              {saving && <Spinner size="sm" />}
              {/* WHY: Conditional rendering - only shows spinner when saving */}

              {saving ? "Saving…" : "Save Changes"}
              {/* WHY: Ternary operator changes button text based on saving state */}
            </button>
            {/* WHY: disabled={saving} prevents double submission while API call is in progress */}
          </div>
        </form>
      </div>

      {/* Appearance */}
      <div className="card p-5 sm:p-6">
        <h3 className="font-bold text-slate-800 dark:text-white text-base mb-4">
          Appearance
        </h3>

        <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-gray-800 rounded-xl">
          {/* WHY: flex justify-between pushes children to opposite ends; subtle background for section */}

          <div>
            <div className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
              {dark ? "🌙 Dark Mode" : "☀️ Light Mode"}
            </div>
            {/* WHY: Ternary shows different emoji and text based on current theme */}

            <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              {dark
                ? "Currently using dark theme"
                : "Currently using light theme"}
            </div>
            {/* WHY: Helper text indicates current theme status */}
          </div>

          <button
            onClick={toggle}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 dark:focus:ring-offset-gray-900 ${
              dark ? "bg-brand-500" : "bg-slate-200"
            }`}
            aria-label="Toggle dark mode"
          >
            {/* WHY: Custom toggle switch - relative container for absolute positioning of slider */}
            {/* WHY: transition-colors animates background color; conditional color based on dark mode */}

            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-lg transition-transform duration-200 ${
                dark ? "translate-x-6" : "translate-x-1"
              }`}
            />
            {/* WHY: Sliding circle - transition-transform animates sliding; translate-x moves left/right based on theme */}
          </button>
        </div>
      </div>

      {/* Account Section */}
      <div className="card p-5 sm:p-6">
        <h3 className="font-bold text-red-600 dark:text-red-400 text-base mb-3">
          Account
        </h3>
        {/* WHY: Red color indicates destructive action section */}

        <button onClick={handleLogout} className="btn-danger">
          Sign Out
        </button>
        {/* WHY: btn-danger applies red styling for destructive action; onClick triggers logout */}
      </div>
    </div>
  );
}
