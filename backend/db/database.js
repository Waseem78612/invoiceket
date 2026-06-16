import mongoose from 'mongoose';

// ✅ PERFORMANCE: Create indexes after connection
// Indexes make MongoDB queries 10x-100x faster on large datasets
// Without indexes, MongoDB scans EVERY document for each query (full collection scan)
// With indexes, MongoDB jumps directly to matching documents (like a book index)
const createIndexes = async () => {
  try {
    const db = mongoose.connection.db;

    // ── Invoice indexes ─────────────────────────────────────────────────────
    // Most queries filter by userId first, then sort/filter further
    await db.collection('invoices').createIndexes([
      // Primary query: fetch all invoices for a user, sorted by date
      { key: { userId: 1, createdAt: -1 }, name: 'userId_createdAt' },
      // Filter by status (paid/unpaid/overdue) — used on invoices list
      { key: { userId: 1, status: 1, createdAt: -1 }, name: 'userId_status_createdAt' },
      // Search by invoice number — case-insensitive search
      { key: { userId: 1, invoiceNumber: 1 }, name: 'userId_invoiceNumber', unique: false },
      // Filter by client — used when deleting client or viewing client invoices
      { key: { userId: 1, clientId: 1 }, name: 'userId_clientId' },
    ]);

    // ── Client indexes ──────────────────────────────────────────────────────
    await db.collection('clients').createIndexes([
      // Primary query: all clients for a user sorted by creation date
      { key: { userId: 1, createdAt: -1 }, name: 'userId_createdAt' },
      // Search by email — must be fast for duplicate detection
      { key: { userId: 1, email: 1 }, name: 'userId_email' },
      // Search by name — text search
      { key: { userId: 1, name: 1 }, name: 'userId_name' },
    ]);

    // ── Product indexes ─────────────────────────────────────────────────────
    await db.collection('products').createIndexes([
      // Primary query: all active products for a user
      { key: { userId: 1, isActive: 1, name: 1 }, name: 'userId_isActive_name' },
      // Filter by category
      { key: { userId: 1, category: 1 }, name: 'userId_category' },
      // Search by SKU
      { key: { userId: 1, sku: 1 }, name: 'userId_sku' },
    ]);

    console.log('📇 MongoDB indexes ready');
  } catch (err) {
    // Non-fatal — app works without indexes, just slower
    console.warn('⚠️  Index creation warning:', err.message);
  }
};

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      // ✅ PERFORMANCE: Connection pool — reuse connections instead of creating new ones
      maxPoolSize: 10,  // Up to 10 simultaneous DB operations
      minPoolSize: 2,   // Keep 2 connections warm at all times
      // ✅ PERFORMANCE: Faster timeouts — fail fast, don't hang
      serverSelectionTimeoutMS: 5000,  // Give up finding server after 5s
      socketTimeoutMS: 30000, // Close idle sockets after 30s
      // ✅ PERFORMANCE: Compression on DB wire protocol
      compressors: ['zlib'],
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📊 Database: ${conn.connection.name}`);

    // Create indexes after connection (non-blocking)
    createIndexes();

  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

mongoose.connection.on('disconnected', () => console.log('🔌 MongoDB disconnected'));
mongoose.connection.on('reconnected', () => console.log('🔄 MongoDB reconnected'));

export default connectDB;
