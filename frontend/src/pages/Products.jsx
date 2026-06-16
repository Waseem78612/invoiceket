import {
  useState, useEffect, useTransition, useMemo, useCallback, useRef,
} from "react";
import api from "../utils/api";
import toast from "react-hot-toast";
import { useDataCache } from "../context/DataCacheContext";
import {
  PageHeader, Modal, ConfirmDialog, Spinner, EmptyState, ProductsSkeleton,
} from "../components/UI";
import { fmtCurrency, DEFAULT_CURRENCY } from "../utils/helpers";

const PAGE_LIMIT = 20; // 20 products per page
const UNITS = ["pcs","kg","g","lb","oz","m","cm","mm","L","mL","box","pack","set","pair","dozen","hr","day"];
const UNIT_LABELS = { pcs:"Pieces",kg:"Kilograms",g:"Grams",lb:"Pounds",oz:"Ounces",m:"Meters",cm:"Centimeters",mm:"Millimeters",L:"Litres",mL:"Millilitres",box:"Box",pack:"Pack",set:"Set",pair:"Pair",dozen:"Dozen",hr:"Hour",day:"Day" };
const blankForm = { name:"",description:"",sku:"",category:"General",unit:"pcs",price:"",costPrice:"",stock:"0",lowStockAlert:"5",trackStock:true,isActive:true };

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
        <span className="font-bold text-slate-600 dark:text-slate-300">{total}</span> products
        &nbsp;·&nbsp;Page{" "}
        <span className="font-bold text-slate-600 dark:text-slate-300">{page}</span>/{totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button onClick={() => onPage(page - 1)} onMouseEnter={() => onPrefetch?.(page - 1)} disabled={!hasPrev}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-slate-400 hover:border-brand-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition">
          ← Previous
        </button>
        <button onClick={() => onPage(page + 1)} onMouseEnter={() => onPrefetch?.(page + 1)} disabled={!hasNext}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-slate-400 hover:border-brand-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition">
          Next →
        </button>
      </div>
    </div>
  );
}

