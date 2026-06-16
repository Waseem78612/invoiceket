import {
  useState, useTransition, useCallback, useEffect, useRef,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../utils/api";
import toast from "react-hot-toast";
import { useDataCache } from "../context/DataCacheContext";
import {
  InvoicesSkeleton, EmptyState, PageHeader, ConfirmDialog,
} from "../components/UI";
import { fmtCurrency, DEFAULT_CURRENCY, fmtDate } from "../utils/helpers";

const STATUSES = ["all", "unpaid", "partial", "paid", "overdue", "draft"];
const STATUS_OPTIONS = ["draft", "unpaid", "partial", "paid", "overdue"];
const PAGE_LIMIT = 20; // 20 invoices per page

// ── Pagination — Previous / Next only ────────────────────────────────────
// Previous is DISABLED on page 1 (no previous page)
// Next is DISABLED on last page (no more records)
function Pagination({ pagination, onPage, onPrefetch }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total, limit, hasNext, hasPrev } = pagination;
  const from = (page - 1) * limit + 1;
  const to   = Math.min(page * limit, total);
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-gray-800">
      <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">
        Showing <span className="font-bold text-slate-600 dark:text-slate-300">{from}–{to}</span> of{" "}
        <span className="font-bold text-slate-600 dark:text-slate-300">{total}</span> invoices
        &nbsp;·&nbsp;Page{" "}
        <span className="font-bold text-slate-600 dark:text-slate-300">{page}</span>/{totalPages}
      </span>
      <div className="flex items-center gap-2">
        {/* Previous — disabled on page 1, prefetch on hover */}
        <button
          onClick={() => onPage(page - 1)}
          onMouseEnter={() => onPrefetch?.(page - 1)}
          disabled={!hasPrev}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-slate-400 hover:border-brand-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >← Previous</button>
        {/* Next — disabled on last page, prefetch on hover */}
        <button
          onClick={() => onPage(page + 1)}
          onMouseEnter={() => onPrefetch?.(page + 1)}
          disabled={!hasNext}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-slate-400 hover:border-brand-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >Next →</button>
      </div>
    </div>
  );
}

