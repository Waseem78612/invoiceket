// backend/config/jwt.js
import dotenv from 'dotenv';
dotenv.config();

// Load from .env file - NOT hardcoded!
export const JWT_SECRET = process.env.JWT_SECRET;
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'; // Fallback default

// Add validation to catch missing secrets early
if (!JWT_SECRET) {
  console.error('❌ FATAL ERROR: JWT_SECRET is not defined in .env file');
  process.exit(1);
}
if (!JWT_EXPIRES_IN) {
  console.error('❌ FATAL ERROR: JWT_EXPIRES_IN is not defined in .env file');
  process.exit(1);
}