import { memo } from "react";

import { avatarInitials, avatarBg } from "../utils/helpers";

export const Avatar = ({ name, size = "md" }) => {
  // Define size classes: width, height, and font size for each size option
  // xs = extra small, sm = small, md = medium, lg = large, xl = extra large
  const sizes = {
    xs: "w-6 h-6 text-[10px]", // 24x24px, 10px font
    sm: "w-8 h-8 text-xs", // 32x32px, 12px font
    md: "w-9 h-9 text-sm", // 36x36px, 14px font
    lg: "w-12 h-12 text-base", // 48x48px, 16px font
    xl: "w-16 h-16 text-xl", // 64x64px, 20px font
  };
  return (
    <div
      className={`${sizes[size]} ${avatarBg(name)} rounded-full flex items-center justify-center font-bold text-white flex-shrink-0`}
    >
      {/* Generate initials (e.g., "JD" for John Doe) */}
      {avatarInitials(name)}
    </div>
  );
};

// ── Spinner Component ────────────────────────────────────────────────────────
// PURPOSE: Loading spinner animation (used during data fetching, form submission)
export const Spinner = ({ size = "md" }) => {
  // Map size options to width/height classes
  const s = { sm: "w-4 h-4", md: "w-6 h-6", lg: "w-10 h-10" };
  return (
    <div
      className={`${s[size]} border-2 border-brand-200 border-t-brand-500 rounded-full animate-spin`}
    />
    // border-brand-200 = light brand color (background of spinner)
    // border-t-brand-500 = top border is solid brand color (creates spinning effect)
    // animate-spin = Tailwind animation that rotates continuously
  );
};

// ── Skeleton Base Component ──────────────────────────────────────────────────
// PURPOSE: Animated shimmer block used as placeholder while data loads
export const Skeleton = ({ className = "" }) => (
  <div
    className={`bg-slate-200 dark:bg-gray-700 rounded-xl animate-pulse ${className}`}
  />
  // bg-slate-200 = light gray in light mode
  // dark:bg-gray-700 = darker gray in dark mode
  // animate-pulse = Tailwind animation that fades in/out (shimmer effect)
  // className = allows custom sizing (e.g., "h-8 w-56")
);

