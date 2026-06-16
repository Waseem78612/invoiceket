import {
  useState, useEffect, useRef, useTransition, useCallback,
} from "react";
import { Link } from "react-router-dom";
import api from "../utils/api";
import toast from "react-hot-toast";
import { useDataCache } from "../context/DataCacheContext";
import {
  Avatar, ClientsSkeleton, EmptyState, PageHeader, Modal, ConfirmDialog, Spinner,
} from "../components/UI";

const PAGE_LIMIT = 12; // 12 clients per page

// ── Highlight matching text ────────────────────────────────────────────────
const Highlight = ({ text = "", query = "" }) => {
  if (!query.trim()) return <span>{text}</span>;
  const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
  const parts = text.split(regex);
  return (
    <span>
      {parts.map((part, i) =>
        regex.test(part)
          ? <mark key={i} className="bg-amber-200 dark:bg-amber-700/60 text-amber-900 dark:text-amber-100 rounded px-0.5">{part}</mark>
          : <span key={i}>{part}</span>
      )}
    </span>
  );
};

// ── Pagination — Previous / Next only ────────────────────────────────────
// Previous is DISABLED on page 1, Next is DISABLED on last page
function Pagination({ pagination, onPage, onPrefetch }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total, limit, hasNext, hasPrev } = pagination;
  const from = (page - 1) * limit + 1;
  const to   = Math.min(page * limit, total);
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-gray-800">
      <span className="text-xs text-slate-400 font-medium">
        Showing <span className="font-bold text-slate-600 dark:text-slate-300">{from}–{to}</span> of{" "}
        <span className="font-bold text-slate-600 dark:text-slate-300">{total}</span> clients
        &nbsp;·&nbsp;Page{" "}
        <span className="font-bold text-slate-600 dark:text-slate-300">{page}</span>/{totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          onClick={() => onPage(page - 1)}
          onMouseEnter={() => onPrefetch?.(page - 1)}
          disabled={!hasPrev}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-slate-400 hover:border-brand-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition">
          ← Previous
        </button>
        <button
          onClick={() => onPage(page + 1)}
          onMouseEnter={() => onPrefetch?.(page + 1)}
          disabled={!hasNext}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-slate-400 hover:border-brand-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition">
          Next →
        </button>
      </div>
    </div>
  );
}

