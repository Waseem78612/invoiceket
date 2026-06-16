/**
 * DASHBOARD COMPONENT
 *
 * Purpose: Main landing page showing business overview
 * Features:
 * - Revenue and outstanding balance stats
 * - Multi-currency support
 * - Recent invoices list
 * - Responsive design (desktop table + mobile cards)
 * - Data caching with smartFetch
 * - Performance optimizations with useMemo
 */

import { useState, useEffect, useTransition, useMemo } from "react";
import { Link } from "react-router-dom";
import api from "../utils/api";
import { useAuth } from "../context/AuthContext";
import { useDataCache } from "../context/DataCacheContext";
import {
  StatCard,
  DashboardSkeleton,
  StatusBadge,
  EmptyState,
} from "../components/UI";
import {
  fmtCurrency,
  fmtDate,
  currencySymbol,
  DEFAULT_CURRENCY,
} from "../utils/helpers";

export default function Dashboard() {
  // ──────────────────────────────────────────────────────────────────────────
  // HOOKS & STATE
  // ──────────────────────────────────────────────────────────────────────────

  // Get current logged-in user from authentication context
  const { user } = useAuth();

  // Get caching functions from DataCacheContext (smartFetch, invalidate, etc.)
  const { smartFetch } = useDataCache();

  // State for dashboard statistics (revenue, outstanding, overdue counts, etc.)
  const [stats, setStats] = useState(null);

  // State for recent invoices (limited to 6 most recent)
  const [recent, setRecent] = useState([]);

  // Loading state - shows skeleton while data is being fetched
  const [loading, setLoading] = useState(true);

  // useTransition prevents UI freezing during heavy updates
  // startTransition marks state updates as low priority (non-urgent)
  const [, startTransition] = useTransition();

  // ──────────────────────────────────────────────────────────────────────────
  // EFFECT: FETCH DATA ON COMPONENT MOUNT
  // ──────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    // cancelled flag prevents state updates if component unmounts before data arrives
    let cancelled = false;

    const load = async () => {
      try {
        // Fetch both stats and invoices in parallel (better performance)
        await Promise.all([
          // Fetch dashboard statistics (totalRevenue, outstanding, overdue, paid, etc.)
          smartFetch(
            "dashboard:stats", // Unique cache key
            () => api.get("/invoices/stats").then((r) => r.data), // API call function
            {
              onData: (d) => {
                // Update stats when data arrives (use transition for smoother UI)
                if (!cancelled) startTransition(() => setStats(d));
              },
            },
          ),
          // Fetch recent invoices (page 1, limit 6) for dashboard list
          smartFetch(
            "dashboard:invoices:v2", // v2 forces fresh fetch, avoids stale pre-pagination cache
            () => api.get("/invoices?page=1&limit=6").then((r) => { const p = r.data; if (Array.isArray(p)) return p; if (Array.isArray(p.data)) return p.data; return []; }),
            {
              onData: (d) => {
                // Update recent invoices when data arrives
                if (!cancelled) startTransition(() => setRecent(Array.isArray(d) ? d : []));
              },
            },
          ),
        ]);
      } catch (e) {
        console.error("Failed to load dashboard data:", e);
      } finally {
        // Set loading to false ONLY if component is still mounted
        if (!cancelled) setLoading(false);
      }
    };

    load();

    // Cleanup function runs when component unmounts
    return () => {
      cancelled = true; // Prevents state updates on unmounted component
    };
  }, []); // Empty dependency array = run only once on mount

  // ──────────────────────────────────────────────────────────────────────────
  // MEMOIZED VALUES (Performance Optimizations)
  // ──────────────────────────────────────────────────────────────────────────

  /**
   * Greeting based on time of day
   * Memoized with empty deps = calculated once, never changes
   */
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12
      ? "Good morning"
      : hour < 17
        ? "Good afternoon"
        : "Good evening";
  }, []);

  /**
   * Last currency from recent invoices (or default)
   * Used for displaying main stats in correct currency
   * Recalculates only when 'recent' array changes
   */
  const lastCurrency = useMemo(
    () => recent[0]?.currency || DEFAULT_CURRENCY,
    [recent], // Dependency: recent array
  );

  /**
   * Currency symbol ($, €, £, etc.) for the last currency
   */
  const lastSym = useMemo(
    () => currencySymbol(lastCurrency),
    [lastCurrency], // Dependency: lastCurrency
  );

  /**
   * Calculate revenue and outstanding totals grouped by currency
   * This is an EXPENSIVE operation (loops through invoices)
   * Memoized to run ONLY when 'recent' changes
   */
  const { currencyTotals, hasMixedCurrencies } = useMemo(() => {
    const totals = {};

    recent.forEach((inv) => {
      const c = inv.currency || DEFAULT_CURRENCY;

      // Initialize currency bucket if not exists
      if (!totals[c]) totals[c] = { revenue: 0, outstanding: 0 };

      // Add to revenue if invoice is paid
      if (inv.status === "paid") totals[c].revenue += inv.total;

      // Calculate outstanding balance for unpaid/overdue/partial invoices
      if (["unpaid", "overdue", "partial"].includes(inv.status)) {
        totals[c].outstanding += inv.total - (inv.amountPaid || 0);
      }
    });

    const hasMixed = Object.keys(totals).length > 1;
    return { currencyTotals: totals, hasMixedCurrencies: hasMixed };
  }, [recent]); // ONLY recalculates when recent changes!

  /**
   * Data for the 4 main stat cards at the top
   * Memoized to avoid recreating array on every render
   */
  const statCardsData = useMemo(
    () => [
      {
        label: `Revenue (${lastCurrency})`,
        value: fmtCurrency(stats?.totalRevenue || 0, lastCurrency),
        icon: "💰",
        color: "text-emerald-600",
        bg: "bg-emerald-50",
      },
      {
        label: `Outstanding (${lastCurrency})`,
        value: fmtCurrency(stats?.outstanding || 0, lastCurrency),
        icon: "⏳",
        color: "text-amber-600",
        bg: "bg-amber-50",
      },
      {
        label: "Overdue",
        value: stats?.overdue || 0,
        icon: "🚨",
        color: "text-red-600",
        bg: "bg-red-50",
      },
      {
        label: "Total Paid",
        value: stats?.paid || 0,
        icon: "✅",
        color: "text-brand-600",
        bg: "bg-brand-50",
      },
    ],
    [stats, lastCurrency], // Dependencies: stats or currency changes
  );

  /**
   * Secondary stats (Total Invoices, Unpaid, Partial)
   * Displayed in 3 smaller cards
   */
  const summaryStats = useMemo(
    () => [
      { label: "Total Invoices", val: stats?.total || 0 },
      { label: "Unpaid", val: stats?.unpaid || 0 },
      { label: "Partial", val: stats?.partial || 0 },
    ],
    [stats], // Only recalculates when stats changes
  );

  /**
   * Table headers array (static, never changes)
   * Memoized with empty deps = created once, never again
   */
  const tableHeaders = useMemo(
    () => ["Invoice #", "Client", "Date", "Due", "Amount", "Status"],
    [], // Empty array = never recalculates
  );

  // ──────────────────────────────────────────────────────────────────────────
  // EARLY RETURN: Show loading skeleton while data is being fetched
  // ──────────────────────────────────────────────────────────────────────────

  if (loading && !stats) return <DashboardSkeleton />;

  // ──────────────────────────────────────────────────────────────────────────
  // RENDER: Dashboard UI
  // ──────────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 pb-6">
      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* HEADER SECTION - Greeting + New Invoice Button */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            {greeting}, {user?.username?.split(" ")[0]} 👋
          </h1>
          <p className="text-slate-400 dark:text-slate-500 text-sm mt-0.5">
            Here's your business overview
            {lastCurrency && (
              <span className="ml-2 px-2 py-0.5 bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 text-xs font-bold rounded-full border border-brand-100 dark:border-brand-800">
                {lastCurrency} {lastSym}
              </span>
            )}
          </p>
        </div>
        <Link
          to="/invoices/new"
          className="btn-primary flex items-center gap-2 self-start sm:self-auto"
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
          New Invoice
        </Link>
      </div>

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* MULTI-CURRENCY SUMMARY (only shown if multiple currencies exist) */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      {hasMixedCurrencies && (
        <div className="card p-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-3">
            Revenue by Currency (Recent Invoices)
          </h3>
          <div className="flex flex-wrap gap-3">
            {Object.entries(currencyTotals).map(([cur, totals]) => (
              <div
                key={cur}
                className="flex items-center gap-3 bg-slate-50 dark:bg-gray-800 px-3 py-2 rounded-xl"
              >
                <span className="text-xs font-black text-brand-500">{cur}</span>
                <div className="text-xs space-y-0.5">
                  {totals.revenue > 0 && (
                    <div className="text-emerald-600 dark:text-emerald-400">
                      Paid: {fmtCurrency(totals.revenue, cur)}
                    </div>
                  )}
                  {totals.outstanding > 0 && (
                    <div className="text-amber-600 dark:text-amber-400">
                      Due: {fmtCurrency(totals.outstanding, cur)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* MAIN STAT CARDS - Revenue, Outstanding, Overdue, Total Paid */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {statCardsData.map((card, index) => (
          <StatCard key={index} {...card} />
        ))}
      </div>

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* SECONDARY STATS - Total Invoices, Unpaid, Partial */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-3">
        {summaryStats.map((s) => (
          <div key={s.label} className="card p-4 text-center">
            <div className="text-2xl font-black text-slate-800 dark:text-slate-100">
              {s.val}
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 font-medium mt-0.5">
              {s.label}
            </div>
          </div>
        ))}
      </div>

      {/* ──────────────────────────────────────────────────────────────────── */}
      {/* RECENT INVOICES TABLE (Desktop + Mobile responsive) */}
      {/* ──────────────────────────────────────────────────────────────────── */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-gray-800">
          <h2 className="font-bold text-slate-800 dark:text-slate-100 text-base">
            Recent Invoices
          </h2>
          <Link
            to="/invoices"
            className="text-xs text-brand-500 font-semibold hover:text-brand-700 dark:hover:text-brand-300 transition"
          >
            View all →
          </Link>
        </div>

        {/* Empty state: No invoices yet */}
        {recent.length === 0 ? (
          <EmptyState
            icon="🧾"
            title="No invoices yet"
            desc="Create your first invoice to get started"
            action={
              <Link to="/invoices/new" className="btn-primary">
                Create Invoice
              </Link>
            }
          />
        ) : (
          <>
            {/* DESKTOP VIEW: Full table (hidden on mobile) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-gray-800 border-b border-slate-100 dark:border-gray-700">
                    {tableHeaders.map((h) => (
                      <th
                        key={h}
                        className="text-left px-5 py-3 text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 overflow-hidden"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-gray-800">
                  {recent.map((inv) => {
                    const cur = inv.currency || DEFAULT_CURRENCY;
                    return (
                      <tr
                        key={inv._id}
                        className="hover:bg-slate-50 dark:hover:bg-gray-800 transition"
                      >
                        {/* Invoice Number (clickable link) */}
                        <td className="px-5 py-3.5">
                          <Link
                            to={`/invoices/${inv._id}`}
                            className="font-semibold text-brand-500 hover:text-brand-700 dark:hover:text-brand-300 transition"
                          >
                            {inv.invoiceNumber}
                          </Link>
                        </td>

                        {/* Client Name */}
                        <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">
                          {inv.clientId?.name || "—"}
                        </td>

                        {/* Issue Date */}
                        <td className="px-5 py-3.5 text-slate-500 dark:text-slate-500">
                          {fmtDate(inv.issueDate)}
                        </td>

                        {/* Due Date */}
                        <td className="px-5 py-3.5 text-slate-500 dark:text-slate-500">
                          {fmtDate(inv.dueDate)}
                        </td>

                        {/* Amount & Due Balance */}
                        <td className="px-5 py-3.5">
                          <div className="font-black text-slate-900 dark:text-white">
                            {fmtCurrency(inv.total, cur)}
                          </div>
                          {inv.amountPaid > 0 && inv.status !== "paid" && (
                            <div className="text-xs text-amber-500 font-medium">
                              Due:{" "}
                              {fmtCurrency(inv.total - inv.amountPaid, cur)}
                            </div>
                          )}
                        </td>

                        {/* Status Badge */}
                        <td className="px-5 py-3.5">
                          <StatusBadge status={inv.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* MOBILE VIEW: Card list (visible only on mobile) */}
            <div className="sm:hidden divide-y divide-slate-50 dark:divide-gray-800">
              {recent.map((inv) => {
                const cur = inv.currency || DEFAULT_CURRENCY;
                return (
                  <Link
                    key={inv._id}
                    to={`/invoices/${inv._id}`}
                    className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-gray-800 transition"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-sm font-semibold text-brand-500">
                          {inv.invoiceNumber}
                        </span>
                        <StatusBadge status={inv.status} />
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {inv.clientId?.name || "—"} · Due {fmtDate(inv.dueDate)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-black text-slate-900 dark:text-white text-sm">
                        {fmtCurrency(inv.total, cur)}
                      </div>
                      <div className="text-xs text-slate-400 dark:text-slate-500">
                        {cur}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
