import mongoose from "mongoose"; // Import Mongoose for MongoDB object modeling and schema definitions

// Define payment record sub-schema (embedded document for individual payment transactions)
const paymentRecordSchema = new mongoose.Schema({
  invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice" }, // Reference to the invoice this payment applies to
  invoiceNumber: { type: String }, // Human-readable invoice number (denormalized for quick access without populating Invoice)
  totalAmount: { type: Number, default: 0 }, // Original total amount of the invoice (for reference)
  paidAmount: { type: Number, default: 0 }, // Amount paid in this specific payment transaction
  paidAt: { type: Date, default: Date.now }, // Timestamp when payment was recorded (auto-set to current date)
  note: { type: String, default: "" } // Optional notes about the payment (e.g., "Paid via credit card", "Partial payment")
});

// Define main client/customer schema
const clientSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, // Reference to authenticated user who owns this client (for multi-tenant data isolation)
    name: { type: String, required: true }, // Client's full name or business name (required field)
    email: { type: String, required: true }, // Client's email address for communication and invoicing
    phone: { type: String, default: "" }, // Optional contact phone number
    address: { type: String, default: "" }, // Optional physical or billing address
    company: { type: String, default: "" }, // Optional company name (if client is a business)
    notes: { type: String, default: "" }, // Internal notes about client (private, not visible to client)

    // Payment tracking - aggregated fields for quick calculations without iterating through payments array
    totalBilled: { type: Number, default: 0 }, // Running sum of all invoice totals for this client (updated when invoices are created)
    totalPaid: { type: Number, default: 0 }, // Running sum of all payments received from this client (updated when payments are recorded)

    payments: [paymentRecordSchema] // Embedded array of individual payment records (detailed transaction history)
  },
  { timestamps: true } // Automatically adds createdAt and updatedAt timestamps to track when client was added/modified
);

// Virtual property: calculates outstanding balance dynamically (not stored in database)
clientSchema.virtual("balance").get(function () {
  return this.totalBilled - this.totalPaid; // Balance = Total invoiced amount - Total paid amount (positive = owes money)
});

// Configure schema to include virtual properties when converting to JSON (e.g., when sending API responses)
clientSchema.set("toJSON", { virtuals: true });

const Client = mongoose.model("Client", clientSchema); // Create and export Client model based on the schema
export default Client; // Make Client model available for database operations (CRUD operations on clients collection)