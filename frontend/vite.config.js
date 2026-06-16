import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react({
      // ✅ FIX: Faster JSX transform — no React import needed
      jsxRuntime: 'automatic',
    }),
  ],

  build: {
    // ✅ FIX: Target modern browsers — smaller output, faster parse
    target: 'es2020',

    // ✅ FIX: Enable CSS code splitting — only load CSS for current page
    cssCodeSplit: true,

    // ✅ FIX: Minify with esbuild (faster + smaller than terser)
    minify: 'esbuild',

    // ✅ FIX: Remove console.logs in production — saves bytes + prevents leaks
    esbuildOptions: {
      drop: ['console', 'debugger'],
    },

    rollupOptions: {
      output: {
        // ✅ FIX: Manual chunk splitting — each vendor cached separately by browser
        // When you update app code, vendor chunks (React, router) don't re-download
        manualChunks(id) {
          // PDF libs — NEVER in initial bundle (lazy loaded on demand)
          if (id.includes('jspdf') || id.includes('jspdf-autotable') || id.includes('html2canvas')) {
            return 'pdf-libs'; // ~375KB only loaded when Print button clicked
          }
          // React core — cached long-term, rarely changes
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          // Router — cached separately
          if (id.includes('react-router-dom') || id.includes('@remix-run')) {
            return 'vendor-router';
          }
          // Toast notifications — small, separate chunk
          if (id.includes('react-hot-toast')) {
            return 'vendor-toast';
          }
          // Axios — HTTP client, separate chunk
          if (id.includes('axios')) {
            return 'vendor-axios';
          }
        },

        // ✅ FIX: Content-based hashes for long-term browser caching
        // File names change only when content changes → browser caches forever
        entryFileNames: 'assets/[name].[hash].js',
        chunkFileNames: 'assets/[name].[hash].js',
        assetFileNames: 'assets/[name].[hash][extname]',
      },
    },

    // ✅ FIX: Increase warning limit for PDF chunk (it's intentionally large but lazy)
    chunkSizeWarningLimit: 600,

    // ✅ FIX: Generate source maps only in dev — no sourcemaps in production
    sourcemap: false,
  },

  // ✅ FIX: Optimize dependencies — pre-bundle during dev for fast HMR
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-router-dom',
      'axios',
      'react-hot-toast',
    ],
    // Exclude heavy libs from pre-bundling (they stay lazy)
    exclude: ['jspdf', 'jspdf-autotable'],
  },

  server: {
    port: 5173,
    // ✅ FIX: Warm up frequently used files on dev server start
    warmup: {
      clientFiles: [
        './src/main.jsx',
        './src/App.jsx',
        './src/pages/Dashboard.jsx',
        './src/pages/Invoices.jsx',
        './src/components/Layout.jsx',
      ],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3008', // Proxy API requests to backend server
        changeOrigin: true,
        secure: false,
      },
    },
  },

  // ✅ FIX: Preview server config (for vite preview)
  preview: {
    port: 4173,
    headers: {
      // Long-term cache for hashed assets
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  },
})
