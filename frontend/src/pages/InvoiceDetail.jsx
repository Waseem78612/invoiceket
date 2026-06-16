// ============================================================
// PURPOSE: Single invoice view — shows full invoice details, allows payment recording,
// status changes, editing, PDF download/print, and email sending
//
// KEY FEATURE: PDF libs (jsPDF) are lazy-loaded on demand — only download when user
// clicks Print/Download (saves ~375KB from initial bundle)
// ============================================================

// Import React hooks for state and side effects
import { useState, useEffect } from "react";

// Import routing utilities for URL parameters and navigation
import { useParams, useNavigate, Link } from "react-router-dom";

// Custom API client with authentication headers
import api from "../utils/api";

// Toast notifications for user feedback (success/error messages)
import toast from "react-hot-toast";

// Custom hook to access logged-in user data (business info, etc.)
import { useAuth } from "../context/AuthContext";

// Reusable UI components
import {
  StatusBadge,
  LoadingPage,
  ConfirmDialog,
  Spinner,
  Modal,
} from "../components/UI";

// Helper functions: currency formatting, date formatting, default currency constant
import { fmtCurrency, DEFAULT_CURRENCY, fmtDate } from "../utils/helpers";

// ============================================================
// LAZY LOADING PATTERN: PDF generator loads ONLY when needed
// ============================================================
// This creates a singleton pattern that caches the PDF module after first load
// The (() => {})() is an IIFE (Immediately Invoked Function Expression)
// It returns an async function that imports the module once and caches it
const getPdfGenerator = (() => {
  let mod = null; // Cache variable - stores loaded module
  return async () => {
    if (!mod) mod = await import("../utils/pdfGenerator"); // Lazy load only once
    return mod.generateInvoicePDF; // Return the generator function
  };
})();

// ============================================================
// PRINT SIZE OPTIONS - Available paper formats for printing
// ============================================================
const PRINT_SIZES = [
  { id: "a4", label: "A4", desc: "Standard (210×297mm)" }, // Standard office paper
  { id: "a5", label: "A5", desc: "Half page (148×210mm)" }, // Smaller booklet size
  { id: "letter", label: "Letter", desc: "US Letter (216×279mm)" }, // North American standard
  { id: "thermal80", label: "Thermal 80mm", desc: "POS printer roll (80mm)" }, // Receipt printer wide
  { id: "thermal58", label: "Thermal 58mm", desc: "Small POS roll (58mm)" }, // Small receipt printer
];

