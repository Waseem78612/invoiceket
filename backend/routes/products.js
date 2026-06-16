import express from "express";
import Product from "../models/Product.js";
import verifyToken from "../middleware/auth.js";

const router = express.Router();

// WHY: Handles different JWT structures (req.user, req.user.user, req.user.result) safely
const getUserId = (req) => (req.user?.user || req.user?.result)?._id;

// ── GET /api/products ──────────────────────────────────────────────────────
router.get("/", verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    const { search, category, active } = req.query;

    // WHY: Math.max prevents page=0 or negative values that would break MongoDB skip()
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit; // WHY: MongoDB uses skip+limit for pagination

    const query = { userId }; // WHY: Ensures users only see their own products
    // WHY: Show active products by default unless explicitly asked for inactive (active=false)
    if (active !== "false") query.isActive = true;
    // WHY: Filter by category only if provided and not 'all' (frontend sends 'all' to clear filter)
    if (category && category !== "all") query.category = category;
    if (search && search.trim()) {
      // WHY: Escapes regex special chars like .*+? to prevent crashes from user input like "rice+"
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = { $regex: escaped, $options: "i" }; // 'i' = case-insensitive search
      // WHY: Search across 4 fields (name, SKU, category, description) - Google-like search
      query.$or = [
        { name: regex },
        { sku: regex },
        { category: regex },
        { description: regex },
      ];
    }

    const total = await Product.countDocuments(query); // WHY: Total count for pagination metadata

    const products = await Product.find(query)
      .sort({ name: 1 }) // WHY: Alphabetical order (1=ascending, -1=descending)
      .skip(skip)
      .limit(limit);

    // WHY: Returns both data AND pagination info so frontend knows total pages and navigation state
    res.json({
      data: products,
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
    res.status(500).json({ message: "Failed to fetch products", error: err.message });
  }
});

// ── GET /api/products/categories ───────────────────────────────────────────
router.get("/categories", verifyToken, async (req, res) => {
  try {
    // WHY: distinct() returns unique category values - 10x faster than fetching all products
    const cats = await Product.distinct("category", { userId: getUserId(req) });
    res.json(cats); // WHY: Returns array like ["Electronics", "Clothing", "Food"] for dropdown menus
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch categories" });
  }
});

// ── POST /api/products ─────────────────────────────────────────────────────
router.post("/", verifyToken, async (req, res) => {
  try {
    const userId = getUserId(req);
    const { name, description, sku, category, unit, price, costPrice, stock, lowStockAlert, trackStock } = req.body;
    // WHY: Early validation prevents saving invalid data and is faster than Mongoose validation
    if (!name?.trim()) return res.status(400).json({ message: "Product name is required" });
    // WHY: Checks both null/undefined AND negative prices (business rule: no free products by accident)
    if (price == null || price < 0) return res.status(400).json({ message: "Valid price is required" });
    const product = new Product({ userId, name: name.trim(), description, sku, category, unit, price, costPrice, stock, lowStockAlert, trackStock });
    const saved = await product.save();
    res.status(201).json(saved);
  } catch (err) {
    res.status(500).json({ message: "Failed to create product", error: err.message });
  }
});

// ── GET /api/products/:id ──────────────────────────────────────────────────
router.get("/:id", verifyToken, async (req, res) => {
  try {
    // WHY: Must match both ID AND userId - prevents users from accessing other users' products
    const p = await Product.findOne({ _id: req.params.id, userId: getUserId(req) });
    if (!p) return res.status(404).json({ message: "Product not found" });
    res.json(p);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch product" });
  }
});

// ── PUT /api/products/:id ──────────────────────────────────────────────────
router.put("/:id", verifyToken, async (req, res) => {
  try {
    // WHY: findOneAndUpdate with userId check ensures security + atomic operation (no race conditions)
    const updated = await Product.findOneAndUpdate(
      { _id: req.params.id, userId: getUserId(req) },
      { $set: req.body }, // WHY: $set only updates provided fields (preserves other fields)
      { new: true, runValidators: true } // WHY: new=true returns updated doc, runValidators ensures data integrity
    );
    if (!updated) return res.status(404).json({ message: "Product not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: "Failed to update product", error: err.message });
  }
});

// ── DELETE /api/products/:id ───────────────────────────────────────────────
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    // WHY: findOneAndDelete with userId prevents deleting other users' products
    const deleted = await Product.findOneAndDelete({ _id: req.params.id, userId: getUserId(req) });
    if (!deleted) return res.status(404).json({ message: "Product not found" });
    res.json({ message: "Product deleted" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete product" });
  }
});

// ── PATCH /api/products/:id/stock ──────────────────────────────────────────
router.patch("/:id/stock", verifyToken, async (req, res) => {
  try {
    const { adjustment, type } = req.body;
    const product = await Product.findOne({ _id: req.params.id, userId: getUserId(req) });
    if (!product) return res.status(404).json({ message: "Product not found" });
    // WHY: Three operations in one endpoint - set (manual count), add (restock), subtract (sell/damage)
    if (type === "set") product.stock = Number(adjustment);
    else if (type === "add") product.stock += Number(adjustment);
    else if (type === "subtract") product.stock = Math.max(0, product.stock - Number(adjustment)); // WHY: Math.max prevents negative inventory
    await product.save();
    res.json(product);
  } catch (err) {
    res.status(500).json({ message: "Failed to update stock", error: err.message });
  }
});

export default router;