// ── DashboardSkeleton ────────────────────────────────────────────────────────
// PURPOSE: Skeleton layout matching Dashboard page structure
// memo() prevents re-rendering unless props change (performance optimization)
export const DashboardSkeleton = memo(() => (
  <div className="space-y-6 pb-6">
    {/* Greeting row - mimics the "Welcome back, User" section */}
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" /> {/* Greeting text placeholder */}
        <Skeleton className="h-4 w-40" /> {/* Subtitle placeholder */}
      </div>
      <Skeleton className="h-10 w-32 rounded-xl" />{" "}
      {/* Action button placeholder */}
    </div>

    {/* Stat cards - 4 cards in a grid (Total Invoices, Revenue, etc.) */}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {[...Array(4)].map(
        (
          _,
          i, // Create array of 4 items
        ) => (
          <div
            key={i}
            className="card p-4 sm:p-5 flex items-start gap-3 sm:gap-4"
          >
            <Skeleton className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex-shrink-0" />{" "}
            {/* Icon placeholder */}
            <div className="space-y-2 flex-1 min-w-0">
              <Skeleton className="h-7 w-3/4" />{" "}
              {/* Value placeholder (e.g., "$12,345") */}
              <Skeleton className="h-3 w-full" />{" "}
              {/* Label placeholder (e.g., "Total Revenue") */}
            </div>
          </div>
        ),
      )}
    </div>

    {/* Secondary counts - 3 smaller stat cards */}
    <div className="grid grid-cols-3 gap-3">
      {[...Array(3)].map((_, i) => (
        <div key={i} className="card p-4 text-center space-y-2">
          <Skeleton className="h-8 w-10 mx-auto" /> {/* Count number */}
          <Skeleton className="h-3 w-16 mx-auto" /> {/* Label */}
        </div>
      ))}
    </div>

    {/* Recent invoices table section */}
    <div className="card overflow-hidden">
      {/* Table header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-gray-800">
        <Skeleton className="h-5 w-36" /> {/* "Recent Invoices" title */}
        <Skeleton className="h-4 w-14" /> {/* "View All" link */}
      </div>

      {/* Desktop table skeleton */}
      <div className="hidden sm:block">
        {/* Column headers row */}
        <div className="bg-slate-50 dark:bg-gray-800 border-b border-slate-100 dark:border-gray-700 px-5 py-3 flex gap-4">
          {[80, 120, 80, 80, 80, 60].map((w, i) => (
            <Skeleton key={i} className="h-3 rounded" style={{ width: w }} />
          ))}
        </div>
        {/* 5 rows of invoice data */}
        {[...Array(5)].map((_, i) => (
          <div
            key={i}
            className="flex gap-4 items-center px-5 py-3.5 border-b border-slate-50 dark:border-gray-800 last:border-0"
          >
            <Skeleton className="h-4 w-20" /> {/* Invoice # */}
            <Skeleton className="h-4 w-28" /> {/* Client name */}
            <Skeleton className="h-4 w-20" /> {/* Date */}
            <Skeleton className="h-4 w-20" /> {/* Due date */}
            <Skeleton className="h-4 w-20" /> {/* Amount */}
            <Skeleton className="h-5 w-16 rounded-full" /> {/* Status badge */}
          </div>
        ))}
      </div>

      {/* Mobile skeleton - visible on phones */}
      <div className="sm:hidden divide-y divide-slate-50 dark:divide-gray-800">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5">
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-24" /> {/* Invoice # */}
              <Skeleton className="h-3 w-32" /> {/* Client name */}
            </div>
            <div className="space-y-1 items-end flex flex-col">
              <Skeleton className="h-4 w-16" /> {/* Amount */}
              <Skeleton className="h-3 w-8" /> {/* Status */}
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
));

// ── InvoicesSkeleton ─────────────────────────────────────────────────────────
// PURPOSE: Skeleton layout matching Invoices page structure
export const InvoicesSkeleton = memo(() => (
  <div className="space-y-5 pb-6">
    {/* Header section with title and New Invoice button */}
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-28" /> {/* "Invoices" title */}
        <Skeleton className="h-4 w-20" /> {/* "X invoices" subtitle */}
      </div>
      <Skeleton className="h-10 w-32 rounded-xl" /> {/* "New Invoice" button */}
    </div>

    {/* Filter bar - search input + status buttons */}
    <div className="flex flex-col sm:flex-row gap-3">
      <Skeleton className="h-10 flex-1 rounded-xl" /> {/* Search box */}
      <div className="flex gap-2 flex-wrap">
        {[...Array(5)].map(
          (
            _,
            i, // 5 status filters: All, Unpaid, Paid, Overdue, Draft
          ) => (
            <Skeleton key={i} className="h-9 w-16 rounded-xl" />
          ),
        )}
      </div>
    </div>

    {/* Desktop table skeleton */}
    <div className="hidden sm:block card overflow-hidden">
      {/* Column headers */}
      <div className="bg-slate-50 dark:bg-gray-800 border-b border-slate-100 dark:border-gray-700 px-5 py-3 flex gap-4">
        {[80, 120, 80, 80, 90, 70, 40].map((w, i) => (
          <Skeleton key={i} className="h-3 rounded" style={{ width: w }} />
        ))}
      </div>
      {/* 7 rows of invoice data */}
      {[...Array(7)].map((_, i) => (
        <div
          key={i}
          className="flex gap-4 items-center px-5 py-3.5 border-b border-slate-50 dark:border-gray-800 last:border-0"
        >
          <Skeleton className="h-4 w-20" /> {/* Invoice # */}
          <Skeleton className="h-4 w-28" /> {/* Client */}
          <Skeleton className="h-4 w-20" /> {/* Issue date */}
          <Skeleton className="h-4 w-20" /> {/* Due date */}
          <Skeleton className="h-4 w-24" /> {/* Amount */}
          <Skeleton className="h-5 w-16 rounded-full" /> {/* Status */}
          <Skeleton className="h-4 w-10" /> {/* Actions (view/edit/delete) */}
        </div>
      ))}
    </div>

    {/* Mobile cards skeleton */}
    <div className="sm:hidden space-y-3">
      {[...Array(5)].map((_, i) => (
        <div key={i} className="card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-24" /> {/* Invoice # */}
              <Skeleton className="h-4 w-32" /> {/* Client name */}
            </div>
            <div className="space-y-1.5 items-end flex flex-col">
              <Skeleton className="h-5 w-20" /> {/* Amount */}
              <Skeleton className="h-3 w-8" /> {/* Currency */}
              <Skeleton className="h-5 w-14 rounded-full" /> {/* Status */}
            </div>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-gray-800">
            <Skeleton className="h-3 w-24" /> {/* Due date text */}
            <div className="flex gap-3">
              <Skeleton className="h-4 w-8" /> {/* View */}
              <Skeleton className="h-4 w-8" /> {/* Edit */}
              <Skeleton className="h-4 w-12" /> {/* Delete */}
            </div>
          </div>
        </div>
      ))}
    </div>
  </div>
));

