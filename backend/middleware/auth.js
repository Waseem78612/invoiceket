// backend/middleware/auth.js
import jwt from 'jsonwebtoken'; // Import JWT library to verify and decode JSON Web Tokens
import { JWT_SECRET } from '../config/jwt.js'; // Import secret key used to sign/verify JWT tokens (must match the one used during login)

const verifyToken = (req, res, next) => { // Middleware function that runs before protected routes to authenticate users
  const authHeader = req.headers.authorization; // Extract the Authorization header from HTTP request (contains "Bearer <token>")

  console.log('=== AUTH MIDDLEWARE DEBUG ==='); // Log start of authentication check for debugging purposes
  console.log('Auth header exists:', !!authHeader); // Log whether authorization header was present in the request

  if (!authHeader) { // Check if authorization header is missing entirely
    console.log('❌ No auth header'); // Log that header is missing for debugging
    return res.status(401).json({ message: 'No token provided' }); // Send 401 Unauthorized response - user cannot access protected route
  }

  const token = authHeader.startsWith('Bearer ') // Check if token follows "Bearer <token>" format (standard JWT format)
    ? authHeader.slice(7).trim() // Remove "Bearer " prefix (7 characters) and trim any whitespace
    : authHeader.trim(); // If no Bearer prefix, just trim whitespace and use as-is

  if (!token) { // Verify that we actually extracted a token value
    console.log('❌ No token extracted'); // Log extraction failure for debugging
    return res.status(401).json({ message: 'Invalid token format' }); // Send 401 if token is empty after extraction
  }

  console.log('Token (first 30 chars):', token.substring(0, 30) + '...'); // Log partial token (first 30 chars) for debugging without exposing full token

  try {
    const decoded = jwt.verify(token, JWT_SECRET); // Verify token signature and decode payload using secret key (throws error if invalid/expired)
    console.log('✅ Token verified!'); // Log successful verification
    console.log('Decoded data:', JSON.stringify(decoded, null, 2)); // Log decoded user data (like { userId, email }) for debugging

    // Ensure req.user has the expected structure
    req.user = decoded; // Attach decoded user data to request object so route handlers can access current user info (req.user.id, req.user.email)
    next(); // Call next middleware or route handler - authentication successful, proceed to protected resource
  } catch (error) { // Catch any JWT verification errors (invalid signature, expired token, malformed token)
    console.error('❌ JWT Error:', error.message); // Log the specific JWT error for debugging
    return res.status(401).json({ message: 'Invalid or expired token' }); // Send 401 Unauthorized - token is not valid
  }
};

export default verifyToken; // Export middleware function so it can be used in routes (e.g., router.get('/protected', verifyToken, handler))