// ============================================================
// PAYMENT MODAL COMPONENT
// Purpose: Popup form to record a payment against an invoice
// ============================================================
const PaymentModal = ({ invoice, onClose, onPaid }) => {
  // State for payment form fields
  const [amount, setAmount] = useState(""); // Payment amount entered by user
  const [note, setNote] = useState(""); // Optional payment reference note
  const [saving, setSaving] = useState(false); // Loading state while saving

  // Derived values from invoice data
  const remaining = invoice.total - (invoice.amountPaid || 0); // How much is still owed
  const cur = invoice.currency || DEFAULT_CURRENCY; // Currency code (USD, EUR, etc.)
  const parsedAmt = Number(amount) || 0; // Convert input string to number
  const isOverpaid = parsedAmt > remaining && remaining > 0; // Flag if paying more than owed
  const changeAmt = parsedAmt - remaining; // Amount of overpayment (credit)

  // Submit payment to API
  const submit = async (e) => {
    e.preventDefault(); // Prevent page refresh

    // Validation: must have positive amount
    if (!amount || parsedAmt <= 0)
      return toast.error("Enter a valid payment amount");

    setSaving(true); // Show loading spinner, disable buttons
    try {
      // PATCH request to record payment (partial or full)
      const { data } = await api.patch(`/invoices/${invoice._id}/payment`, {
        payment: parsedAmt,
        note,
      });

      // Show appropriate success message based on overpayment status
      if (isOverpaid) {
        toast.success(
          `Payment recorded! Change due: ${fmtCurrency(changeAmt, cur)}`,
        );
      } else {
        toast.success("Payment recorded!");
      }

      onPaid(data); // Update parent component's invoice state with new data
      onClose(); // Close the modal popup
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to record payment");
    } finally {
      setSaving(false); // Always reset loading state, even on error
    }
  };

  return (
    <Modal title="Record Payment" onClose={onClose} size="sm">
      <form onSubmit={submit} className="space-y-4">
        {/* Payment summary box - shows totals and balance */}
        <div className="p-3 bg-slate-50 dark:bg-gray-800 rounded-xl space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">
              Invoice Total
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-100">
              {fmtCurrency(invoice.total, cur)}
            </span>
          </div>

          {/* Only show "Already Paid" if there are existing payments */}
          {invoice.amountPaid > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                Already Paid
              </span>
              <span className="font-bold text-emerald-500">
                {fmtCurrency(invoice.amountPaid, cur)}
              </span>
            </div>
          )}

          {/* Balance Due - color coded: green if paid, amber if owed */}
          <div className="flex justify-between border-t border-slate-200 dark:border-gray-700 pt-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Balance Due
            </span>
            <span
              className={`font-black ${remaining <= 0 ? "text-emerald-500" : "text-amber-500"}`}
            >
              {fmtCurrency(remaining, cur)}
            </span>
          </div>
        </div>

        {/* Payment amount input field */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">
            Payment Amount ({cur})
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              className="input flex-1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />

            {/* "Full" button - auto-fills the remaining balance */}
            <button
              type="button"
              onClick={() => setAmount(Math.max(0, remaining).toFixed(2))}
              className="px-3 py-2 text-xs font-bold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition"
            >
              Full
            </button>
          </div>

          {/* Overpayment warning - shows when paying more than balance */}
          {isOverpaid && (
            <div className="mt-2 p-2 bg-violet-50 dark:bg-violet-900/20 border border-violet-200 dark:border-violet-800 rounded-xl text-xs text-violet-700 dark:text-violet-400">
              ⚠️ Overpayment by <strong>{fmtCurrency(changeAmt, cur)}</strong> —
              this change/credit will be recorded.
            </div>
          )}

          {/* Exact payment indicator - helpful feedback */}
          {parsedAmt > 0 && parsedAmt === remaining && (
            <p className="mt-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              ✓ This will fully settle the invoice.
            </p>
          )}
        </div>

        {/* Optional payment note field */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">
            Note (optional)
          </label>
          <input
            className="input"
            placeholder="e.g. Cash payment, Bank transfer…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        {/* Form action buttons */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary flex-1"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn-primary flex-1 flex items-center justify-center gap-2"
          >
            {saving && <Spinner size="sm" />}
            {saving ? "Saving…" : "Record Payment"}
          </button>
        </div>
      </form>
    </Modal>
  );
};

// ============================================================
// PRINT MODAL COMPONENT
// Purpose: Popup to select paper size and print/download PDF
// ============================================================
const PrintModal = ({ invoice, user, onClose }) => {
  // State for selected paper size (defaults to A4)
  const [selected, setSelected] = useState("a4");
  const [printing, setPrinting] = useState(false); // Loading state for print action

  // ============================================================
  // DOWNLOAD FUNCTION: Saves PDF directly to user's device
  // ============================================================
  const handleDownload = async () => {
    // Lazy load the PDF generator (only loads jsPDF now, not on page load)
    const generateInvoicePDF = await getPdfGenerator();

    // Generate PDF and trigger download (4th param = 'download')
    generateInvoicePDF(invoice, user, selected, "download");

    // Show success feedback with selected size name
    toast.success(`${selected.toUpperCase()} PDF downloaded!`);
    onClose(); // Close modal after download starts
  };

  // ============================================================
  // PRINT FUNCTION: Opens PDF in new tab + auto-triggers print dialog
  // ============================================================
  const handlePrint = async () => {
    setPrinting(true); // Show loading state, disable button
    try {
      // Lazy load PDF generator
      const generateInvoicePDF = await getPdfGenerator();

      // Generate PDF and get blob URL (4th param = 'print' returns URL)
      const blobUrl = generateInvoicePDF(invoice, user, selected, "print");

      if (blobUrl) {
        // Open PDF in new browser tab
        const win = window.open(blobUrl, "_blank");

        if (win) {
          // Once PDF loads, automatically open browser's print dialog
          win.onload = () => {
            try {
              win.focus(); // Bring new tab to front
              win.print(); // Open native print dialog
            } catch {
              /* User closed tab early - silently ignore error */
            }
          };
          toast.success("Print dialog opening…");
        } else {
          // Popup blocker detected
          toast.error("Pop-up blocked — please allow pop-ups and try again");
        }
      }
    } catch {
      toast.error("Failed to open print dialog");
    } finally {
      setPrinting(false); // Reset loading state
      onClose(); // Close modal
    }
  };

  // Check if thermal printer format is selected (for special instructions)
  const isThermal = selected.startsWith("thermal");

  return (
    <Modal title="Print / Download Invoice" onClose={onClose} size="sm">
      <div className="space-y-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Select paper size to match your printer:
        </p>

        {/* Paper size selector buttons */}
        <div className="space-y-2">
          {PRINT_SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelected(s.id)}
              className={`w-full flex items-center justify-between p-3 rounded-xl border-2 transition ${
                selected === s.id
                  ? "border-brand-500 bg-brand-50 dark:bg-brand-900/20" // Selected style
                  : "border-slate-200 dark:border-gray-700 hover:border-slate-300 dark:hover:border-gray-600" // Unselected style
              }`}
            >
              <div className="text-left">
                <div
                  className={`font-bold text-sm ${selected === s.id ? "text-brand-600 dark:text-brand-400" : "text-slate-700 dark:text-slate-300"}`}
                >
                  {s.label}
                </div>
                <div className="text-xs text-slate-400 dark:text-slate-500">
                  {s.desc}
                </div>
              </div>
              <div className="flex-shrink-0 ml-2">
                {
                  selected === s.id ? (
                    <span className="w-5 h-5 rounded-full bg-brand-500 flex items-center justify-center text-white text-xs">
                      ✓
                    </span> // Selected indicator
                  ) : (
                    <span className="w-5 h-5 rounded-full border-2 border-slate-200 dark:border-gray-600 block" />
                  ) // Unselected circle
                }
              </div>
            </button>
          ))}
        </div>

        {/* Thermal printer tips - only shown when thermal size is selected */}
        {isThermal && (
          <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-xs text-amber-700 dark:text-amber-400">
            <strong>💡 Thermal tip:</strong> In the print dialog, set paper size
            to
            {selected === "thermal80" ? " 80mm × 200mm" : " 58mm × 200mm"} and
            disable margins. Most POS thermal printers pick this up
            automatically.
          </div>
        )}

        {/* Two action buttons — Print and Download are separate */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          {/* 🖨️ PRINT — opens PDF in new tab + auto-triggers print dialog */}
          <button
            onClick={handlePrint}
            disabled={printing}
            className="flex flex-col items-center gap-1.5 py-3 px-3 bg-slate-900 dark:bg-gray-700 hover:bg-slate-700 dark:hover:bg-gray-600 disabled:opacity-50 text-white font-semibold rounded-xl transition text-sm"
          >
            {printing ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <span className="text-xl">🖨️</span>
            )}
            <span className="text-xs font-semibold">
              {printing ? "Opening…" : "Print"}
            </span>
          </button>

          {/* 📥 DOWNLOAD — saves the PDF file directly */}
          <button
            onClick={handleDownload}
            className="flex flex-col items-center gap-1.5 py-3 px-3 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl transition text-sm"
          >
            <span className="text-xl">📥</span>
            <span className="text-xs font-semibold">Download</span>
          </button>
        </div>

        {/* Help text explaining the difference between Print and Download */}
        <p className="text-xs text-center text-slate-400 dark:text-slate-500">
          <strong>Print</strong> → opens PDF + print dialog &nbsp;·&nbsp;
          <strong>Download</strong> → saves PDF to your device
        </p>
      </div>
    </Modal>
  );
};