// ── ClientsSkeleton ──────────────────────────────────────────────────────────
// PURPOSE: Skeleton layout matching Clients page structure
export const ClientsSkeleton = memo(() => (
  <div className="space-y-5 pb-6">
    {/* Header with title and New Client button */}
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-24" /> {/* "Clients" title */}
        <Skeleton className="h-4 w-20" /> {/* "X clients" subtitle */}
      </div>
      <Skeleton className="h-10 w-32 rounded-xl" /> {/* "Add Client" button */}
    </div>

    {/* Search bar */}
    <Skeleton className="h-10 w-full rounded-xl" />

    {/* Client cards grid - 3 columns on desktop */}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {[...Array(6)].map((_, i) => (
        <div key={i} className="card p-4 space-y-3">
          {/* Avatar + name row */}
          <div className="flex items-center gap-3">
            <Skeleton className="w-9 h-9 rounded-full flex-shrink-0" />{" "}
            {/* Avatar circle */}
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-32" /> {/* Client name */}
              <Skeleton className="h-3 w-24" /> {/* Company name */}
            </div>
          </div>
          {/* Contact info */}
          <div className="space-y-1.5 pt-1">
            <Skeleton className="h-3 w-40" /> {/* Email */}
            <Skeleton className="h-3 w-28" /> {/* Phone */}
            <Skeleton className="h-3 w-32" /> {/* Address */}
          </div>
          {/* Action buttons */}
          <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-gray-800">
            <Skeleton className="h-8 flex-1 rounded-xl" /> {/* Edit button */}
            <Skeleton className="h-8 flex-1 rounded-xl" />{" "}
            {/* Invoices button */}
            <Skeleton className="h-8 w-8 rounded-xl" /> {/* Delete button */}
          </div>
        </div>
      ))}
    </div>
  </div>
));

