import express from "express";
import Invoice from "../models/Invoice.js";
import Client from "../models/Client.js";
import Product from "../models/Product.js";
import verifyToken from "../middleware/auth.js";
import nodemailer from "nodemailer";

const router = express.Router();

// WHY: Handles different JWT structures (req.user, req.user.user, req.user.result) safely
const getUserId = (req) => (req.user?.user || req.user?.result)?._id;

// WHY: Centralizes business logic so it's reusable, testable, and consistent across create/update
const calcTotals = (items, taxRate, discount = 0) => {
  const subtotal = items.reduce((s, i) => s + Number(i.quantity) * Number(i.rate), 0);
  const taxAmount = subtotal * (Number(taxRate) || 0) / 100;
  const total = Math.max(0, subtotal + taxAmount - Number(discount || 0)); // WHY: Prevents negative totals from excessive discounts
  return { subtotal, taxAmount, total };
};

// ── GET /api/invoices ──────────────────────────────────────────────────────
router.get("/", verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    const { status, search } = req.query;
    // WHY: Math.max prevents page=0 or negative values that would break skip()
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit; // WHY: MongoDB uses skip+limit for pagination

    const query = { userId }; // WHY: Ensures users can only see their own invoices
    if (status && status !== "all") query.status = status; // WHY: Filters by status unless 'all'

    if (search && search.trim()) {
      // WHY: Escapes regex chars like .*+? to prevent crashes from user input like "john+"
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = { $regex: escaped, $options: "i" };

      // WHY: First find clients matching search term (name, email, phone, company)
      const matchingClients = await Client.find({
        userId,
        $or: [
          { name: regex },
          { email: regex },
          { phone: regex },
          { company: regex },
        ],
      }).select("_id").lean(); // WHY: .lean() returns plain JS objects (faster, no Mongoose methods)

      const clientIds = matchingClients.map((c) => c._id);

      // WHY: Search invoices by number OR by any matching client IDs (cross-collection search)
      query.$or = [
        { invoiceNumber: regex },
        ...(clientIds.length ? [{ clientId: { $in: clientIds } }] : []),
      ];
    }

    const total = await Invoice.countDocuments(query); // WHY: Total count for pagination metadata
    const invoices = await Invoice.find(query)
      .populate("clientId", "name email phone company") // WHY: Replaces clientId with actual client data
      .sort({ invoiceNumber: -1 }) // WHY: Newest first, stable sort prevents duplicates across pages
      .skip(skip)
      .limit(limit);

    // WHY: Returns both data AND pagination info so frontend knows total pages, next/prev
    res.json({
      data: invoices,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch invoices", error: err.message });
  }
});

// ── GET /api/invoices/stats ────────────────────────────────────────────────
router.get("/stats", verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    const invoices = await Invoice.find({ userId }); // WHY: Load all invoices once, filter in memory (faster than multiple DB queries)
    res.json({
      total: invoices.length,
      paid: invoices.filter(i => i.status === "paid").length,
      unpaid: invoices.filter(i => i.status === "unpaid").length,
      overdue: invoices.filter(i => i.status === "overdue").length,
      partial: invoices.filter(i => i.status === "partial").length,
      draft: invoices.filter(i => i.status === "draft").length,
      totalRevenue: invoices.filter(i => i.status === "paid").reduce((s, i) => s + i.total, 0), // WHY: Sum of all paid invoices
      totalReceived: invoices.reduce((s, i) => s + (i.amountPaid || 0), 0), // WHY: Total money actually received (including partial payments)
      outstanding: invoices.filter(i => ["unpaid", "overdue", "partial"].includes(i.status))
        .reduce((s, i) => s + (i.total - (i.amountPaid || 0)), 0), // WHY: Money still owed (total - paid)
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to get stats", error: err.message });
  }
});