// ============================================================
// MAIN INVOICE DETAIL COMPONENT
// Purpose: Display full invoice, handle all actions (edit, delete, email, status, payment)
// ============================================================
export default function InvoiceDetail() {
  // ROUTING HOOKS
  const { id } = useParams(); // Extract invoice ID from URL: /invoices/123 → id = "123"
  const navigate = useNavigate(); // Function to programmatically change routes

  // AUTHENTICATION - Get current user's business info
  const { user } = useAuth();

  // ============================================================
  // STATE MANAGEMENT - Track component data and UI states
  // ============================================================
  const [invoice, setInvoice] = useState(null); // Invoice data from API
  const [loading, setLoading] = useState(true); // Loading state while fetching
  const [modal, setModal] = useState(null); // Which modal is open: 'print', 'payment', or null
  const [confirmDel, setConfirmDel] = useState(false); // Show delete confirmation dialog?
  const [deleting, setDeleting] = useState(false); // Is delete operation in progress?
  const [emailing, setEmailing] = useState(false); // Is email being sent?
  const [statusUpdating, setStatusUpdating] = useState(false); // Is status update in progress?

  // ============================================================
  // EFFECTS - Run code when component mounts or dependencies change
  // ============================================================
  useEffect(() => {
    // Fetch invoice data from backend API
    api
      .get(`/invoices/${id}`)
      .then((r) => setInvoice(r.data)) // Save response to state
      .catch(() => toast.error("Invoice not found")) // Show error if fetch fails
      .finally(() => setLoading(false)); // Always stop loading spinner
  }, [id]); // Re-run this effect if the ID changes (e.g., user navigates to different invoice)

  // ============================================================
  // EVENT HANDLERS - User interaction functions
  // ============================================================

  // DELETE INVOICE: Remove invoice from database and redirect
  const handleDelete = async () => {
    setDeleting(true); // Disable delete button, show spinner
    try {
      await api.delete(`/invoices/${id}`); // API call to delete
      toast.success("Invoice deleted"); // Success feedback
      navigate("/invoices"); // Redirect to invoices list
    } catch {
      toast.error("Failed to delete");
      setDeleting(false); // Reset on error
      setConfirmDel(false); // Close confirmation dialog
    }
  };

  // UPDATE STATUS: Change invoice status (draft, paid, unpaid, etc.)
  const handleStatusChange = async (status) => {
    setStatusUpdating(true); // Disable all status buttons during update
    try {
      // PATCH request to update only the status field
      const { data } = await api.patch(`/invoices/${id}/status`, { status });

      // Update local state with new status (preserve all other invoice data)
      setInvoice((prev) => ({ ...prev, status: data.status }));
      toast.success("Status updated");
    } catch {
      toast.error("Failed to update status");
    } finally {
      setStatusUpdating(false); // Re-enable buttons (always runs, even on error)
    }
  };

  // SEND EMAIL: Email the invoice to the client
  const handleEmail = async () => {
    setEmailing(true); // Disable email button, show spinner
    try {
      await api.post(`/invoices/${id}/send-email`); // Backend handles email generation/sending
      toast.success("Invoice emailed!");
    } catch (err) {
      // Show specific error from backend, or generic fallback message
      toast.error(err.response?.data?.message || "Email failed");
    } finally {
      setEmailing(false); // Re-enable button
    }
  };

  // ============================================================
  // EARLY RETURNS - Handle loading and error states BEFORE rendering main UI
  // ============================================================

  // Show loading spinner while fetching data
  if (loading) return <LoadingPage />;

  // Show "not found" message if invoice doesn't exist (deleted or invalid ID)
  if (!invoice)
    return (
      <div className="text-center py-20">
        <p className="text-slate-400">Invoice not found.</p>
        <Link to="/invoices" className="btn-primary mt-4 inline-block">
          Back
        </Link>
      </div>
    );

  // ============================================================
  // DERIVED VALUES - Calculate data based on invoice state
  // ============================================================
  const client = invoice.clientId || {}; // Safely access client data (default to empty object if missing)
  const cur = invoice.currency || DEFAULT_CURRENCY; // Currency code with fallback
  const amountDue = invoice.total - (invoice.amountPaid || 0); // Remaining balance

  // ============================================================
  // MAIN RENDER - Invoice UI
  // ============================================================
  return (
    <div className="max-w-3xl pb-8 space-y-5">
      {/* Back button removed from here — now lives inside the Actions bar below */}

      {/* ===== INVOICE CARD (Main Content) ===== */}
      {/* id="invoice-print" is used by PDF generator to know what to capture */}
      <div className="card overflow-hidden" id="invoice-print">
        {/* ===== HEADER SECTION ===== */}
        {/* Gradient background from dark brand to lighter brand (left to right) */}
        <div className="bg-gradient-to-r from-brand-900 to-brand-700 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row justify-between gap-4">
            {/* LEFT SIDE - Business information */}
            <div>
              <div className="text-2xl font-black text-white">
                {user?.businessName || user?.username || "Your Business"}
              </div>
              {/* Optional fields - only show if they exist */}
              {user?.businessEmail && (
                <div className="text-brand-200 text-sm mt-1">
                  {user.businessEmail}
                </div>
              )}
              {user?.businessPhone && (
                <div className="text-brand-200 text-sm">
                  {user.businessPhone}
                </div>
              )}
              {user?.businessAddress && (
                <div className="text-brand-200 text-sm">
                  {user.businessAddress}
                </div>
              )}
            </div>

            {/* RIGHT SIDE - Invoice title and metadata */}
            <div className="sm:text-right">
              <div className="text-3xl font-black text-white opacity-80">
                INVOICE
              </div>
              <div className="text-brand-200 text-sm mt-1">
                #{invoice.invoiceNumber}
              </div>
              <div className="mt-2 flex sm:justify-end gap-2 flex-wrap">
                <StatusBadge status={invoice.status} />{" "}
                {/* Colored status pill */}
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white/20 text-white border border-white/30">
                  {cur} {/* Currency display */}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ===== BILL TO & DATES SECTION ===== */}
        <div className="p-6 sm:p-8 grid grid-cols-2 sm:grid-cols-3 gap-4 border-b border-slate-100 dark:border-gray-800">
          {/* CLIENT INFORMATION (spans 2 columns on mobile, 1 on desktop) */}
          <div className="col-span-2 sm:col-span-1">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-2">
              Bill To
            </div>
            <div className="font-bold text-slate-900 dark:text-white">
              {client.name || "—"}
            </div>
            {client.company && (
              <div className="text-sm text-slate-600 dark:text-slate-400">
                {client.company}
              </div>
            )}
            {client.email && (
              <div className="text-sm text-slate-500 dark:text-slate-500">
                {client.email}
              </div>
            )}
            {client.phone && (
              <div className="text-sm text-slate-500 dark:text-slate-500">
                {client.phone}
              </div>
            )}
            {client.address && (
              <div className="text-sm text-slate-500 dark:text-slate-500">
                {client.address}
              </div>
            )}
          </div>

          {/* ISSUE DATE */}
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-2">
              Issue Date
            </div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {fmtDate(invoice.issueDate)}
            </div>
          </div>

          {/* DUE DATE */}
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-2">
              Due Date
            </div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {fmtDate(invoice.dueDate)}
            </div>
          </div>
        </div>

        {/* ===== LINE ITEMS TABLE ===== */}
        <div className="p-6 sm:p-8">
          <div className="overflow-x-auto">
            {" "}
            {/* Allows horizontal scroll on mobile */}
            <table className="w-full text-sm mb-6">
              <thead>
                <tr className="border-b-2 border-slate-100 dark:border-gray-700">
                  {/* Dynamically generate table headers from array */}
                  {["Description", "Unit", "Qty", "Rate", "Amount"].map((h) => (
                    <th
                      key={h}
                      className={`pb-3 text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 ${
                        h === "Description" ? "text-left" : "text-right" // Description left-aligned, others right-aligned
                      }`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-gray-800">
                {/* Loop through each invoice item and create a row */}
                {invoice.items.map((item, i) => (
                  <tr key={i}>
                    {" "}
                    {/* Using index as key is acceptable if items don't reorder */}
                    <td className="py-3 text-slate-700 dark:text-slate-300">
                      {item.description}
                    </td>
                    <td className="py-3 text-right">
                      <span className="px-1.5 py-0.5 bg-slate-100 dark:bg-gray-800 text-slate-500 dark:text-slate-400 text-xs rounded-md">
                        {item.unit || "pcs"}{" "}
                        {/* Default to 'pcs' if no unit specified */}
                      </span>
                    </td>
                    <td className="py-3 text-right text-slate-600 dark:text-slate-400">
                      {item.quantity}
                    </td>
                    <td className="py-3 text-right text-slate-600 dark:text-slate-400">
                      {fmtCurrency(item.rate, cur)}
                    </td>
                    <td className="py-3 text-right font-semibold text-slate-800 dark:text-slate-100">
                      {fmtCurrency(item.amount, cur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ===== TOTALS SECTION ===== */}
          <div className="flex justify-end">
            <div className="w-72 space-y-2 overflow-auto">
              {/* Subtotal */}
              <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400">
                <span>Subtotal</span>
                <span>{fmtCurrency(invoice.subtotal, cur)}</span>
              </div>

              {/* Tax - only show if tax rate > 0 */}
              {invoice.taxRate > 0 && (
                <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400">
                  <span>Tax ({invoice.taxRate}%)</span>
                  <span>{fmtCurrency(invoice.taxAmount, cur)}</span>
                </div>
              )}

              {/* Discount - only show if discount > 0 */}
              {invoice.discount > 0 && (
                <div className="flex justify-between text-sm text-emerald-600 dark:text-emerald-400">
                  <span>Discount</span>
                  <span>− {fmtCurrency(invoice.discount, cur)}</span>
                </div>
              )}

              {/* Total (with border above for visual separation) */}
              <div className="flex justify-between text-lg font-black text-slate-900 dark:text-white border-t-2 border-slate-200 dark:border-gray-700 pt-2">
                <span>Total</span>
                <span>{fmtCurrency(invoice.total, cur)}</span>
              </div>

              {/* Payment information - only show if payments have been made */}
              {invoice.amountPaid > 0 && (
                <>
                  {/* Amount paid (subtracted from total) */}
                  <div className="flex justify-between text-sm text-emerald-600 dark:text-emerald-400">
                    <span>Amount Paid</span>
                    <span>− {fmtCurrency(invoice.amountPaid, cur)}</span>
                  </div>

                  {/* Balance due with dynamic styling based on amount */}
                  <div
                    className={`flex justify-between text-base font-black border-t border-slate-200 dark:border-gray-700 pt-1 ${
                      amountDue < 0
                        ? "text-violet-600 dark:text-violet-400" // Overpaid/credit (purple)
                        : amountDue === 0
                          ? "text-emerald-600 dark:text-emerald-400" // Fully paid (green)
                          : "text-amber-600 dark:text-amber-400" // Still owes (orange)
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
                        ? `− ${fmtCurrency(Math.abs(amountDue), cur)}` // Show as negative for credits
                        : fmtCurrency(amountDue, cur)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* ===== NOTES SECTION - Only show if notes exist ===== */}
          {invoice.notes && (
            <div className="mt-6 bg-slate-50 dark:bg-gray-800 rounded-2xl p-4">
              <div className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">
                Notes
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {invoice.notes}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ===== STATUS QUICK-CHANGE BUTTONS ===== */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex-shrink-0">
          Status:
        </span>
        <div className="flex gap-2 flex-wrap flex-1">
          {/* Map through all possible status options and create buttons */}
          {["draft", "unpaid", "partial", "paid", "overdue"].map((s) => (
            <button
              key={s}
              onClick={() => handleStatusChange(s)} // Call status update handler
              disabled={statusUpdating || invoice.status === s} // Disable if updating OR already this status
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition capitalize disabled:opacity-50 ${
                invoice.status === s
                  ? "bg-brand-500 text-white border-brand-500" // Active status style
                  : "border-slate-200 dark:border-gray-700 text-slate-500 dark:text-slate-400 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-600 dark:hover:text-brand-400" // Inactive style
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        {/* Show loading spinner while status is updating */}
        {statusUpdating && <Spinner size="sm" />}
      </div>

      {/* ===== ACTION BUTTONS SECTION ===== */}
      <div className="card p-4">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex-shrink-0">
            Actions:
          </span>
          <div className="flex gap-2 flex-wrap">

            {/* ← Back to Invoices — returns to invoices list */}
            <button
              onClick={() => navigate("/invoices")}
              className="flex items-center gap-1.5 px-3 py-2 btn-secondary text-xs font-semibold rounded-xl transition group"
            >
              <span className="group-hover:-translate-x-0.5 transition-transform">←</span>
              Back to Invoices
            </button>

            {/* + New Invoice — goes straight to invoice creation form */}
            <Link
              to="/invoices/new"
              className="flex items-center gap-1.5 px-3 py-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-xl transition"
            >
              + New Invoice
            </Link>

            {/* Record Payment - Only show if invoice is NOT fully paid */}
            {invoice.status !== "paid" && (
              <button
                onClick={() => setModal("payment")}
                className="flex items-center gap-1.5 px-3 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl transition"
              >
                💵 Record Payment
              </button>
            )}

            {/* Print/PDF - Opens print modal */}
            <button
              onClick={() => setModal("print")}
              className="btn-secondary flex items-center gap-1.5 text-xs"
            >
              🖨️ Print / PDF
            </button>

            {/* Email - Send invoice to client */}
            <button
              onClick={handleEmail}
              disabled={emailing}
              className="btn-secondary flex items-center gap-1.5 text-xs"
            >
              {emailing ? <Spinner size="sm" /> : "📧"}
              {emailing ? "Sending…" : "Email"}
            </button>

            {/* Edit - Navigate to edit page */}
            <Link
              to={`/invoices/${id}/edit`}
              className="btn-secondary flex items-center gap-1.5 text-xs"
            >
              ✏️ Edit
            </Link>

            {/* Delete - Show confirmation dialog */}
            <button
              onClick={() => setConfirmDel(true)}
              className="btn-danger text-xs"
            >
              🗑 Delete
            </button>
          </div>
        </div>
      </div>

      {/* ===== MODAL POPUPS - Conditionally rendered based on state ===== */}

      {/* Print Modal - Shows paper size selection and print/download options */}
      {modal === "print" && (
        <PrintModal
          invoice={invoice}
          user={user}
          onClose={() => setModal(null)}
        />
      )}

      {/* Payment Modal - Shows form to record a payment */}
      {modal === "payment" && (
        <PaymentModal
          invoice={invoice}
          onClose={() => setModal(null)}
          onPaid={setInvoice}
        />
      )}

      {/* Delete Confirmation Dialog - Asks user to confirm before deleting */}
      {confirmDel && (
        <ConfirmDialog
          message="Delete this invoice?"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDel(false)}
          loading={deleting}
        />
      )}
    </div>
  );
}
