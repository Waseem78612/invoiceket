/**
 * INVOICE FORM COMPONENT
 *
 * Purpose: Create or edit invoices with products, clients, taxes, and discounts
 *
 * Key Features:
 * - Searchable product dropdown with stock tracking
 * - Searchable client picker
 * - Dynamic line items (add/remove rows)
 * - Real-time calculations (subtotal, tax, total)
 * - Form validation before submission
 * - Optimized with useCallback and useMemo to prevent unnecessary re-renders
 */

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import api from "../utils/api";
import toast from "react-hot-toast";
import { LoadingPage, Spinner } from "../components/UI";
import {
  today,
  dueIn,
  calcTotals,
  fmtCurrency,
  currencySymbol,
  CURRENCY_LIST,
} from "../utils/helpers";

/**
 * Generate a unique ID for line items
 * Used as React key and to track items without backend ID
 *
 * How it works:
 * Math.random() → 0.73456789
 * .toString(36) → "0.p6x4z3k2j" (base-36 includes letters)
 * .slice(2,9) → "p6x4z3k" (remove "0." take 7 chars)
 */
const uid = () => Math.random().toString(36).slice(2, 9);

/**
 * Create a blank line item template
 * Called when user clicks "Add Line Item"
 *
 * Why: Provides default structure for new invoice rows
 */
const blankItem = () => ({
  _id: uid(), // Unique temporary ID for React key
  productId: null, // References selected product from database
  description: "", // Product description (manual or from product)
  unit: "pcs", // Unit of measurement (pieces, kg, etc.)
  quantity: 1, // Quantity of items
  rate: 0, // Price per unit
});

// ============================================================
// SEARCHABLE PRODUCT SELECT COMPONENT
// ============================================================
// Purpose: Dropdown that lets users search and select products
// Features: Real-time search, stock display, low stock warnings
// ============================================================