// ── GET /api/invoices/next-number ─────────────────────────────────────────
router.get("/next-number", verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    // WHY: Get the most recent invoice to determine next number
    const latest = await Invoice.findOne({ userId }).sort({ createdAt: -1 }).select("invoiceNumber").lean();
    let nextNum = 1;
    if (latest?.invoiceNumber) {
      // WHY: Extract numeric part from formats like "INV-042" or "INV-123"
      const match = latest.invoiceNumber.match(/(\d+)$/);
      if (match) nextNum = parseInt(match[1], 10) + 1;
    }
    let finalNumber = `INV-${String(nextNum).padStart(3, "0")}`; // WHY: Pad with zeros: 1→"001", 42→"042"
    let attempt = nextNum;
    // WHY: Collision loop prevents duplicate numbers (handles race conditions)
    while (await Invoice.exists({ userId, invoiceNumber: finalNumber })) {
      attempt++;
      finalNumber = `INV-${String(attempt).padStart(3, "0")}`;
    }
    res.json({ invoiceNumber: finalNumber });
  } catch (err) {
    res.status(500).json({ message: "Failed to generate invoice number", error: err.message });
  }
});

// ── POST /api/invoices ─────────────────────────────────────────────────────
router.post("/", verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    const { clientId, invoiceNumber, issueDate, dueDate, items, taxRate, discount, notes, currency, status, amountPaid } = req.body;
    if (!items?.length) return res.status(400).json({ message: "At least one line item is required" });

    // WHY: Auto-generate invoice number if not provided (same logic as /next-number)
    let finalInvoiceNumber = invoiceNumber?.trim();
    if (!finalInvoiceNumber) {
      const latest = await Invoice.findOne({ userId }).sort({ createdAt: -1 }).select("invoiceNumber").lean();
      let nextNum = 1;
      if (latest?.invoiceNumber) {
        const match = latest.invoiceNumber.match(/(\d+)$/);
        if (match) nextNum = parseInt(match[1], 10) + 1;
      }
      finalInvoiceNumber = `INV-${String(nextNum).padStart(3, "0")}`;
      while (await Invoice.exists({ userId, invoiceNumber: finalInvoiceNumber })) {
        nextNum++;
        finalInvoiceNumber = `INV-${String(nextNum).padStart(3, "0")}`;
      }
    }

    // WHY: Process and validate each item, calculate amounts
    const processedItems = items.map(i => ({
      productId: i.productId || null,
      description: i.description,
      unit: i.unit || "pcs",
      quantity: Number(i.quantity),
      rate: Number(i.rate),
      amount: Number(i.quantity) * Number(i.rate),
    }));

    const { subtotal, taxAmount, total } = calcTotals(processedItems, taxRate, discount);
    const paid = Number(amountPaid) || 0;
    // WHY: Auto-determine status based on payment amount
    let finalStatus = status || "unpaid";
    if (paid >= total && total > 0) finalStatus = "paid";
    else if (paid > 0) finalStatus = "partial";

    const invoiceData = {
      userId, invoiceNumber: finalInvoiceNumber, issueDate, dueDate,
      items: processedItems, subtotal,
      taxRate: Number(taxRate) || 0, taxAmount,
      discount: Number(discount) || 0, total,
      amountPaid: paid, notes: notes || "", currency: currency || "PKR", status: finalStatus,
    };
    if (clientId) invoiceData.clientId = clientId;

    const invoice = new Invoice(invoiceData);
    const saved = await invoice.save();

    // WHY: Deduct stock for products marked as trackStock: true
    for (const item of processedItems) {
      if (item.productId) {
        await Product.findOneAndUpdate(
          { _id: item.productId, userId, trackStock: true },
          { $inc: { stock: -item.quantity } }
        );
      }
    }

    if (clientId) {
      // WHY: Update client's total billed, paid, and payment history (double-entry accounting)
      await Client.findByIdAndUpdate(clientId, {
        $inc: { totalBilled: total, totalPaid: paid },
        $push: { payments: { invoiceId: saved._id, invoiceNumber: saved.invoiceNumber, totalAmount: total, paidAmount: paid, paidAt: new Date(), note: paid > 0 ? `Payment on invoice ${invoiceNumber}` : "" } },
      });
    }

    // WHY: Populate client data before returning (frontend needs client details)
    const populated = await Invoice.findById(saved._id).populate("clientId", "name email company address phone");
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: "Failed to create invoice", error: err.message });
  }
});