export default function InvoicesPage() {
  const { smartFetch, buildKey, getCache, setCache, invalidate } = useDataCache();
  const [invoices, setInvoices]     = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState("");
  const [status, setStatus]         = useState("all");
  const [page, setPage]             = useState(1);
  const [confirmDel, setConfirmDel] = useState(null);
  const [deleting, setDeleting]     = useState(false);
  const [, startTransition]         = useTransition();
  const navigate                    = useNavigate();

  // ── useRef holds LATEST values — never stale, no closure issues ──────────
  // This is the definitive fix for search backspace losing cursor/state
  const searchRef = useRef("");
  const statusRef = useRef("all");
  const pageRef   = useRef(1);

  // ── Core fetch — reads from refs, never from stale closure ───────────────
  // Ref holds the AbortController of the latest request
  // When a new request starts, the previous one is aborted — only latest wins
  const abortRef = useRef(null);

  const doFetch = useCallback(async (p, s, q) => {
    // Abort any in-flight request immediately
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    const params = new URLSearchParams({ page: p, limit: PAGE_LIMIT });
    if (s !== "all") params.append("status", s);
    if (q.trim())   params.append("search", q.trim());

    const cacheKey = buildKey("invoices", {
      page: p,
      ...(s !== "all" && { status: s }),
      ...(q.trim() && { search: q.trim() }),
    });

    await smartFetch(
      cacheKey,
      () => api.get(`/invoices?${params}`, { signal: controller.signal }).then((r) => r.data),
      {
        onData: (d) => {
          // Ignore if this request was aborted (a newer one is already running)
          if (controller.signal.aborted) return;
          startTransition(() => {
            setInvoices(d.data || []);
            setPagination(d.pagination || null);
            setLoading(false);
          });
        },
        onError: (err) => {
          if (err?.code === "ERR_CANCELED" || controller.signal.aborted) return;
          toast.error("Failed to load invoices");
          setLoading(false);
        },
      },
    );
  }, [smartFetch, buildKey]);

  // Stable wrapper — always reads latest ref values
  const fetchInvoices = useCallback((p, s, q) => {
    const _p = p ?? pageRef.current;
    const _s = s ?? statusRef.current;
    const _q = q ?? searchRef.current;
    return doFetch(_p, _s, _q);
  }, [doFetch]);

  // ── Hover prefetch ────────────────────────────────────────────────────────
  const prefetchPage = useCallback((p) => {
    if (!p || p < 1) return;
    if (pagination && p > pagination.totalPages) return;
    const s = statusRef.current;
    const q = searchRef.current;
    const params = new URLSearchParams({ page: p, limit: PAGE_LIMIT });
    if (s !== "all") params.append("status", s);
    if (q.trim())   params.append("search", q.trim());
    const cacheKey = buildKey("invoices", {
      page: p,
      ...(s !== "all" && { status: s }),
      ...(q.trim() && { search: q.trim() }),
    });
    if (getCache(cacheKey)) return;
    api.get(`/invoices?${params}`)
      .then((r) => setCache(cacheKey, r.data))
      .catch(() => {});
  }, [buildKey, getCache, setCache, pagination]);

  useEffect(() => {
    doFetch(pageRef.current, statusRef.current, searchRef.current);
  }, [page, status]); // eslint-disable-line

  // ── Search handler — updates ref FIRST then state ─────────────────────────
  // ref update is synchronous so doFetch always gets the latest value
  const debounceTimer = useRef(null);

  const handleSearch = useCallback((val) => {
    // Update ref and state immediately — cursor never jumps, no lag on typing
    searchRef.current = val;
    pageRef.current   = 1;
    setSearch(val);
    setPage(1);

    // Cancel previous pending API call (fixes backspace race condition)
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    // Only fire API call 300ms after user stops typing
    debounceTimer.current = setTimeout(() => { // 400ms — covers fast typists
      doFetch(1, statusRef.current, val);
    }, 400);
  }, [doFetch]);
  const handlePageChange = (n) => { pageRef.current = n; setPage(n); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const handleStatusChange = useCallback(async (id, newStatus) => {
    try {
      const { data } = await api.patch(`/invoices/${id}/status`, { status: newStatus });
      setInvoices((prev) => prev.map((inv) => inv._id === id ? { ...inv, status: data.status } : inv));
      invalidate("invoices");
      toast.success("Status updated");
    } catch (err) { toast.error(err.response?.data?.message || "Failed to update status"); }
  }, [invalidate]);

  const handleDelete = useCallback(async () => {
    setDeleting(true);
    try {
      await api.delete(`/invoices/${confirmDel}`);
      toast.success("Invoice deleted");
      invalidate("invoices");
      invalidate("dashboard");
      const newPage = invoices.length === 1 && page > 1 ? page - 1 : page;
      setPage(newPage);
      fetchInvoices(newPage, status, search);
    } catch (err) { toast.error(err.response?.data?.message || "Failed to delete"); }
    finally { setDeleting(false); setConfirmDel(null); }
  }, [confirmDel, invoices.length, page, status, search, invalidate, fetchInvoices]);

  if (loading && invoices.length === 0) return <InvoicesSkeleton />;

  return (
    <div className="space-y-5 pb-6">
      <PageHeader
        title="Invoices"
        subtitle={pagination ? `${pagination.total} invoice${pagination.total !== 1 ? "s" : ""} total · Page ${pagination.page} of ${pagination.totalPages}` : "Loading…"}
        action={
          <Link to="/invoices/new" className="btn-primary flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            New Invoice
          </Link>
        }
      />

      {/* Search + Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input type="text" placeholder="Search by invoice #, client name…" className="input pl-10 pr-10"
            value={search} onChange={(e) => handleSearch(e.target.value)} />
          {search && (
            <button onClick={() => { searchRef.current = ""; handleSearch(""); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm transition">✕</button>
          )}
        </div>
        <div className="flex gap-2 flex-wrap">
          {STATUSES.map((s) => (
            <button key={s} onClick={() => { statusRef.current = s; pageRef.current = 1; setStatus(s); setPage(1); }}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition capitalize ${
                status === s
                  ? "bg-brand-500 text-white border-brand-500"
                  : "border-slate-200 text-slate-500 hover:border-slate-300 bg-white dark:bg-gray-900 dark:border-gray-700 dark:text-slate-400"
              }`}>
              {s}
            </button>
          ))}
        </div>
      </div>

      {invoices.length === 0 ? (
        <EmptyState icon="🧾" title="No invoices found"
          desc={search ? "Try adjusting your search or filters" : "Create your first invoice to start tracking payments"}
          action={<Link to="/invoices/new" className="btn-primary">Create Invoice</Link>}
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden sm:block card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-gray-800 border-b border-slate-100 dark:border-gray-700">
                  {["#","Invoice No.","Client","Issue Date","Due Date","Amount","Status",""].map((h) => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-bold uppercase tracking-widest text-slate-400 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-gray-800">
                {invoices.map((invoice, idx) => (
                  <tr key={invoice._id} className="hover:bg-slate-50 dark:hover:bg-gray-800 transition group">
                    {/* Global row number: correct across pages e.g. page 2 starts at 21 */}
                    <td className="px-3 py-3.5 text-xs text-slate-400 dark:text-slate-500 font-mono text-center w-8">
                      {(pagination ? (pagination.page - 1) * pagination.limit : 0) + idx + 1}
                    </td>
                    <td className="px-5 py-3.5">
                      <Link to={`/invoices/${invoice._id}`} className="font-semibold text-brand-500 hover:text-brand-700 transition font-mono tracking-wide">
                        {invoice.invoiceNumber}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="truncate max-w-[140px] text-slate-700 dark:text-slate-300 font-medium">
                        {invoice.clientId?.name || "—"}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">{fmtDate(invoice.issueDate)}</td>
                    <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">{fmtDate(invoice.dueDate)}</td>
                    <td className="px-5 py-3.5 font-black text-slate-900 dark:text-white">
                      {fmtCurrency(invoice.total, invoice.currency || DEFAULT_CURRENCY)}
                    </td>
                    <td className="px-5 py-3.5">
                      <select value={invoice.status} onChange={(e) => handleStatusChange(invoice._id, e.target.value)}
                        className="text-xs font-semibold border rounded-xl px-2 py-1 focus:outline-none focus:ring-2 focus:ring-brand-400 bg-white dark:bg-gray-800 dark:border-gray-700 dark:text-slate-200 cursor-pointer capitalize">
                        {STATUS_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition">
                        <button onClick={() => navigate(`/invoices/${invoice._id}`)} className="p-1.5 text-slate-400 hover:text-brand-500 hover:bg-brand-50 rounded-lg transition text-sm">👁</button>
                        <button onClick={() => navigate(`/invoices/${invoice._id}/edit`)} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition text-sm">✏️</button>
                        <button onClick={() => setConfirmDel(invoice._id)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition text-sm">🗑</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-5 py-4">
              <Pagination pagination={pagination} onPage={handlePageChange} onPrefetch={prefetchPage} />
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="sm:hidden space-y-3">
            {invoices.map((invoice) => (
              <div key={invoice._id} className="card p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <Link to={`/invoices/${invoice._id}`} className="font-bold text-brand-500 text-sm font-mono tracking-wide">{invoice.invoiceNumber}</Link>
                    <div className="font-semibold text-slate-800 dark:text-slate-200 text-sm">{invoice.clientId?.name || "—"}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-slate-900 dark:text-white">{fmtCurrency(invoice.total, invoice.currency || DEFAULT_CURRENCY)}</div>
                    <div className="text-xs text-slate-400 mt-1 capitalize">{invoice.status}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-gray-700">
                  <span className="text-xs text-slate-400">Due {fmtDate(invoice.dueDate)}</span>
                  <div className="flex gap-3 text-xs font-semibold">
                    <button onClick={() => navigate(`/invoices/${invoice._id}`)} className="text-brand-500">View</button>
                    <button onClick={() => navigate(`/invoices/${invoice._id}/edit`)} className="text-amber-500">Edit</button>
                    <button onClick={() => setConfirmDel(invoice._id)} className="text-red-500">Delete</button>
                  </div>
                </div>
              </div>
            ))}
            <div className="card p-4">
              <Pagination pagination={pagination} onPage={handlePageChange} onPrefetch={prefetchPage} />
            </div>
          </div>
        </>
      )}

      {confirmDel && (
        <ConfirmDialog title="Delete Invoice"
          message="Are you sure you want to delete this invoice? This action cannot be undone."
          onConfirm={handleDelete} onCancel={() => setConfirmDel(null)} loading={deleting} />
      )}
    </div>
  );
}