// ── Client Form Modal ──────────────────────────────────────────────────────
const ClientFormModal = ({ initial, onClose, onSaved }) => {
  const [form, setForm] = useState(
    initial
      ? { name:initial.name, email:initial.email, company:initial.company||"", phone:initial.phone||"", address:initial.address||"", notes:initial.notes||"" }
      : { name:"", email:"", phone:"", company:"", address:"", notes:"" }
  );
  const [loading, setLoading] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim())  return toast.error("Name is required");
    if (!form.email.trim()) return toast.error("Email is required");
    setLoading(true);
    try {
      if (initial?._id) {
        const { data } = await api.put(`/clients/${initial._id}`, form);
        toast.success("Client updated");
        onSaved(data, "edit");
      } else {
        const { data } = await api.post("/clients", form);
        toast.success("Client added");
        onSaved(data, "add");
      }
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save client");
    } finally { setLoading(false); }
  };

  const fields = [
    { key:"name",    label:"Full Name *",  placeholder:"John Smith",       type:"text"  },
    { key:"email",   label:"Email *",      placeholder:"john@company.com", type:"email" },
    { key:"company", label:"Company",      placeholder:"Acme Corp",        type:"text"  },
    { key:"phone",   label:"Phone",        placeholder:"+92 300 1234567",  type:"tel"   },
    { key:"address", label:"Address",      placeholder:"123 Main St",      type:"text"  },
  ];

  return (
    <Modal title={initial ? "Edit Client" : "New Client"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {fields.map((f) => (
            <div key={f.key} className={f.key === "address" ? "sm:col-span-2" : ""}>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">{f.label}</label>
              <input type={f.type} placeholder={f.placeholder} className="input" value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} />
            </div>
          ))}
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">Notes</label>
            <textarea rows={2} placeholder="Any notes about this client…" className="input resize-none" value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </div>
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2">
            {loading && <Spinner size="sm" />}
            {loading ? "Saving…" : initial ? "Update Client" : "Add Client"}
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ── Main Clients Page ──────────────────────────────────────────────────────
export function ClientsPage() {
  const { smartFetch, buildKey, getCache, setCache, invalidate } = useDataCache();
  const [clients, setClients]       = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState("");
  const [page, setPage]             = useState(1);
  const [modal, setModal]           = useState(null);
  const [deleting, setDeleting]     = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [, startTransition]         = useTransition();

  // ── useRef: latest values always available, no stale closures ────────────
  const searchRef  = useRef("");     // holds latest search string
  const pageRef    = useRef(1);      // holds latest page number
  const inputRef   = useRef(null);   // for autofocus on mount

  // ── Core fetch — explicit params, zero stale closure risk ────────────────
  const abortRef = useRef(null);

  const doFetch = useCallback(async (p, q) => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    const params = new URLSearchParams({ page: p, limit: PAGE_LIMIT });
    if (q.trim()) params.append("search", q.trim());
    const cacheKey = buildKey("clients", {
      page: p,
      ...(q.trim() && { search: q.trim() }),
    });
    await smartFetch(
      cacheKey,
      () => api.get(`/clients?${params}`, { signal: controller.signal }).then((r) => r.data),
      {
        onData: (d) => {
          if (controller.signal.aborted) return;
          startTransition(() => {
            setClients(d.data || []);
            setPagination(d.pagination || null);
            setLoading(false);
          });
        },
        onError: (err) => {
          if (err?.code === "ERR_CANCELED" || controller.signal.aborted) return;
          toast.error("Failed to load clients");
          setLoading(false);
        },
      },
    );
  }, [smartFetch, buildKey]);

  const fetchClients = useCallback((p, q) => {
    return doFetch(p ?? pageRef.current, q ?? searchRef.current);
  }, [doFetch]);

  // ── Hover prefetch ────────────────────────────────────────────────────────
  const prefetchPage = useCallback((p) => {
    if (!p || p < 1) return;
    if (pagination && p > pagination.totalPages) return;
    const q = searchRef.current;
    const params = new URLSearchParams({ page: p, limit: PAGE_LIMIT });
    if (q.trim()) params.append("search", q.trim());
    const cacheKey = buildKey("clients", {
      page: p,
      ...(q.trim() && { search: q.trim() }),
    });
    if (getCache(cacheKey)) return;
    api.get(`/clients?${params}`)
      .then((r) => setCache(cacheKey, r.data))
      .catch(() => {});
  }, [buildKey, getCache, setCache, pagination]);

  useEffect(() => { doFetch(pageRef.current, searchRef.current); }, [page]); // eslint-disable-line
  useEffect(() => { inputRef.current?.focus(); }, []);

  // ── Search — ref updated synchronously BEFORE state update ───────────────
  // This guarantees doFetch always receives the correct latest value
  // even when backspace is pressed rapidly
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
      doFetch(1, val);
    }, 400);
  }, [doFetch]);
  const handlePageChange = (n) => {
    setPage(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onSaved = useCallback((c, type) => {
    invalidate("clients"); // Wipe all client cache pages
    if (type === "add") {
      setPage(1);
      fetchClients(1, search);
    } else {
      // Edit: instant in-place update, no refetch needed
      setClients((prev) => prev.map((x) => x._id === c._id ? c : x));
    }
  }, [search, fetchClients, invalidate]);

  const handleDelete = useCallback(async () => {
    setDeleting(confirmDel);
    try {
      await api.delete(`/clients/${confirmDel}`);
      invalidate("clients");
      toast.success("Client deleted");
      const newPage = clients.length === 1 && page > 1 ? page - 1 : page;
      setPage(newPage);
      fetchClients(newPage, search);
    } catch { toast.error("Failed to delete"); }
    finally { setDeleting(null); setConfirmDel(null); }
  }, [confirmDel, clients.length, page, search, invalidate, fetchClients]);

  if (loading && clients.length === 0) return <ClientsSkeleton />;

  return (
    <div className="space-y-5 pb-6">
      <PageHeader
        title="Clients"
        subtitle={
          pagination
            ? `${pagination.total} client${pagination.total !== 1 ? "s" : ""} · Page ${pagination.page} of ${pagination.totalPages}`
            : "Loading…"
        }
        action={
          <button onClick={() => setModal("new")} className="btn-primary flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            Add Client
          </button>
        }
      />

      {/* Search */}
      <div className="relative">
        <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          ref={inputRef}
          placeholder="Search by name, email, company, phone…"
          className="input pl-10 pr-10"
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
        />
        {search && (
          <button onClick={() => { searchRef.current = ""; handleSearch(""); }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition text-sm">
            ✕
          </button>
        )}
      </div>

      {search && pagination && (
        <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
          <span>🔍 Results for "{search}"</span>
          <span className="px-2 py-0.5 bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 rounded-full font-semibold">
            {pagination.total} result{pagination.total !== 1 ? "s" : ""}
          </span>
        </div>
      )}

      {clients.length === 0 ? (
        <EmptyState
          icon="👥"
          title={search ? "No clients match your search" : "No clients yet"}
          desc={search ? `No results for "${search}"` : "Add your first client to get started"}
          action={!search && <button onClick={() => setModal("new")} className="btn-primary">Add Client</button>}
        />
      ) : (
        <>
          {/* Client Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {clients.map((c) => (
              <div key={c._id} className="card p-5 hover:shadow-md transition-shadow flex flex-col">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={c.name} size="md" />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white text-sm truncate">
                        <Highlight text={c.name} query={search} />
                      </div>
                      {c.company && (
                        <div className="text-xs text-slate-400 dark:text-slate-500 truncate">
                          <Highlight text={c.company} query={search} />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button onClick={() => setModal(c)} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition">✏️</button>
                    <button onClick={() => setConfirmDel(c._id)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition">🗑</button>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400 flex-1">
                  <div className="flex items-center gap-2">
                    <span>📧</span>
                    <span className="truncate"><Highlight text={c.email} query={search} /></span>
                  </div>
                  {c.phone && (
                    <div className="flex items-center gap-2">
                      <span>📞</span>
                      <span><Highlight text={c.phone} query={search} /></span>
                    </div>
                  )}
                  {c.address && (
                    <div className="flex items-center gap-2">
                      <span>📍</span>
                      <span className="truncate"><Highlight text={c.address} query={search} /></span>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-gray-800 space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400 dark:text-slate-500">Total Billed</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{(c.totalBilled || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-emerald-500">Total Paid</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">{(c.totalPaid || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs border-t border-slate-100 dark:border-gray-800 pt-1">
                    <span className="text-amber-500 font-bold">Balance Due</span>
                    <span className="font-black text-amber-600 dark:text-amber-400">
                      {((c.totalBilled || 0) - (c.totalPaid || 0)).toFixed(2)}
                    </span>
                  </div>
                  <Link to={`/invoices/new?clientId=${c._id}`}
                    className="block text-center text-xs text-brand-500 font-semibold hover:underline pt-1">
                    + New Invoice
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination below grid — with hover prefetch */}
          <div className="card p-4">
            <Pagination pagination={pagination} onPage={handlePageChange} onPrefetch={prefetchPage} />
          </div>
        </>
      )}

      {modal && (
        <ClientFormModal
          initial={modal === "new" ? null : modal}
          onClose={() => setModal(null)}
          onSaved={onSaved}
        />
      )}
      {confirmDel && (
        <ConfirmDialog
          message="Delete this client? Their invoice history will remain."
          onConfirm={handleDelete}
          onCancel={() => setConfirmDel(null)}
          loading={deleting === confirmDel}
        />
      )}
    </div>
  );
}

export default ClientsPage;