// ── ProductsSkeleton ─────────────────────────────────────────────────────────
// PURPOSE: Skeleton layout matching Products page structure
export const ProductsSkeleton = memo(() => (
  <div className="space-y-5 pb-6">
    {/* Header */}
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-28" /> {/* "Products" title */}
        <Skeleton className="h-4 w-20" /> {/* "X products" subtitle */}
      </div>
      <Skeleton className="h-10 w-32 rounded-xl" /> {/* "Add Product" button */}
    </div>

    {/* Search + filter row */}
    <div className="flex flex-col sm:flex-row gap-3">
      <Skeleton className="h-10 flex-1 rounded-xl" /> {/* Search box */}
      <div className="flex gap-2">
        <Skeleton className="h-10 w-28 rounded-xl" /> {/* Category filter */}
        <Skeleton className="h-10 w-24 rounded-xl" /> {/* Stock filter */}
      </div>
    </div>

    {/* Stats row - Total Products, Low Stock, Out of Stock */}
    <div className="grid grid-cols-3 gap-3">
      {[...Array(3)].map((_, i) => (
        <div key={i} className="card p-4 space-y-2">
          <Skeleton className="h-7 w-12" /> {/* Count number */}
          <Skeleton className="h-3 w-20" /> {/* Label */}
        </div>
      ))}
    </div>

    {/* Desktop table skeleton */}
    <div className="hidden sm:block card overflow-hidden">
      {/* Column headers */}
      <div className="bg-slate-50 dark:bg-gray-800 border-b border-slate-100 dark:border-gray-700 px-5 py-3 flex gap-4">
        {[150, 80, 80, 80, 70, 60, 40].map((w, i) => (
          <Skeleton key={i} className="h-3 rounded" style={{ width: w }} />
        ))}
      </div>
      {/* 6 rows of product data */}
      {[...Array(6)].map((_, i) => (
        <div
          key={i}
          className="flex gap-4 items-center px-5 py-3.5 border-b border-slate-50 dark:border-gray-800 last:border-0"
        >
          <Skeleton className="h-4 w-36" /> {/* Product name */}
          <Skeleton className="h-4 w-20" /> {/* SKU */}
          <Skeleton className="h-4 w-20" /> {/* Category */}
          <Skeleton className="h-4 w-20" /> {/* Price */}
          <Skeleton className="h-5 w-16 rounded-full" /> {/* Stock badge */}
          <Skeleton className="h-5 w-14 rounded-full" /> {/* Status */}
          <Skeleton className="h-4 w-10" /> {/* Actions */}
        </div>
      ))}
    </div>

    {/* Mobile cards skeleton */}
    <div className="sm:hidden space-y-3">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-32" /> {/* Product name */}
              <Skeleton className="h-3 w-20" /> {/* SKU */}
            </div>
            <div className="space-y-1.5 items-end flex flex-col">
              <Skeleton className="h-5 w-20" /> {/* Price */}
              <Skeleton className="h-5 w-14 rounded-full" /> {/* Status */}
            </div>
          </div>
          <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-gray-800">
            <Skeleton className="h-8 flex-1 rounded-xl" /> {/* Edit */}
            <Skeleton className="h-8 flex-1 rounded-xl" /> {/* Delete */}
          </div>
        </div>
      ))}
    </div>
  </div>
));

// ── LoadingPage Component ────────────────────────────────────────────────────
// PURPOSE: Full page loading screen — kept for auth / non-skeleton contexts
export const LoadingPage = () => (
  <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-gray-950">
    <div className="text-center">
      <Spinner size="lg" /> {/* Large spinning loader */}
      <p className="mt-3 text-sm text-slate-400 dark:text-slate-500 font-medium">
        Loading…
      </p>
    </div>
  </div>
);

// ── EmptyState Component ─────────────────────────────────────────────────────
// PURPOSE: Displays message when no data exists (e.g., "No clients yet") with optional action button
export const EmptyState = ({ icon, title, desc, action }) => (
  <div className="flex flex-col items-center justify-center py-20 text-center px-4">
    <div className="text-5xl mb-4">{icon}</div>{" "}
    {/* Large emoji icon (e.g., 👥 for clients) */}
    <h3 className="font-bold text-slate-700 dark:text-slate-300 text-lg mb-1">
      {title}
    </h3>{" "}
    {/* Main heading like "No clients found" */}
    <p className="text-slate-400 dark:text-slate-500 text-sm mb-6 max-w-xs">
      {desc}
    </p>{" "}
    {/* Description/instruction text */}
    {action} {/* Optional button (e.g., "Create First Client") */}
  </div>
);

// ── StatCard Component ───────────────────────────────────────────────────────
// PURPOSE: Dashboard statistics card (shows counts like Total Invoices, Revenue)
export const StatCard = ({ label, value, icon, color, bg }) => (
  <div className="card p-4 sm:p-5 flex items-start gap-3 sm:gap-4">
    {/* Icon container with colored background */}
    <div
      className={`w-10 h-10 sm:w-12 sm:h-12 ${bg} dark:opacity-80 rounded-xl flex items-center justify-center text-xl flex-shrink-0`}
    >
      {icon}
    </div>
    <div className="min-w-0">
      {/* Statistic value (e.g., "45", "$12,345") */}
      <div
        className={`text-xl sm:text-2xl font-black ${color} leading-tight truncate`}
      >
        {value}
      </div>
      {/* Label (e.g., "Total Invoices", "Revenue") */}
      <div className="text-xs text-slate-400 dark:text-slate-500 font-medium mt-0.5">
        {label}
      </div>
    </div>
  </div>
);

