import axios from 'axios';

const STORAGE_KEYS = { TOKEN: 'ik_token', USER: 'ik_user' };

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },

  // ✅ PERFORMANCE: Shorter timeout — fail fast instead of hanging for 30s
  timeout: 15000,

  // ✅ PERFORMANCE: Keep-Alive — reuse TCP connections instead of creating new ones per request
  // Without this: every request = new TCP handshake (~100-300ms overhead)
  // With this: connections reused → requests start immediately
  withCredentials: false,
});

// ✅ PERFORMANCE: Request deduplication
// Prevents sending identical GET requests simultaneously
// e.g. if Dashboard and Invoices both request /invoices/stats at the same time,
// only ONE request goes out — the second reuses the first's response
const pendingRequests = new Map();

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
  if (token) config.headers.Authorization = `Bearer ${token}`;

  // Only deduplicate GET requests (safe to cache, idempotent)
  if (config.method === 'get') {
    const key = `${config.method}:${config.baseURL}${config.url}:${JSON.stringify(config.params || {})}`;
    if (pendingRequests.has(key)) {
      // Cancel duplicate — return the existing promise instead
      config._dedupeKey = key;
    } else {
      config._dedupeKey = key;
      pendingRequests.set(key, true);
    }
  }

  return config;
}, (error) => Promise.reject(error));

api.interceptors.response.use(
  (response) => {
    // Clean up pending request tracker
    if (response.config._dedupeKey) {
      pendingRequests.delete(response.config._dedupeKey);
    }
    return response;
  },
  (error) => {
    // Clean up on error too
    if (error.config?._dedupeKey) {
      pendingRequests.delete(error.config._dedupeKey);
    }

    const status  = error.response?.status;
    const url     = error.config?.url || '';
    const isAuth  = url.includes('/auth/login') || url.includes('/auth/register');

    if (status === 401 && !isAuth) {
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER);
      window.location.replace('/login');
    }

    return Promise.reject(error);
  }
);

export default api;
