import mongoose from "mongoose"; // Import Mongoose for MongoDB object modeling and schema definitions

// Define line item sub-schema (individual products/services on an invoice)
const lineItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null }, // Reference to product catalog (optional, allows custom items not in catalog)
  description: { type: String, required: true }, // Description of product/service (e.g., "Website Design", "Hosting Package")
  unit: { type: String, default: "pcs" }, // Unit of measurement (pcs = pieces, hrs = hours, m = meters, etc.)
  quantity: { type: Number, required: true, min: 0 }, // Number of units purchased (must be 0 or positive)
  rate: { type: Number, required: true, min: 0 }, // Price per unit in currency (e.g., $50 per hour)
  amount: { type: Number, required: true } // Calculated total = quantity × rate (stored to preserve historical pricing)
});

// Define main invoice schema (billing document sent to clients)
const invoiceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, // Reference to authenticated user who owns this invoice (multi-tenant isolation)
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: "Client", default: null }, // Reference to client being billed (null = general invoice without specific client)
    invoiceNumber: { type: String, required: true }, // Unique human-readable invoice number (e.g., "INV-2024-001") for client reference

    issueDate: { type: Date, required: true }, // Date invoice was created/issued (starts billing period)
    dueDate: { type: Date, required: true }, // Payment deadline - after this date invoice may be considered overdue

    status: {
      type: String,
      enum: ["draft", "unpaid", "paid", "overdue", "partial"], // Allowed status values (restricted to these options)
      default: "unpaid" // New invoices start as unpaid (draft = not yet sent to client)
    },

    items: [lineItemSchema], // Array of line items (products/services) - embedded documents for detailed breakdown
    subtotal: { type: Number, required: true }, // Sum of all line item amounts before taxes/discounts

    taxRate: { type: Number, default: 0 }, // Tax percentage (e.g., 10 = 10% tax)
    taxAmount: { type: Number, default: 0 }, // Calculated tax = subtotal × (taxRate / 100)

    discount: { type: Number, default: 0 }, // Flat discount amount in currency (not percentage) - subtracted from subtotal

    total: { type: Number, required: true }, // Final amount after subtotal + tax - discount (what client must pay)
    amountPaid: { type: Number, default: 0 }, // Running total of payments received against this invoice

    notes: { type: String, default: "" }, // Additional notes or terms (e.g., "Payment due within 15 days", "Late fee applies")
    currency: { type: String, default: "USD" } // Currency code for all monetary values (USD, EUR, GBP, etc.)
  },
  { timestamps: true } // Automatically adds createdAt and updatedAt timestamps (when invoice was created/modified)
);

// Virtual property: calculates remaining balance that client owes (not stored in database)
invoiceSchema.virtual("amountDue").get(function () {
  return Math.max(0, this.total - this.amountPaid); // Balance = Total invoice amount - Amount paid (never negative)
});

// Configure schema to include virtual properties when converting to JSON (e.g., API responses)
invoiceSchema.set("toJSON", { virtuals: true });

const Invoice = mongoose.model("Invoice", invoiceSchema); // Create and export Invoice model based on schema
export default Invoice; // Make Invoice model available for database operations (CRUD on invoices collection)