// ── Modal Component ──────────────────────────────────────────────────────────
// PURPOSE: Popup dialog that appears on top of current page (for forms, details, edits)
export const Modal = ({ title, onClose, children, size = "md" }) => {
  // Define width options for modal
  const sizes = {
    sm: "max-w-sm", // Small: 384px max width
    md: "max-w-lg", // Medium: 512px max width
    lg: "max-w-2xl", // Large: 672px max width
    xl: "max-w-4xl", // Extra large: 896px max width
  };
  return (
    // Backdrop overlay - click outside closes modal
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      {/* Modal container - stopPropagation prevents closing when clicking inside */}
      <div
        className={`bg-white dark:bg-gray-900 w-full ${sizes[size]} rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal header - sticky stays visible when scrolling */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-gray-800 sticky top-0 bg-white dark:bg-gray-900 z-10 rounded-t-3xl sm:rounded-t-2xl">
          <h2 className="font-bold text-slate-900 dark:text-white text-base">
            {title}
          </h2>
          {/* Close button (X) */}
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-gray-800 rounded-lg transition"
          >
            ✕
          </button>
        </div>
        {/* Modal content area */}
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
};

// ── ConfirmDialog Component ──────────────────────────────────────────────────
// PURPOSE: Warning dialog for destructive actions (delete, remove, clear data)
export const ConfirmDialog = ({ message, onConfirm, onCancel, loading }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
    <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm p-6 border border-slate-100 dark:border-gray-800">
      <div className="text-3xl mb-3 text-center">⚠️</div> {/* Warning emoji */}
      <p className="text-center text-slate-700 dark:text-slate-300 font-medium mb-6">
        {message}
      </p>{" "}
      {/* Confirmation message */}
      <div className="flex gap-3">
        <button onClick={onCancel} className="btn-secondary flex-1">
          Cancel
        </button>{" "}
        {/* Cancel - closes without action */}
        <button
          onClick={onConfirm}
          disabled={loading}
          className="flex-1 px-4 py-2.5 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-xl text-sm transition disabled:opacity-50"
        >
          {loading ? "Deleting…" : "Delete"}{" "}
          {/* Shows loading state while deleting */}
        </button>
      </div>
    </div>
  </div>
);

// ── StatusBadge Component ────────────────────────────────────────────────────
// PURPOSE: Colorful badge showing invoice status (paid, unpaid, overdue, etc.)
export const StatusBadge = ({ status }) => {
  // Map status values to CSS classes (different colors for each status)
  const map = {
    paid: "badge-paid", // Green - successful payment
    unpaid: "badge-unpaid", // Red/yellow - payment pending
    overdue: "badge-overdue", // Dark red - payment late
    draft: "badge-draft", // Gray - not yet sent
    partial: "badge-partial", // Blue - partially paid
  };
  return (
    <span
      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${map[status] || map.draft}`}
    >
      {status} {/* Display status text (e.g., "paid", "unpaid") */}
    </span>
  );
};

// ── PageHeader Component ─────────────────────────────────────────────────────
// PURPOSE: Consistent page title + subtitle with optional action button (e.g., "New Invoice")
export const PageHeader = ({ title, subtitle, action }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
    <div>
      <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
        {title}
      </h1>{" "}
      {/* Page title (e.g., "Invoices") */}
      {subtitle && (
        <p className="text-slate-400 dark:text-slate-500 text-sm mt-0.5">
          {subtitle}
        </p>
      )}{" "}
      {/* Optional subtitle (e.g., "3 invoices") */}
    </div>
    {action && <div className="flex-shrink-0">{action}</div>}{" "}
    {/* Optional action button */}
  </div>
);