// ── GET /api/invoices/:id ──────────────────────────────────────────────────
router.get("/:id", verifyToken, async (req, res) => {
  try {
    // WHY: Must match both ID AND userId (security - prevents accessing other users' invoices)
    const inv = await Invoice.findOne({ _id: req.params.id, userId: getUserId(req) })
      .populate("clientId")
      .populate("items.productId", "name unit stock"); // WHY: Populates product details for each line item
    if (!inv) return res.status(404).json({ message: "Invoice not found" });
    res.json(inv);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch invoice", error: err.message });
  }
});

// ── PUT /api/invoices/:id ──────────────────────────────────────────────────
router.put("/:id", verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    const old = await Invoice.findOne({ _id: req.params.id, userId });
    if (!old) return res.status(404).json({ message: "Invoice not found" });
    const { items, taxRate, discount, amountPaid, ...rest } = req.body;
    let updateData = { ...rest };
    if (items?.length) {
      const processedItems = items.map(i => ({ productId: i.productId || null, description: i.description, unit: i.unit || "pcs", quantity: Number(i.quantity), rate: Number(i.rate), amount: Number(i.quantity) * Number(i.rate) }));
      const { subtotal, taxAmount, total } = calcTotals(processedItems, taxRate, discount);
      const paid = Number(amountPaid) ?? old.amountPaid;
      let status = rest.status || "unpaid";
      if (paid >= total) status = "paid";
      else if (paid > 0) status = "partial";
      updateData = { ...updateData, items: processedItems, subtotal, taxRate: Number(taxRate) || 0, taxAmount, discount: Number(discount) || 0, total, amountPaid: paid, status };
      const diff_billed = total - old.total;
      const diff_paid = paid - old.amountPaid;
      // WHY: Only update client totals if there's a change (delta update, not full recompute)
      if (diff_billed !== 0 || diff_paid !== 0) {
        await Client.findByIdAndUpdate(old.clientId, { $inc: { totalBilled: diff_billed, totalPaid: diff_paid } });
      }
    }
    const updated = await Invoice.findByIdAndUpdate(req.params.id, { $set: updateData }, { new: true }).populate("clientId", "name email company address phone");
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: "Failed to update invoice", error: err.message });
  }
});

// ── DELETE /api/invoices/:id ───────────────────────────────────────────────
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    const inv = await Invoice.findOneAndDelete({ _id: req.params.id, userId });
    if (!inv) return res.status(404).json({ message: "Invoice not found" });
    // WHY: Reverse client totals (subtract what was added)
    await Client.findByIdAndUpdate(inv.clientId, { $inc: { totalBilled: -inv.total, totalPaid: -(inv.amountPaid || 0) } });
    // WHY: Restore stock quantities when invoice is deleted
    for (const item of inv.items) {
      if (item.productId) {
        await Product.findOneAndUpdate({ _id: item.productId, userId, trackStock: true }, { $inc: { stock: item.quantity } });
      }
    }
    res.json({ message: "Invoice deleted" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete invoice", error: err.message });
  }
});

