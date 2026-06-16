// ── context/AuthContext.jsx ───────────────────────────────────────────────────
// PURPOSE: Global authentication state management using React Context
// Provides: current user data, login function, logout function, updateUser function
// Any component in the app can access auth state via the useAuth() hook
// Data is persisted to localStorage so user stays logged in after page refresh

import { createContext, useContext, useState } from 'react' // React hooks for context and state
import api from '../utils/api'                              // Axios instance (imported but used via interceptors)

// Create the authentication context object
// null = default value when no provider wraps the component (shouldn't happen in normal use)
const AuthContext = createContext(null)

// Read persisted user data from localStorage BEFORE the first render
// This prevents a flash of "logged out" state when page loads
// The JWT token interceptor in api.js reads the token independently, so we don't set it here
const getInitialUser = () => {
  try {
    const token = localStorage.getItem('ik_token') // Check if a token exists (ik_ prefix = InvoiceKit)
    const saved  = localStorage.getItem('ik_user') // Check if user data was saved
    if (token && saved) return JSON.parse(saved)   // Parse and return saved user object
  } catch {
    // If localStorage data is corrupted/invalid JSON, clean it up
    localStorage.removeItem('ik_token')
    localStorage.removeItem('ik_user')
  }
  return null // No valid session found — user needs to log in
}

// AuthProvider component — wraps the entire app to provide auth state everywhere
// children = all components inside <AuthProvider>...</AuthProvider>
export const AuthProvider = ({ children }) => {
  // Initialize user state from localStorage (runs getInitialUser once on mount)
  // useState(fn) = lazy initialization — function only runs once, not on every re-render
  const [user, setUser] = useState(getInitialUser)

  // login: called after successful API login/register response
  // Saves token and user data to localStorage and updates React state
  const login = (userData, token) => {
    localStorage.setItem('ik_token', token)               // Persist JWT token for API requests
    localStorage.setItem('ik_user', JSON.stringify(userData)) // Persist user data for page refreshes
    setUser(userData)                                      // Update React state to trigger re-renders
  }

  // logout: clears all session data and triggers re-render
  // React Router will redirect to /login because ProtectedRoute checks user state
  const logout = () => {
    localStorage.removeItem('ik_token') // Remove JWT token (next API call will fail with 401)
    localStorage.removeItem('ik_user')  // Remove cached user data
    setUser(null)                       // Clear React state — triggers redirect to login
  }

  // updateUser: merges updated fields into existing user data
  // Used by Settings page when user updates profile/business info
  // Preserves existing fields not included in the update (spread operator)
  const updateUser = (updated) => {
    setUser(prev => {
      const merged = { ...prev, ...updated }                    // Merge: keep old fields, overwrite updated ones
      localStorage.setItem('ik_user', JSON.stringify(merged))   // Persist merged data so refresh keeps changes
      return merged                                             // Return new state value
    })
  }

  // Provide auth values to all child components via context
  // Any component calling useAuth() gets access to: user, login, logout, updateUser
  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser }}>
      {children} {/* Render all child components with auth context available */}
    </AuthContext.Provider>
  )
}

// Custom hook — simplifies consuming auth context in any component
// Usage: const { user, login, logout } = useAuth()
// Preferred over: const { user } = useContext(AuthContext) — cleaner syntax
export const useAuth = () => useContext(AuthContext)
