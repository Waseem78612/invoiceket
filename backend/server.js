import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import compression from 'compression';
import connectDB from './db/database.js';
import authRoutes from './routes/auth.js';
import clientRoutes from './routes/clients.js';
import invoiceRoutes from './routes/invoices.js';
import productRoutes from './routes/products.js';

dotenv.config();
connectDB();

const app = express();

// ✅ FIX 1: Gzip compression — reduces response size by 60-80%
// API responses of 50KB become ~12KB — faster to download, faster to parse
app.use(compression({
  level: 6,           // Level 6 = good balance of speed vs compression ratio
  threshold: 1024,    // Only compress responses > 1KB (no point compressing small responses)
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  },
}));

// ✅ FIX 2: CORS
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',')
  : ['http://localhost:5173', 'http://localhost:4173'];

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    if (allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.options('*', cors());

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ✅ FIX 3: HTTP Cache-Control headers per route type
// Browsers and CDNs cache responses → zero server hit on repeat reads
app.use((req, res, next) => {
  const method = req.method;

  if (method !== 'GET') {
    // Never cache mutations
    res.setHeader('Cache-Control', 'no-store');
    return next();
  }

  const path = req.path;

  // Auth endpoints — never cache (security)
  if (path.startsWith('/api/auth')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return next();
  }

  // Stats/dashboard — cache 30 seconds (data changes infrequently)
  if (path.includes('/stats') || path.includes('/next-number')) {
    res.setHeader('Cache-Control', 'private, max-age=30, stale-while-revalidate=60');
    return next();
  }

  // List endpoints (invoices, clients, products) — cache 20 seconds
  // Matches our frontend 30s stale threshold — browser+server aligned
  res.setHeader('Cache-Control', 'private, max-age=20, stale-while-revalidate=40');
  next();
});

// ✅ FIX 4: Security headers (also helps with performance scoring)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ✅ FIX 5: Request logger only in dev
if (process.env.NODE_ENV !== 'production') {
  app.use((req, _res, next) => {
    console.log(`${req.method} ${req.url}`);
    next();
  });
}

// Routes
app.get('/', (_req, res) => res.json({ message: 'InvoiceKit API ✅', version: '2.0.0' }));
app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/products', productRoutes);

// ✅ FIX 6: Proper 404 handler
app.use((_req, res) => res.status(404).json({ message: 'Route not found' }));

// ✅ FIX 7: Global error handler
app.use((err, _req, res, _next) => {
  console.error('Server error:', err.message);
  res.status(err.status || 500).json({
    message: err.message || 'Internal server error',
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server → http://localhost:${PORT}`);
  console.log(`📦 Compression: enabled`);
  console.log(`🔒 CORS: ${allowedOrigins.join(', ')}`);
});

export default app;