// ── Product Modal ──────────────────────────────────────────────────────────
const ProductModal = ({ initial, onClose, onSaved }) => {
  const [form, setForm] = useState(initial ? {
    name:initial.name, description:initial.description||"", sku:initial.sku||"",
    category:initial.category||"General", unit:initial.unit||"pcs", price:initial.price,
    costPrice:initial.costPrice||0, stock:initial.stock||0, lowStockAlert:initial.lowStockAlert||5,
    trackStock:initial.trackStock!==false, isActive:initial.isActive!==false,
  } : { ...blankForm });
  const [saving, setSaving] = useState(false);
  const set = useCallback((k, v) => setForm((f) => ({ ...f, [k]: v })), []);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Product name required");
    if (form.price === "" || Number(form.price) < 0) return toast.error("Valid price required");
    setSaving(true);
    try {
      const payload = { ...form, price:Number(form.price), costPrice:Number(form.costPrice||0), stock:Number(form.stock||0), lowStockAlert:Number(form.lowStockAlert||5) };
      const { data } = initial ? await api.put(`/products/${initial._id}`, payload) : await api.post("/products", payload);
      toast.success(initial ? "Product updated" : "Product added");
      onSaved(data, initial ? "edit" : "add");
      onClose();
    } catch (err) { toast.error(err.response?.data?.message || "Failed to save"); }
    finally { setSaving(false); }
  };

  return (
    <Modal title={initial ? "Edit Product" : "Add Product"} onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Product Name *</label>
            <input className="input" placeholder="e.g. Basmati Rice" value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Category</label>
            <input className="input" placeholder="e.g. Groceries" value={form.category} onChange={(e) => set("category", e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">SKU / Code</label>
            <input className="input" placeholder="e.g. RICE-001" value={form.sku} onChange={(e) => set("sku", e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Unit of Measure</label>
            <select className="input" value={form.unit} onChange={(e) => set("unit", e.target.value)}>
              {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]} ({u})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Selling Price *</label>
            <input type="number" min="0" step="0.01" className="input" placeholder="0.00" value={form.price} onChange={(e) => set("price", e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Cost Price</label>
            <input type="number" min="0" step="0.01" className="input" placeholder="0.00" value={form.costPrice} onChange={(e) => set("costPrice", e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Current Stock ({form.unit})</label>
            <input type="number" min="0" step="0.001" className="input" value={form.stock} onChange={(e) => set("stock", e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Low Stock Alert ({form.unit})</label>
            <input type="number" min="0" step="0.001" className="input" value={form.lowStockAlert} onChange={(e) => set("lowStockAlert", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Description</label>
            <textarea rows={2} className="input resize-none" placeholder="Optional description…" value={form.description} onChange={(e) => set("description", e.target.value)} />
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => set("trackStock", !form.trackStock)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${form.trackStock ? "bg-brand-500" : "bg-slate-200 dark:bg-gray-700"}`}>
              <span className="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform"
                style={{ transform: form.trackStock ? "translateX(18px)" : "translateX(2px)" }} />
            </button>
            <span className="text-sm text-slate-700 dark:text-slate-300">Track inventory</span>
          </div>
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1 flex items-center justify-center gap-2">
            {saving && <Spinner size="sm" />}
            {saving ? "Saving…" : initial ? "Update Product" : "Add Product"}
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ── Stock Modal ────────────────────────────────────────────────────────────
const StockModal = ({ product, onClose, onUpdated }) => {
  const [type, setType]     = useState("add");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const newStock = useMemo(() => {
    const num = Number(amount || 0);
    if (type === "set")      return num;
    if (type === "add")      return product.stock + num;
    return Math.max(0, product.stock - num);
  }, [amount, type, product.stock]);

  const submit = async (e) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) return toast.error("Enter a valid amount");
    setSaving(true);
    try {
      const { data } = await api.patch(`/products/${product._id}/stock`, { adjustment: Number(amount), type });
      toast.success("Stock updated");
      onUpdated(data);
      onClose();
    } catch { toast.error("Failed to update stock"); }
    finally { setSaving(false); }
  };

  return (
    <Modal title={`Adjust Stock — ${product.name}`} onClose={onClose} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-2">
          {[["add","➕ Add"],["subtract","➖ Remove"],["set","📌 Set"]].map(([v, label]) => (
            <button key={v} type="button" onClick={() => setType(v)}
              className={`flex-1 py-2 text-xs font-bold rounded-xl border transition ${type === v ? "bg-brand-500 text-white border-brand-500" : "border-slate-200 dark:border-gray-700 text-slate-600 dark:text-slate-400"}`}>
              {label}
            </button>
          ))}
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Amount ({product.unit})</label>
          <input type="number" min="0" step="0.001" className="input" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </div>
        <div className="flex justify-between text-sm p-3 bg-slate-50 dark:bg-gray-800 rounded-xl">
          <span className="text-slate-500 dark:text-slate-400">Current: <strong>{product.stock} {product.unit}</strong></span>
          {amount && <span className="text-brand-500 font-bold">→ {newStock} {product.unit}</span>}
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1 flex items-center justify-center gap-2">
            {saving && <Spinner size="sm" />}Update Stock
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ── Main Products Page ─────────────────────────────────────────────────────
export default function ProductsPage() {
  const { smartFetch, buildKey, getCache, setCache, invalidate } = useDataCache();
  const [products, setProducts]     = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState("");
  const [page, setPage]             = useState(1);
  const [modal, setModal]           = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [deleting, setDeleting]     = useState(false);
  const [, startTransition]         = useTransition();

  // ── useRef holds LATEST values — eliminates stale closure on backspace ───
  const searchRef = useRef("");
  const pageRef   = useRef(1);

  // ── Core fetch — always receives explicit params, no stale closure ────────
  const abortRef = useRef(null);

  const doFetch = useCallback(async (p, q) => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    const params = new URLSearchParams({ page: p, limit: PAGE_LIMIT });
    if (q.trim()) params.append("search", q.trim());
    const cacheKey = buildKey("products", { page: p, ...(q.trim() && { search: q.trim() }) });
    await smartFetch(
      cacheKey,
      () => api.get(`/products?${params}`, { signal: controller.signal }).then((r) => r.data),
      {
        onData: (d) => {
          if (controller.signal.aborted) return;
          startTransition(() => {
            setProducts(d.data || []);
            setPagination(d.pagination || null);
            setLoading(false);
          });
        },
        onError: (err) => {
          if (err?.code === "ERR_CANCELED" || controller.signal.aborted) return;
          toast.error("Failed to load products");
          setLoading(false);
        },
      },
    );
  }, [smartFetch, buildKey]);

  const fetchProducts = useCallback((p, q) => {
    return doFetch(p ?? pageRef.current, q ?? searchRef.current);
  }, [doFetch]);

  // ── Hover prefetch ────────────────────────────────────────────────────────
  const prefetchPage = useCallback((p) => {
    if (!p || p < 1) return;
    if (pagination && p > pagination.totalPages) return;
    const q = searchRef.current;
    const params = new URLSearchParams({ page: p, limit: PAGE_LIMIT });
    if (q.trim()) params.append("search", q.trim());
    const cacheKey = buildKey("products", { page: p, ...(q.trim() && { search: q.trim() }) });
    if (getCache(cacheKey)) return;
    api.get(`/products?${params}`)
      .then((r) => setCache(cacheKey, r.data))
      .catch(() => {});
  }, [buildKey, getCache, setCache, pagination]);

  useEffect(() => { doFetch(pageRef.current, searchRef.current); }, [page]); // eslint-disable-line

  // ── Search — ref updated first (sync) before state (async) ───────────────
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
  const handlePageChange = (n) => { pageRef.current = n; setPage(n); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const onSaved = useCallback((product, type) => {
    invalidate("products");
    if (type === "add") { setPage(1); fetchProducts(1, search); }
    else setProducts((prev) => prev.map((p) => p._id === product._id ? product : p));
  }, [search, fetchProducts, invalidate]);

  const onUpdated = useCallback((product) => {
    invalidate("products");
    setProducts((prev) => prev.map((p) => p._id === product._id ? product : p));
  }, [invalidate]);

  const handleDelete = useCallback(async () => {
    setDeleting(true);
    try {
      await api.delete(`/products/${confirmDel}`);
      invalidate("products");
      toast.success("Product deleted");
      const newPage = products.length === 1 && page > 1 ? page - 1 : page;
      setPage(newPage);
      fetchProducts(newPage, search);
    } catch { toast.error("Failed to delete"); }
    finally { setDeleting(false); setConfirmDel(null); }
  }, [confirmDel, products.length, page, search, invalidate, fetchProducts]);

  const lowStock = useMemo(
    () => products.filter((p) => p.trackStock && p.stock <= p.lowStockAlert && p.isActive),
    [products],
  );

  if (loading && products.length === 0) return <ProductsSkeleton />;

  return (
    <div className="space-y-5 pb-6">
      <PageHeader
        title="Products & Inventory"
        subtitle={pagination ? `${pagination.total} products · Page ${pagination.page} of ${pagination.totalPages}` : "Loading…"}
        action={
          <button onClick={() => setModal("new")} className="btn-primary flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            Add Product
          </button>
        }
      />

      {lowStock.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-4">
          <span className="text-amber-600 dark:text-amber-400 font-bold text-sm">⚠️ Low Stock Alert</span>
          <div className="flex flex-wrap gap-2 mt-2">
            {lowStock.map((p) => (
              <span key={p._id} className="text-xs bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-700 px-2.5 py-1 rounded-full font-medium">
                {p.name} — {p.stock} {p.unit} left
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="relative">
        <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input type="text" placeholder="Search by name, SKU, category…" className="input pl-10 pr-10"
          value={search} onChange={(e) => handleSearch(e.target.value)} />
        {search && (
          <button onClick={() => { searchRef.current = ""; handleSearch(""); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm transition">✕</button>
        )}
      </div>

      {products.length === 0 ? (
        <EmptyState icon="📦" title={search ? "No products found" : "No products yet"}
          desc={search ? "Try a different search" : "Add products to use in invoices with automatic stock tracking"}
          action={!search && <button onClick={() => setModal("new")} className="btn-primary">Add Product</button>}
        />
      ) : (
        <>
          <div className="hidden sm:block card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-gray-800 border-b border-slate-100 dark:border-gray-700">
                  {["Product","Category","Unit","Price","Stock","Status",""].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-gray-800">
                {products.map((product) => {
                  const isLow = product.trackStock && product.stock <= product.lowStockAlert;
                  return (
                    <tr key={product._id} className="hover:bg-slate-50 dark:hover:bg-gray-800 transition group">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{product.name}</div>
                        {product.sku && <div className="text-xs text-slate-400">{product.sku}</div>}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{product.category}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 text-xs font-bold rounded-lg">{product.unit}</span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{fmtCurrency(product.price, DEFAULT_CURRENCY)}</td>
                      <td className="px-4 py-3">
                        {product.trackStock
                          ? <span className={`font-bold ${isLow ? "text-amber-500" : "text-slate-700 dark:text-slate-300"}`}>{product.stock} {product.unit}{isLow && " ⚠️"}</span>
                          : <span className="text-slate-400 text-xs">Not tracked</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${product.isActive ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 border-emerald-200" : "bg-slate-100 dark:bg-gray-800 text-slate-500 border-slate-200"}`}>
                          {product.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition">
                          {product.trackStock && <button onClick={() => setModal({ type:"stock", product })} className="p-1.5 text-slate-400 hover:text-brand-500 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition">📦</button>}
                          <button onClick={() => setModal(product)} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition">✏️</button>
                          <button onClick={() => setConfirmDel(product._id)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition">🗑</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="px-5 py-4">
              <Pagination pagination={pagination} onPage={handlePageChange} onPrefetch={prefetchPage} />
            </div>
          </div>

          <div className="sm:hidden space-y-3">
            {products.map((product) => {
              const isLow = product.trackStock && product.stock <= product.lowStockAlert;
              return (
                <div key={product._id} className="card p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{product.name}</div>
                      <div className="text-xs text-slate-400">{product.category} · {product.sku}</div>
                    </div>
                    <span className="px-2 py-0.5 bg-brand-50 dark:bg-brand-900/30 text-brand-600 text-xs font-bold rounded-lg">{product.unit}</span>
                  </div>
                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 dark:border-gray-800">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{fmtCurrency(product.price, DEFAULT_CURRENCY)}</div>
                    <div className={`text-sm font-semibold ${isLow ? "text-amber-500" : "text-slate-600 dark:text-slate-400"}`}>
                      {product.trackStock ? `${product.stock} ${product.unit}` : "—"}
                    </div>
                    <div className="flex gap-2 text-xs font-semibold">
                      {product.trackStock && <button onClick={() => setModal({ type:"stock", product })} className="text-brand-500">📦</button>}
                      <button onClick={() => setModal(product)} className="text-amber-500">Edit</button>
                      <button onClick={() => setConfirmDel(product._id)} className="text-red-500">Del</button>
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="card p-4">
              <Pagination pagination={pagination} onPage={handlePageChange} onPrefetch={prefetchPage} />
            </div>
          </div>
        </>
      )}

      {modal === "new" && <ProductModal onClose={() => setModal(null)} onSaved={onSaved} />}
      {modal && modal !== "new" && modal.type !== "stock" && <ProductModal initial={modal} onClose={() => setModal(null)} onSaved={onSaved} />}
      {modal?.type === "stock" && <StockModal product={modal.product} onClose={() => setModal(null)} onUpdated={onUpdated} />}
      {confirmDel && <ConfirmDialog message="Delete this product? This cannot be undone." onConfirm={handleDelete} onCancel={() => setConfirmDel(null)} loading={deleting} />}
    </div>
  );
}
