import mongoose from "mongoose"; // Import Mongoose for MongoDB object modeling and schema definitions

// Define product schema for managing inventory/catalog items
const productSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, // Reference to user who owns this product (multi-tenant: each user sees only their products)

    name: { type: String, required: true, trim: true }, // Product name (e.g., "Wireless Mouse", "Premium Coffee") - whitespace automatically removed

    description: { type: String, default: "" }, // Optional detailed product description (features, specifications, usage instructions)

    sku: { type: String, default: "" }, // Stock Keeping Unit - unique internal code for inventory tracking (e.g., "WM-001", "COF-2024")

    category: { type: String, default: "General" }, // Product category for organization (e.g., "Electronics", "Food", "Services")

    unit: {
      type: String,
      enum: ["pcs", "kg", "g", "lb", "oz", "m", "cm", "mm", "L", "mL", "box", "pack", "set", "pair", "dozen", "hr", "day"], // Allowed measurement units (restricted to these options)
      default: "pcs" // Default unit is "pcs" (pieces/individual items)
    },

    price: { type: Number, required: true, min: 0 }, // Selling price per unit to customers (must be 0 or positive)

    costPrice: { type: Number, default: 0 }, // Purchase/cost price per unit (for profit calculation: profit = price - costPrice)

    stock: { type: Number, default: 0 }, // Current available inventory quantity (decreases when items are sold)

    lowStockAlert: { type: Number, default: 5 }, // Threshold quantity that triggers "low stock" warning (notify when stock ≤ this value)

    trackStock: { type: Boolean, default: true }, // Whether to track inventory for this product (false = unlimited/serice products)

    isActive: { type: Boolean, default: true } // Whether product is available for sale (false = hidden/archived product)
  },
  { timestamps: true } // Automatically adds createdAt and updatedAt (when product was added/last modified)
);

const Product = mongoose.model("Product", productSchema); // Create and export Product model based on schema
export default Product; // Make Product model available for database operations (CRUD on products collection)