import { lazy, Suspense } from "react"; // lazy = dynamic import, Suspense = show fallback while loading
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom"; // React Router for client-side navigation
import { Toaster } from "react-hot-toast"; // Global toast notification component
import { AuthProvider, useAuth } from "./context/AuthContext"; // Authentication state provider and hook
import { ThemeProvider, useTheme } from "./context/ThemeContext"; // Dark/light theme provider and hook
import { DataCacheProvider } from "./context/DataCacheContext"; // API data caching provider
import { Layout } from "./components/Layout"; // Sidebar + main layout wrapper
import {
  DashboardSkeleton,
  InvoicesSkeleton,
  ClientsSkeleton,
  ProductsSkeleton,
} from "./components/UI"; // Loading skeletons

// ── Eager Imports (loaded immediately on app start) ───────────────────────────
// Auth pages are small and always needed — no benefit to lazy loading them
import { LoginPage, RegisterPage } from "./pages/Auth";

// ── Lazy Imports (loaded only when user navigates to that page) ───────────────
// Each page becomes a separate JS chunk — browser downloads them on demand
// This makes the initial page load much faster (smaller bundle = faster LCP)
const Dashboard = lazy(() => import("./pages/Dashboard")); // Dashboard page chunk
const InvoicesPage = lazy(() => import("./pages/Invoices")); // Invoices list page chunk
const InvoiceForm = lazy(() => import("./pages/InvoiceForm")); // Create/edit invoice form chunk
const InvoiceDetail = lazy(() => import("./pages/InvoiceDetail")); // Invoice detail/PDF view chunk
// ClientsPage is a named export so we use .then() to extract it as default
const ClientsPage = lazy(() =>
  import("./pages/Clients").then((m) => ({ default: m.ClientsPage })),
);
const ProductsPage = lazy(() => import("./pages/Products")); // Products catalog chunk
const Settings = lazy(() => import("./pages/Settings")); // Settings page chunk

const ProtectedRoute = ({ children }) => {
  const { user } = useAuth(); // Get current user from auth context
  if (!user) return <Navigate to="/login" replace />; // Not logged in? Go to login (replace = no back button to protected page)
  return <Layout>{children}</Layout>; // Logged in? Wrap page in Layout with sidebar
};

const PublicRoute = ({ children }) => {
  const { user } = useAuth(); // Get current user from auth context
  if (user) return <Navigate to="/dashboard" replace />; // Already logged in? Skip login and go to dashboard
  return children; // Not logged in? Show login/register page
};

const S = {
  dashboard: <DashboardSkeleton />, // Dashboard layout skeleton (stat cards, table)
  invoices: <InvoicesSkeleton />, // Invoices layout skeleton (filter bar, table rows)
  clients: <ClientsSkeleton />, // Clients layout skeleton (client cards grid)
  products: <ProductsSkeleton />, // Products layout skeleton (product table)
  generic: <div className="p-8" />, // Simple empty div for forms/detail pages
};

function AppRoutes() {
  const { dark } = useTheme(); // Get current theme for toast styling

  return (
    <>
      <Routes>
        {/* ── Public Routes (no login required) ──────────────────────────── */}
        <Route
          path="/login"
          element={
            <PublicRoute>
              <LoginPage />
            </PublicRoute>
          }
        />{" "}
        {/* Login page */}
        <Route
          path="/register"
          element={
            <PublicRoute>
              <RegisterPage />
            </PublicRoute>
          }
        />{" "}
        {/* Registration page */}
        {/* ── Protected Routes (login required, wrapped in Layout) ─────────── */}
        {/* Dashboard: main overview with stats and recent invoices */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Suspense fallback={S.dashboard}>
                {" "}
                {/* Show dashboard skeleton while chunk loads */}
                <Dashboard />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* Invoices list: all invoices with filter and search */}
        <Route
          path="/invoices"
          element={
            <ProtectedRoute>
              <Suspense fallback={S.invoices}>
                {" "}
                {/* Show invoices skeleton while chunk loads */}
                <InvoicesPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* New Invoice: create a new invoice (form) */}
        <Route
          path="/invoices/new"
          element={
            <ProtectedRoute>
              <Suspense fallback={S.generic}>
                <InvoiceForm />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* Invoice Detail: view a single invoice with payment/PDF options */}
        <Route
          path="/invoices/:id"
          element={
            <ProtectedRoute>
              <Suspense fallback={S.generic}>
                <InvoiceDetail />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* Edit Invoice: edit an existing invoice (same form as create) */}
        <Route
          path="/invoices/:id/edit"
          element={
            <ProtectedRoute>
              <Suspense fallback={S.generic}>
                <InvoiceForm />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* Clients: manage client list */}
        <Route
          path="/clients"
          element={
            <ProtectedRoute>
              <Suspense fallback={S.clients}>
                {" "}
                {/* Show clients skeleton while chunk loads */}
                <ClientsPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* Products: manage product catalog */}
        <Route
          path="/products"
          element={
            <ProtectedRoute>
              <Suspense fallback={S.products}>
                {" "}
                {/* Show products skeleton while chunk loads */}
                <ProductsPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* Settings: user profile and business settings */}
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <Suspense fallback={S.generic}>
                <Settings />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* Catch-all: any unknown URL redirects to dashboard */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>

      {/* ── Global Toast Notifications ─────────────────────────────────────── */}
      {/* Toaster renders toast messages (success/error) in top-right corner */}
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500, // Auto-dismiss after 3.5 seconds
          style: {
            background: dark ? "#1f2937" : "#1e293b", // Dark gray background (adapts to theme)
            color: "#f8fafc", // White text
            fontSize: "13px",
            fontWeight: "500",
            borderRadius: "12px",
            padding: "12px 16px",
            fontFamily: "system-ui, -apple-system, sans-serif",
            border: dark ? "1px solid #374151" : "none", // Subtle border in dark mode
          },
          success: { iconTheme: { primary: "#10b981", secondary: "#fff" } }, // Green checkmark for success
          error: { iconTheme: { primary: "#ef4444", secondary: "#fff" } }, // Red X for errors
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      {" "}
      {/* Provides dark/light theme globally */}
      <AuthProvider>
        {" "}
        {/* Provides user auth state globally */}
        <DataCacheProvider>
          {" "}
          {/* Provides API data caching globally */}
          <BrowserRouter>
            {" "}
            {/* Enables client-side routing throughout app */}
            <AppRoutes /> {/* All route definitions */}
          </BrowserRouter>
        </DataCacheProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