const SearchableProductSelect = ({
  products, // Array of all products from API
  value, // Currently selected product ID
  currency, // Currency for price display (USD, PKR, etc.)
  onChange, // Callback when product is selected/unselected
  autoFocus = false, // Auto-focus input when new row is added
}) => {
  const [open, setOpen] = useState(false); // Dropdown open/closed
  const [query, setQuery] = useState(""); // Search text
  const wrapRef = useRef(null); // Reference to container (for click outside)
  const inputRef = useRef(null); // Reference to input (for focus)

  /**
   * Memoize selected product lookup
   * Why: Prevents re-searching products array on every render
   * Only recalculates when products array or selected value changes
   */
  const selected = useMemo(
    () => products.find((p) => p._id === value),
    [products, value],
  );

  /**
   * Auto-focus effect for newly added rows
   * Why: When user clicks "Add Line Item", focus automatically goes to new row's search input
   * Wait 100ms to ensure DOM is ready before focusing
   */
  useEffect(() => {
    if (autoFocus) {
      setTimeout(() => {
        inputRef.current?.focus(); // Focus the input
        setOpen(true); // Open dropdown immediately
      }, 100);
    }
  }, [autoFocus]);

  /**
   * Memoize filtered products based on search query
   * Why: Prevents re-filtering 100+ products on every render
   * Searches across: name, SKU, category, description
   * Case-insensitive search (toLowerCase)
   */
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (!query.trim()) return true; // No search = show all
      const s = query.toLowerCase();
      return (
        p.name?.toLowerCase().includes(s) ||
        p.sku?.toLowerCase().includes(s) ||
        p.category?.toLowerCase().includes(s) ||
        p.description?.toLowerCase().includes(s)
      );
    });
  }, [products, query]);

  /**
   * Click outside handler
   * Why: Close dropdown when user clicks anywhere outside the component
   * Adds event listener to entire document, removes on cleanup
   */
  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false); // Close dropdown if click is outside
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  /**
   * Select a product
   * Why: Memoized with useCallback to prevent recreation on each render
   * Called when user clicks on a product in dropdown
   */
  const pick = useCallback(
    (p) => {
      onChange(p._id); // Send product ID to parent
      setQuery(""); // Clear search query
      setOpen(false); // Close dropdown
    },
    [onChange],
  );

  /**
   * Clear current selection
   * Why: Allows user to remove selected product and search for another
   * e.stopPropagation() prevents click from bubbling to parent (which would reopen dropdown)
   */
  const clear = useCallback(
    (e) => {
      e.stopPropagation(); // Prevent parent div click handler
      onChange(""); // Clear selection in parent
      setQuery(""); // Clear search text
      setOpen(true); // Open dropdown to show products
      inputRef.current?.focus(); // Focus input for immediate typing
    },
    [onChange],
  );

  /**
   * Handle click on input area
   * Why: When user clicks anywhere on the select box, open dropdown
   */
  const handleInputClick = useCallback(() => {
    setOpen(true);
    inputRef.current?.focus();
  }, []);

  /**
   * Highlight matching text in search results
   * Why: Shows which part of the text matches the search query
   * Uses regex to find matches, then wraps them in <mark> tags (yellow highlight)
   * Returns array of strings and React elements (can't use useMemo for JSX)
   */
  const hl = useCallback((text = "", q = "") => {
    if (!q.trim()) return text;
    // Escape special regex characters to prevent errors (e.g., "10.5" should search for "10.5", not "10.5" as regex)
    const re = new RegExp(
      `(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
      "gi",
    );
    const parts = text.split(re); // Split text into matched/unmatched parts
    return parts.map((p, i) =>
      re.test(p) ? (
        <mark
          key={i}
          className="bg-amber-200 dark:bg-amber-700/60 text-amber-900 dark:text-amber-100 rounded px-0.5 not-italic"
        >
          {p}
        </mark>
      ) : (
        p
      ),
    );
  }, []);

  return (
    <div ref={wrapRef} className="relative">
      {/* Main input area - click anywhere to open dropdown */}
      <div
        onClick={handleInputClick}
        className={`input flex items-center gap-2 cursor-pointer min-h-[42px] ${
          open ? "ring-2 ring-brand-500 border-transparent" : ""
        }`}
      >
        {/* State 1: Product selected AND dropdown closed */}
        {selected && !open ? (
          <>
            {/* Show selected product name and unit */}
            <span className="flex-1 text-slate-800 dark:text-slate-100 text-sm truncate">
              {selected.name}{" "}
              <span className="text-slate-400 dark:text-slate-500 text-xs">
                ({selected.unit})
              </span>
            </span>
            {/* Clear button - removes selection */}
            <button
              type="button"
              onClick={clear}
              className="text-slate-400 hover:text-red-400 transition flex-shrink-0 text-xs leading-none"
            >
              ✕
            </button>
          </>
        ) : (
          /* State 2: No selection OR dropdown open - show search input */
          <input
            ref={inputRef}
            type="text"
            placeholder="Search product by name, SKU, category…"
            className="flex-1 bg-transparent outline-none text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value); // Update search text
              setOpen(true); // Keep dropdown open while typing
            }}
            onFocus={() => setOpen(true)} // Open dropdown on focus
          />
        )}

        {/* Dropdown arrow icon - rotates 180deg when open */}
        <svg
          className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </div>

      {/* Dropdown menu - only shown when open = true */}
      {open && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-xl shadow-2xl max-h-60 overflow-y-auto">
          {/* Header - shows column labels and result count */}
          <div className="px-3 py-2 border-b border-slate-100 dark:border-gray-800 flex justify-between items-center sticky top-0 bg-white dark:bg-gray-900">
            <span className="text-xs text-slate-400 dark:text-slate-500">
              name · SKU · category
            </span>
            <span className="text-xs font-semibold text-brand-500">
              {filteredProducts.length} result
              {filteredProducts.length !== 1 ? "s" : ""}
            </span>
          </div>

          {/* Clear selection option - appears above products */}
          <button
            type="button"
            onClick={() => {
              onChange("");
              setQuery("");
              setOpen(false);
            }}
            className="w-full px-3 py-2 text-left text-xs text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-gray-800 transition italic"
          >
            — Clear selection —
          </button>

          {/* Product list */}
          {filteredProducts.length === 0 ? (
            <div className="px-4 py-4 text-center text-sm text-slate-400 dark:text-slate-500">
              No products match "{query}"
            </div>
          ) : (
            filteredProducts.map((p) => {
              // Check if stock is low (trackStock enabled AND stock ≤ alert threshold)
              const isLow = p.trackStock && p.stock <= p.lowStockAlert;
              // Check if this product is currently selected
              const isSelected = value === p._id;

              return (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => pick(p)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-gray-800 transition text-left gap-2 ${
                    isSelected ? "bg-brand-50 dark:bg-brand-900/20" : ""
                  }`}
                >
                  {/* Left side: Product details */}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {hl(p.name, query)} {/* Highlight search match */}
                      {isSelected && (
                        <span className="ml-1 text-brand-500 text-xs">
                          ✓ Selected
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 dark:text-slate-500 flex gap-1.5 flex-wrap">
                      {p.sku && (
                        <span className="bg-slate-100 dark:bg-gray-800 px-1 rounded font-mono">
                          {hl(p.sku, query)}
                        </span>
                      )}
                      <span>{hl(p.category, query)}</span>
                      <span className="text-brand-400 dark:text-brand-500 font-bold">
                        {p.unit}
                      </span>
                    </div>
                  </div>

                  {/* Right side: Price and stock info */}
                  <div className="text-right flex-shrink-0">
                    <div className="text-sm font-bold text-brand-500">
                      {fmtCurrency(p.price, currency)}
                    </div>
                    {p.trackStock && (
                      <div
                        className={`text-xs ${
                          isLow
                            ? "text-amber-500 font-semibold"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {p.stock} {p.unit} {isLow ? "⚠️" : ""}
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================
// SEARCHABLE CLIENT PICKER COMPONENT
// ============================================================
// Purpose: Dropdown that lets users search and select clients
// Features: Search by name, email, company, or phone
// Shows client balance if available
// ============================================================

const ClientPicker = ({ clients, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);

  // Memoize selected client to prevent re-finding on every render
  const selected = useMemo(
    () => clients.find((c) => c._id === value),
    [clients, value],
  );

  // Memoize filtered clients based on search
  const filteredClients = useMemo(() => {
    return clients.filter((c) => {
      if (!query.trim()) return true;
      const s = query.toLowerCase();
      return (
        c.name?.toLowerCase().includes(s) ||
        c.email?.toLowerCase().includes(s) ||
        c.company?.toLowerCase().includes(s) ||
        c.phone?.toLowerCase().includes(s)
      );
    });
  }, [clients, query]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target))
        setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const pick = useCallback(
    (client) => {
      onChange(client._id);
      setQuery("");
      setOpen(false);
    },
    [onChange],
  );

  const clear = useCallback(() => {
    onChange("");
    setQuery("");
    inputRef.current?.focus();
  }, [onChange]);

  // Highlight search matches (same as product component)
  const hl = useCallback((text = "", q = "") => {
    if (!q.trim()) return text;
    const regex = new RegExp(
      `(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
      "gi",
    );
    const parts = text.split(regex);
    return parts.map((p, i) =>
      regex.test(p) ? (
        <mark
          key={i}
          className="bg-amber-200 dark:bg-amber-700/60 text-amber-900 dark:text-amber-100 rounded px-0.5 not-italic"
        >
          {p}
        </mark>
      ) : (
        p
      ),
    );
  }, []);

  return (
    <div ref={wrapperRef} className="relative">
      <div
        onClick={() => {
          setOpen(true);
          inputRef.current?.focus();
        }}
        className={`input flex items-center gap-2 cursor-pointer min-h-[42px] ${
          open ? "ring-2 ring-brand-500 border-transparent" : ""
        }`}
      >
        {selected && !open ? (
          <>
            <span className="flex-1 text-slate-800 dark:text-slate-100 text-sm font-medium">
              {selected.name}
              {selected.company ? ` — ${selected.company}` : ""}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                clear();
              }}
              className="text-slate-400 hover:text-red-400 transition flex-shrink-0 text-xs"
            >
              ✕
            </button>
          </>
        ) : (
          <input
            ref={inputRef}
            type="text"
            placeholder={
              open ? "Type name, email, company, phone…" : "— Select a client —"
            }
            className="flex-1 bg-transparent outline-none text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
          />
        )}
        <svg
          className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </div>

      {open && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-xl shadow-2xl max-h-64 overflow-y-auto">
          <div className="px-3 py-2 border-b border-slate-100 dark:border-gray-800 flex items-center justify-between">
            <span className="text-xs text-slate-400 dark:text-slate-500">
              🔍 Search by name, email, company, phone
            </span>
            <span className="text-xs font-semibold text-brand-500">
              {filteredClients.length} result
              {filteredClients.length !== 1 ? "s" : ""}
            </span>
          </div>

          {filteredClients.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <div className="text-2xl mb-1">👥</div>
              <div className="text-sm text-slate-500 dark:text-slate-400">
                No clients match "{query}"
              </div>
              <a
                href="/clients"
                className="text-xs text-brand-500 hover:underline mt-1 block"
              >
                Add a new client →
              </a>
            </div>
          ) : (
            <div className="py-1">
              {filteredClients.map((c) => (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => pick(c)}
                  className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-brand-50 dark:hover:bg-brand-900/20 transition text-left ${
                    value === c._id ? "bg-brand-50 dark:bg-brand-900/20" : ""
                  }`}
                >
                  {/* Avatar - first letter of name */}
                  <div className="w-8 h-8 rounded-full bg-brand-500 flex items-center justify-center text-white text-xs font-bold flex-shrink-0 mt-0.5">
                    {c.name?.charAt(0).toUpperCase()}
                  </div>

                  {/* Client details */}
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                      {hl(c.name, query)}
                      {value === c._id && (
                        <span className="ml-2 text-xs text-brand-500">✓</span>
                      )}
                    </div>
                    {c.company && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {hl(c.company, query)}
                      </div>
                    )}
                    <div className="text-xs text-slate-400 dark:text-slate-500">
                      {hl(c.email, query)}
                      {c.phone && (
                        <span className="ml-2">{hl(c.phone, query)}</span>
                      )}
                    </div>
                  </div>

                  {/* Client balance if available */}
                  {(c.totalBilled || 0) > 0 && (
                    <div className="text-right flex-shrink-0">
                      <div className="text-xs text-slate-400 dark:text-slate-500">
                        Balance
                      </div>
                      <div
                        className={`text-xs font-bold ${
                          c.totalBilled - c.totalPaid > 0
                            ? "text-amber-500"
                            : "text-emerald-500"
                        }`}
                      >
                        {((c.totalBilled || 0) - (c.totalPaid || 0)).toFixed(2)}
                      </div>
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================
// MAIN INVOICE FORM COMPONENT
// ============================================================
// Purpose: Create or edit invoices with full functionality
// Features: Dynamic line items, tax, discount, partial payments
// ============================================================

export default function InvoiceForm() {
  // URL parameters
  const { id } = useParams(); // Invoice ID for editing
  const [searchParams] = useSearchParams(); // Query params (e.g., ?clientId=123)
  const navigate = useNavigate(); // Programmatic navigation
  const isEdit = Boolean(id); // True if editing existing invoice

  // State management
  const [clients, setClients] = useState([]); // All clients from API
  const [products, setProducts] = useState([]); // All products from API
  const [loading, setLoading] = useState(true); // Loading state
  const [saving, setSaving] = useState(false); // Save in progress
  const [newRowAutoFocus, setNewRowAutoFocus] = useState(false); // Auto-focus new rows

  // Form data
  const [form, setForm] = useState({
    clientId: searchParams.get("clientId") || "", // ← FROM URL QUERY PARAMETERS
    invoiceNumber: "", // ← EMPTY STRING (user fills)
    issueDate: today(), // ← FROM HELPER FUNCTION
    dueDate: dueIn(30), // ← FROM HELPER FUNCTION
    status: "unpaid", // ← HARDCODED DEFAULT
    items: [blankItem()], // ← FROM LOCAL FUNCTION
    taxRate: 0,
    discount: 0,
    amountPaid: 0,
    notes: "",
    currency: "PKR",
  });

  /**
   * Fetch initial data when component mounts
   * Why: Need clients, products, and invoice data (if editing)
   * Runs once because dependency array [id, isEdit] is stable
   */
  useEffect(() => {
    const init = async () => {
      try {
        // Fetch clients and products in parallel for better performance
        // Both endpoints now return { data: [], pagination: {} } — extract .data array
        const [cRes, pRes] = await Promise.all([
          api.get("/clients?page=1&limit=1000"),
          api.get("/products?page=1&limit=1000"),
        ]);
        setClients(Array.isArray(cRes.data.data) ? cRes.data.data : cRes.data);
        setProducts(Array.isArray(pRes.data.data) ? pRes.data.data : pRes.data);

        if (isEdit) {
          // Editing existing invoice - fetch current data
          const { data } = await api.get(`/invoices/${id}`);
          setForm({
            clientId: data.clientId?._id || data.clientId || "",
            invoiceNumber: data.invoiceNumber,
            issueDate: data.issueDate?.slice(0, 10),
            dueDate: data.dueDate?.slice(0, 10),
            status: data.status,
            items: data.items.map((i) => ({
              ...i,
              _id: i._id || uid(), // Add temporary ID if missing
              productId: i.productId?._id || i.productId || null,
            })),
            taxRate: data.taxRate || 0,
            discount: data.discount || 0,
            amountPaid: data.amountPaid || 0,
            notes: data.notes || "",
            currency: data.currency || "PKR",
          });
        } else {
          // New invoice - get next invoice number from backend
          const { data: numData } = await api.get("/invoices/next-number");
          setForm((f) => ({ ...f, invoiceNumber: numData.invoiceNumber }));
        }
      } catch {
        toast.error("Failed to load data");
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [id, isEdit]);

  /**
   * Update a single form field
   * Why: Memoized to prevent recreation on each render
   * Uses functional update to ensure we have latest state
   */
  const setFormState = useCallback((k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
  }, []);

  /**
   * Update a specific field in a line item
   * Why: Used by product selector, unit dropdown, quantity, rate inputs
   * Creates new array with updated item (immutable update)
   */
  const setItem = useCallback((idx, k, v) => {
    setForm((f) => {
      const items = [...f.items];
      items[idx] = { ...items[idx], [k]: v };
      return { ...f, items };
    });
  }, []);

  /**
   * Add a new blank line item
   * Why: User clicks "Add Line Item" button
   * Sets autoFocus flag to true so new row's search input gets focus
   */
  const addItem = useCallback(() => {
    setForm((f) => ({ ...f, items: [...f.items, blankItem()] }));
    setNewRowAutoFocus(true);
    setTimeout(() => setNewRowAutoFocus(false), 200);
  }, []);

  /**
   * Remove a line item
   * Why: User clicks trash icon on a row
   * Prevents removing last item (invoice must have at least one line)
   */
  const removeItem = useCallback((idx) => {
    setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  }, []);

  /**
   * Select a product for a specific row
   * Why: When user selects product from dropdown
   * Auto-fills description, unit, and rate from product data
   */
  const pickProduct = useCallback((idx, product) => {
    setForm((f) => {
      const items = [...f.items];
      items[idx] = {
        ...items[idx],
        productId: product._id,
        description: product.name,
        unit: product.unit,
        rate: product.price,
      };
      return { ...f, items };
    });
  }, []);

  // ============================================================
  // CALCULATIONS - Memoized to prevent recalculating on every render
  // ============================================================

  // Calculate subtotal, tax amount, and total from line items
  const { subtotal, taxAmount, total } = useMemo(
    () => calcTotals(form.items, form.taxRate),
    [form.items, form.taxRate],
  );

  // Apply discount (ensure never goes below 0)
  const discountedTotal = useMemo(
    () => Math.max(0, total - Number(form.discount || 0)),
    [total, form.discount],
  );

  // Calculate remaining balance after payments
  const amountDue = useMemo(
    () => discountedTotal - Number(form.amountPaid || 0),
    [discountedTotal, form.amountPaid],
  );

  // Get currency symbol ($, €, ₨, etc.) for display
  const sym = useMemo(() => currencySymbol(form.currency), [form.currency]);

  /**
   * Submit form to create or update invoice
   * Why: Memoized to prevent recreation on each render
   * Validates required fields before submission
   * Converts string values to numbers before sending to API
   */
  const submit = useCallback(
    async (e) => {
      e.preventDefault();

      // Validation
      if (!form.invoiceNumber.trim())
        return toast.error("Invoice number required");
      if (form.items.some((i) => !i.description.trim() && !i.productId))
        return toast.error(
          "Each item needs a product selected or a description",
        );

      setSaving(true);
      try {
        // Prepare payload with proper number types
        const payload = {
          ...form,
          discount: Number(form.discount || 0),
          amountPaid: Number(form.amountPaid || 0),
          items: form.items.map((i) => ({
            productId: i.productId || null,
            description: i.description,
            unit: i.unit || "pcs",
            quantity: Number(i.quantity),
            rate: Number(i.rate),
            amount: Number(i.quantity) * Number(i.rate),
          })),
        };

        if (isEdit) {
          await api.put(`/invoices/${id}`, payload);
          toast.success("Invoice updated");
          navigate(`/invoices/${id}`);
        } else {
          const { data } = await api.post("/invoices", payload);
          toast.success("Invoice created!");
          navigate(`/invoices/${data._id}`);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to save");
      } finally {
        setSaving(false);
      }
    },
    [form, id, isEdit, navigate],
  );

  // Show loading spinner while fetching data
  if (loading) return <LoadingPage />;

  // Reusable label class for form fields
  const label =
    "block text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5";

  return (
    <form onSubmit={submit} className="pb-8 space-y-5 max-w-3xl">
      {/* Header with back button */}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => navigate(-1)} // Go back to previous page
          className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-gray-800 rounded-xl transition"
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
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </button>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
          {isEdit ? "Edit Invoice" : "New Invoice"}
        </h1>
      </div>

      {/* Invoice Details Section */}
      <div className="card p-5 space-y-4">
        <h2 className="font-bold text-slate-700 dark:text-slate-300 text-sm uppercase tracking-wider">
          Invoice Details
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Invoice Number */}
          <div>
            <label className={label}>Invoice Number *</label>
            <input
              className="input"
              value={form.invoiceNumber}
              onChange={(e) => setFormState("invoiceNumber", e.target.value)}
              required
            />
          </div>

          {/* Status Dropdown */}
          <div>
            <label className={label}>Status</label>
            <select
              className="input"
              value={form.status}
              onChange={(e) => setFormState("status", e.target.value)}
            >
              {["draft", "unpaid", "partial", "paid", "overdue"].map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </div>

          {/* Issue Date */}
          <div>
            <label className={label}>Issue Date *</label>
            <input
              type="date"
              className="input"
              value={form.issueDate}
              onChange={(e) => setFormState("issueDate", e.target.value)}
              required
            />
          </div>

          {/* Due Date */}
          <div>
            <label className={label}>Due Date *</label>
            <input
              type="date"
              className="input"
              value={form.dueDate}
              onChange={(e) => setFormState("dueDate", e.target.value)}
              required
            />
          </div>

          {/* Currency Selection */}
          <div>
            <label className={label}>Currency</label>
            <select
              className="input"
              value={form.currency}
              onChange={(e) => setFormState("currency", e.target.value)}
            >
              {CURRENCY_LIST.map((c) => (
                <option key={c} value={c}>
                  {c} — {currencySymbol(c)}
                </option>
              ))}
            </select>
          </div>

          {/* Client Picker - Optional */}
          <div className="sm:col-span-2">
            <label className={label}>
              Client
              <span className="badge-optional">Optional</span>
            </label>
            <ClientPicker
              clients={clients}
              value={form.clientId}
              onChange={(v) => setFormState("clientId", v)}
            />
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5">
              💡 Skip for walk-in or cash sales. Add client when you want to
              track payment history.
            </p>
            {clients.length === 0 && (
              <p className="text-xs text-amber-600 mt-1.5 font-medium">
                No clients yet.{" "}
                <a href="/clients" className="underline">
                  Add a client first →
                </a>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Line Items Section */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-700 dark:text-slate-300 text-sm uppercase tracking-wider">
            Line Items
          </h2>
          <span className="text-xs font-bold text-brand-500 bg-brand-50 dark:bg-brand-900/30 px-2.5 py-1 rounded-lg">
            {form.currency} {sym}
          </span>
        </div>

        {/* Desktop Header - Hidden on mobile, shows column labels */}
        <div className="hidden sm:grid grid-cols-12 gap-2 px-1">
          {[
            ["Product", 4],
            ["Unit", 1],
            ["Qty", 2],
            [`Rate(${sym})`, 2],
            ["Amount", 2],
            ["", 1],
          ].map(([h, span]) => (
            <div
              key={h}
              className={`col-span-${span} text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 truncate overflow-hidden`}
            >
              {h}
            </div>
          ))}
        </div>

        {/* Line Items List */}
        {form.items.map((item, idx) => (
          <div key={item._id} className="grid grid-cols-12 gap-2 items-start">
            {/* Product Selector */}
            <div className="col-span-12 sm:col-span-4">
              <SearchableProductSelect
                products={products}
                value={item.productId || ""}
                currency={form.currency}
                autoFocus={newRowAutoFocus && idx === form.items.length - 1}
                onChange={(productId) => {
                  if (!productId) {
                    setItem(idx, "productId", "");
                    setItem(idx, "description", "");
                  } else {
                    const p = products.find((p) => p._id === productId);
                    if (p) pickProduct(idx, p);
                  }
                }}
              />
            </div>

            {/* Unit Selector */}
            <div className="col-span-4 sm:col-span-1">
              <select
                className="input text-xs px-2 py-2.5"
                value={item.unit}
                onChange={(e) => setItem(idx, "unit", e.target.value)}
              >
                {[
                  "pcs",
                  "kg",
                  "g",
                  "lb",
                  "oz",
                  "m",
                  "cm",
                  "mm",
                  "L",
                  "mL",
                  "box",
                  "pack",
                  "set",
                  "pair",
                  "dozen",
                  "hr",
                  "day",
                ].map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            {/* Quantity Input */}
            <input
              type="number"
              min="0"
              step="0.001"
              placeholder="1"
              className="input col-span-3 sm:col-span-2 text-right"
              value={item.quantity}
              onChange={(e) => setItem(idx, "quantity", e.target.value)}
            />

            {/* Rate Input */}
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              className="input col-span-5 sm:col-span-2 text-right"
              value={item.rate}
              onChange={(e) => setItem(idx, "rate", e.target.value)}
            />

            {/* Amount Display (calculated) */}
            <div className="col-span-10 sm:col-span-2 flex items-center justify-end pr-1 pt-2.5">
              <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {fmtCurrency(
                  (item.quantity || 0) * (item.rate || 0),
                  form.currency,
                )}
              </span>
            </div>

            {/* Delete Button - Disabled if only one item */}
            <button
              type="button"
              onClick={() => removeItem(idx)}
              disabled={form.items.length === 1}
              className="col-span-2 sm:col-span-1 p-1.5 mt-1 text-slate-300 hover:text-red-400 disabled:opacity-20 flex justify-center transition rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20"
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
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        ))}

        {/* Add Line Item Button */}
        <button
          type="button"
          onClick={addItem}
          className="flex items-center gap-1.5 text-sm text-brand-500 font-semibold hover:text-brand-700 transition mt-1"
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
          Add Line Item
        </button>
      </div>

      {/* Totals and Payment Section */}
      <div className="card p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Tax Rate */}
          <div>
            <label className={label}>Tax Rate (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              className="input"
              value={form.taxRate}
              onChange={(e) => setFormState("taxRate", e.target.value)}
            />
          </div>

          {/* Discount */}
          <div>
            <label className={label}>Discount ({sym})</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className="input"
              placeholder="0.00"
              value={form.discount}
              onChange={(e) => setFormState("discount", e.target.value)}
            />
          </div>

          {/* Amount Paid — with ALL button to fill full payable amount */}
          <div>
            <label className={label}>Amount Paid ({sym})</label>
            <div className="flex gap-2 items-stretch">
              <input
                type="number"
                min="0"
                step="0.01"
                className="input flex-1"
                placeholder="0.00"
                value={form.amountPaid}
                onChange={(e) => setFormState("amountPaid", e.target.value)}
              />
              {/* ALL button — fills amount paid with the exact total due
                  Accounts for: subtotal + tax − discount = discountedTotal
                  Clicking sets amountPaid = discountedTotal so Balance Due = 0 */}
              <button
                type="button"
                onClick={() => setFormState("amountPaid", discountedTotal > 0 ? discountedTotal : 0)}
                title={`Pay full amount: ${fmtCurrency(discountedTotal, form.currency)}`}
                className="px-3 py-2 bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 text-white text-xs font-bold rounded-xl transition whitespace-nowrap flex-shrink-0 flex items-center gap-1"
              >
                ✓ All
              </button>
            </div>
            {/* Helper text showing the full amount the All button will fill */}
            {discountedTotal > 0 && (
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5">
                Full amount:{" "}
                <button
                  type="button"
                  onClick={() => setFormState("amountPaid", discountedTotal)}
                  className="text-emerald-500 font-semibold hover:underline"
                >
                  {fmtCurrency(discountedTotal, form.currency)}
                </button>
              </p>
            )}
          </div>

          {/* Notes */}
          <div className="sm:col-span-2">
            <label className={label}>Notes / Payment Terms</label>
            <textarea
              rows={2}
              className="input resize-none"
              placeholder="e.g. Net 30, thank you for your business…"
              value={form.notes}
              onChange={(e) => setFormState("notes", e.target.value)}
            />
          </div>
        </div>

        {/* Summary Box - Shows calculated totals */}
        <div className="flex justify-end">
          <div className="w-72 space-y-2 bg-slate-50 dark:bg-gray-800 rounded-2xl p-4 overflow-auto">
            {/* Subtotal */}
            <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400">
              <span>Subtotal</span>
              <span>{fmtCurrency(subtotal, form.currency)}</span>
            </div>

            {/* Tax - Only show if tax rate > 0 */}
            {Number(form.taxRate) > 0 && (
              <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400">
                <span>Tax ({form.taxRate}%)</span>
                <span>{fmtCurrency(taxAmount, form.currency)}</span>
              </div>
            )}

            {/* Discount - Only show if discount > 0 */}
            {Number(form.discount) > 0 && (
              <div className="flex justify-between text-sm text-emerald-600 dark:text-emerald-400">
                <span>Discount</span>
                <span>− {fmtCurrency(form.discount, form.currency)}</span>
              </div>
            )}

            {/* Total after discount */}
            <div className="flex justify-between text-base font-black text-slate-900 dark:text-white border-t border-slate-200 dark:border-gray-700 pt-2">
              <span>Total</span>
              <span>{fmtCurrency(discountedTotal, form.currency)}</span>
            </div>

            {/* Payment information - Only show if payments made */}
            {Number(form.amountPaid) > 0 && (
              <>
                <div className="flex justify-between text-sm text-emerald-600 dark:text-emerald-400">
                  <span>Paid</span>
                  <span>− {fmtCurrency(form.amountPaid, form.currency)}</span>
                </div>

                {/* Balance Due with dynamic styling based on amount */}
                <div
                  className={`flex justify-between text-sm font-bold border-t border-slate-200 dark:border-gray-700 pt-2 ${
                    amountDue < 0
                      ? "text-violet-600 dark:text-violet-400"
                      : amountDue === 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-amber-600 dark:text-amber-400"
                  }`}
                >
                  <span>
                    {amountDue < 0
                      ? "Change / Credit"
                      : amountDue === 0
                        ? "Fully Paid ✓"
                        : "Balance Due"}
                  </span>
                  <span>
                    {amountDue < 0
                      ? `− ${fmtCurrency(Math.abs(amountDue), form.currency)}`
                      : fmtCurrency(amountDue, form.currency)}
                  </span>
                </div>

                {/* Extra note for overpayment */}
                {amountDue < 0 && (
                  <p className="text-xs text-violet-500 dark:text-violet-400 text-right">
                    Customer paid{" "}
                    {fmtCurrency(Math.abs(amountDue), form.currency)} extra
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col-reverse sm:flex-row gap-3 justify-end">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="btn-secondary"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="btn-primary flex items-center justify-center gap-2 min-w-[160px]"
        >
          {saving && <Spinner size="sm" />}
          {saving ? "Saving…" : isEdit ? "Update Invoice" : "Create Invoice"}
        </button>
      </div>
    </form>
  );
}