// ── PATCH /api/invoices/:id/status ─────────────────────────────────────────
router.patch("/:id/status", verifyToken, async (req, res) => {
  try {
    const { status } = req.body;
    const valid = ["draft", "unpaid", "paid", "overdue", "partial"];
    // WHY: Validate status against allowed values (security + data integrity)
    if (!valid.includes(status)) return res.status(400).json({ message: "Invalid status" });
    const updated = await Invoice.findOneAndUpdate(
      { _id: req.params.id, userId: getUserId(req) },
      { $set: { status } },
      { new: true }
    ).populate("clientId", "name email");
    if (!updated) return res.status(404).json({ message: "Invoice not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: "Failed to update status", error: err.message });
  }
});

// ── PATCH /api/invoices/:id/payment ───────────────────────────────────────
router.patch("/:id/payment", verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    const { payment, note } = req.body;
    const inv = await Invoice.findOne({ _id: req.params.id, userId });
    if (!inv) return res.status(404).json({ message: "Invoice not found" });
    const newPaid = inv.amountPaid + Number(payment);
    const diff = newPaid - inv.amountPaid;
    // WHY: Auto-update status based on new payment amount
    let status = inv.status;
    if (newPaid >= inv.total) status = "paid";
    else if (newPaid > 0) status = "partial";
    inv.amountPaid = newPaid;
    inv.status = status;
    await inv.save();
    // WHY: Update client's total paid and add to payment history
    await Client.findByIdAndUpdate(inv.clientId, {
      $inc: { totalPaid: diff },
      $push: { payments: { invoiceId: inv._id, invoiceNumber: inv.invoiceNumber, totalAmount: inv.total, paidAmount: newPaid, paidAt: new Date(), note: note || "" } },
    });
    const populated = await Invoice.findById(inv._id).populate("clientId", "name email company");
    res.json(populated);
  } catch (err) {
    res.status(500).json({ message: "Failed to record payment", error: err.message });
  }
});

// ── POST /api/invoices/:id/send-email ─────────────────────────────────────
router.post("/:id/send-email", verifyToken, async (req, res) => {
  try {
    // WHY: Gracefully handle missing email config (503 instead of crash)
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      return res.status(503).json({ message: "Email not configured. Add EMAIL_USER and EMAIL_PASS to .env" });
    }
    const inv = await Invoice.findOne({ _id: req.params.id, userId: getUserId(req) }).populate("clientId");
    if (!inv) return res.status(404).json({ message: "Invoice not found" });
    if (!inv.clientId?.email) return res.status(400).json({ message: "Client has no email address" });
    const transporter = nodemailer.createTransport({ service: "gmail", auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS } });
    // WHY: Helper functions for consistent date and number formatting
    const fmtD = d => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const fmtN = n => Number(n || 0).toFixed(2);
    await transporter.sendMail({
      from: `"InvoiceKit" <${process.env.EMAIL_USER}>`,
      to: inv.clientId.email,
      subject: `Invoice ${inv.invoiceNumber} — Due ${fmtD(inv.dueDate)}`,
      html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;"><h2 style="color:#1a2c8f">Invoice ${inv.invoiceNumber}</h2><p>Dear ${inv.clientId.name},</p><p>Please find your invoice below. Due: <strong>${fmtD(inv.dueDate)}</strong></p><table style="width:100%;border-collapse:collapse;margin:16px 0"><tr style="background:#f5f5f5"><th style="padding:8px;text-align:left">Description</th><th style="padding:8px;text-align:center">Qty</th><th style="padding:8px;text-align:right">Amount</th><tr>${inv.items.map(i => `<tr><td style="padding:8px;border-bottom:1px solid #eee">${i.description}</td><td style="padding:8px;text-align:center;border-bottom:1px solid #eee">${i.quantity}</td><td style="padding:8px;text-align:right;border-bottom:1px solid #eee">${fmtN(i.amount)}</tr>`).join("")}</table><p style="text-align:right"><strong>Total: ${inv.currency} ${fmtN(inv.total)}</strong></p><p>Thank you!</p></div>`,
    });
    res.json({ message: "Invoice emailed to " + inv.clientId.email });
  } catch (err) {
    res.status(500).json({ message: "Failed to send email", error: err.message });
  }
});

export default router;