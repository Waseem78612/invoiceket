import express from "express"; // Express framework for building REST APIs
import bcrypt from "bcryptjs"; // Library to hash passwords (never store plain text)
import jwt from "jsonwebtoken"; // Creates & verifies JWT tokens for authentication
import crypto from "crypto"; // Built-in Node.js crypto for generating random tokens
import rateLimit from "express-rate-limit"; // Prevents brute force attacks by limiting requests
import User from "../db/user.js"; // MongoDB User model for database operations
import verifyToken from "../middleware/auth.js"; // Middleware that checks if user is logged in
import { JWT_SECRET, JWT_EXPIRES_IN } from "../config/jwt.js"; // JWT configuration (secret key & expiry)

const router = express.Router(); // Creates a new router instance for grouping auth routes
const SALT_ROUNDS = 12; // Cost factor for bcrypt hashing (higher = more secure but slower)

// Store refresh tokens in memory (⚠️ In production, use Redis or database)
// Refresh tokens allow getting new access tokens without re-entering password
let refreshTokens = new Map(); // Key: refreshToken string, Value: userId

// ──────────────────────────────────────────────────────────────────────────
// RATE LIMITING - Prevents brute force attacks
// ──────────────────────────────────────────────────────────────────────────

// Login limiter: 5 attempts per 15 minutes
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes in milliseconds
  max: 5, // Maximum 5 login attempts
  message: "Too many login attempts. Please try again after 15 minutes",
  standardHeaders: true, // Send rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
});

// Register limiter: 10 attempts per hour (prevents spam registrations)
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // Maximum 10 registration attempts
  message: "Too many registration attempts. Please try again later",
});

// ──────────────────────────────────────────────────────────────────────────
// HELPER FUNCTIONS
// ──────────────────────────────────────────────────────────────────────────

// Extracts user ID from the verified JWT token in the request
// Handles two possible token structures: { user: {...} } or { result: {...} }
const getUId = (req) => {
  const u = req.user?.user || req.user?.result; // Optional chaining to avoid errors
  return u?._id; // Returns user ID or undefined if not found
};

// Validates email format using regular expression
// Ensures: text@domain.extension (e.g., user@gmail.com)
const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@([^\s@]+\.)+[^\s@]+$/;
  return emailRegex.test(email);
};

// Validates password strength for security
// Requirements: minimum 8 chars, at least 1 uppercase, 1 lowercase, 1 number
const isStrongPassword = (password) => {
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
  return passwordRegex.test(password);
};

// Generates both access token (short-lived) and refresh token (long-lived)
const generateTokens = (userPayload) => {
  // Access token: Used for API authentication, expires quickly
  const accessToken = jwt.sign({ user: userPayload }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN // e.g., "15m", "1h"
  });

  // Refresh token: Random 40-byte hex string, used to get new access tokens
  const refreshToken = crypto.randomBytes(40).toString('hex');
  refreshTokens.set(refreshToken, userPayload._id); // Store token with user ID

  // Auto-cleanup: Delete refresh token after 7 days (even if not used)
  setTimeout(() => {
    if (refreshTokens.has(refreshToken)) {
      refreshTokens.delete(refreshToken);
    }
  }, 7 * 24 * 60 * 60 * 1000); // 7 days in milliseconds

  return { accessToken, refreshToken };
};

// ──────────────────────────────────────────────────────────────────────────
// REGISTER ENDPOINT - POST /api/auth/register
// Creates a new user account with email verification
// ──────────────────────────────────────────────────────────────────────────
router.post("/register", registerLimiter, async (req, res) => {
  try {
    const { username, email, password } = req.body; // Extract data from request body

    // VALIDATION 1: Check all required fields are present
    if (!username || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    // VALIDATION 2: Username length & character restrictions
    if (username.length < 3 || username.length > 30) {
      return res.status(400).json({ message: "Username must be between 3 and 30 characters" });
    }
    // Only allow letters, numbers, and underscores (no special chars)
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      return res.status(400).json({ message: "Username can only contain letters, numbers, and underscores" });
    }

    // VALIDATION 3: Email format validation
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Please provide a valid email address" });
    }

    // VALIDATION 4: Password strength validation
    if (!isStrongPassword(password)) {
      return res.status(400).json({
        message: "Password must be at least 8 characters and contain at least 1 uppercase letter, 1 lowercase letter, and 1 number"
      });
    }

    // VALIDATION 5: Check if user already exists (by email OR username)
    const existingUser = await User.findOne({
      $or: [ // $or means "either condition can be true"
        { email: email.toLowerCase().trim() }, // Normalize email to lowercase
        { username: username.toLowerCase().trim() } // Normalize username
      ]
    });

    if (existingUser) {
      // Generic error for security (don't reveal whether email or username exists)
      return res.status(400).json({ message: "Registration failed. Please check your information." });
    }

    // SECURITY: Hash the password before storing in database
    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    // Create email verification token (random 32-byte hex string)
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours from now

    // Create new user document in database
    const newUser = new User({
      username: username.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      isVerified: false, // User must verify email before logging in
      verificationToken, // Token sent via email for verification
      verificationExpiry, // Token expiry time
      plan: "free", // Default subscription plan
      businessName: "", // Empty default values for business fields
      businessAddress: "",
      businessPhone: "",
      businessEmail: ""
    });

    await newUser.save(); // Save to MongoDB

    // Prepare user data for JWT (exclude sensitive info like password)
    const userPayload = {
      _id: newUser._id,
      username: newUser.username,
      email: newUser.email,
      businessName: newUser.businessName,
      businessAddress: newUser.businessAddress,
      businessPhone: newUser.businessPhone,
      businessEmail: newUser.businessEmail,
      plan: newUser.plan,
      isVerified: newUser.isVerified
    };

    // Generate authentication tokens
    const { accessToken, refreshToken } = generateTokens(userPayload);

    // In production, send actual email here (using Nodemailer, SendGrid, etc.)
    console.log(`📧 Verification email would be sent to ${email} with token: ${verificationToken}`);
    console.log(`🔗 Verification link: http://localhost:3000/verify-email?token=${verificationToken}`);

    // Return success response with tokens (user is auto-logged in after registration)
    res.status(201).json({ // 201 = Resource created successfully
      message: "Registration successful. Please verify your email.",
      user: userPayload,
      accessToken, // For API authentication
      refreshToken  // For getting new access tokens
    });

  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ message: "Registration failed. Please try again later." });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// VERIFY EMAIL ENDPOINT - POST /api/auth/verify-email
// Confirms user's email address using the verification token
// ──────────────────────────────────────────────────────────────────────────
router.post("/verify-email", async (req, res) => {
  try {
    const { token } = req.body; // Get verification token from request body

    if (!token) {
      return res.status(400).json({ message: "Verification token is required" });
    }

    // Find user with matching token AND token not expired
    const user = await User.findOne({
      verificationToken: token,
      verificationExpiry: { $gt: new Date() } // $gt = greater than current time
    });

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired verification token" });
    }

    // Mark user as verified and remove verification fields
    user.isVerified = true;
    user.verificationToken = undefined; // Delete token (no longer needed)
    user.verificationExpiry = undefined; // Delete expiry
    await user.save(); // Save changes to database

    res.json({ message: "Email verified successfully. You can now log in." });

  } catch (error) {
    console.error("Email verification error:", error);
    res.status(500).json({ message: "Verification failed. Please try again." });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// RESEND VERIFICATION ENDPOINT - POST /api/auth/resend-verification
// Sends a new verification link to user's email
// ──────────────────────────────────────────────────────────────────────────
router.post("/resend-verification", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ message: "Valid email is required" });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });

    // Generic response for security (don't reveal if user exists or is verified)
    if (!user || user.isVerified) {
      return res.json({ message: "If your email is unverified, a new verification link has been sent." });
    }

    // Generate new verification token and expiry
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

    user.verificationToken = verificationToken;
    user.verificationExpiry = verificationExpiry;
    await user.save();

    // Send new verification email
    console.log(`📧 New verification email sent to ${email} with token: ${verificationToken}`);

    res.json({ message: "A new verification link has been sent to your email." });

  } catch (error) {
    console.error("Resend verification error:", error);
    res.status(500).json({ message: "Failed to resend verification email." });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// LOGIN ENDPOINT - POST /api/auth/login
// Authenticates user and returns access & refresh tokens
// ──────────────────────────────────────────────────────────────────────────
router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    // Find user by email (case-insensitive)
    const user = await User.findOne({ email: email.toLowerCase().trim() });

    // Generic error message for security (don't reveal if email exists)
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Check if user has verified their email
    if (!user.isVerified) {
      return res.status(401).json({
        message: "Please verify your email before logging in. Check your inbox for verification link."
      });
    }

    // Compare provided password with stored hash
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Prepare user data for token
    const userPayload = {
      _id: user._id,
      username: user.username,
      email: user.email,
      businessName: user.businessName || "",
      businessAddress: user.businessAddress || "",
      businessPhone: user.businessPhone || "",
      businessEmail: user.businessEmail || "",
      plan: user.plan || "free",
      isVerified: user.isVerified
    };

    // Generate new tokens for this session
    const { accessToken, refreshToken } = generateTokens(userPayload);

    res.json({
      message: "Login successful",
      user: userPayload,
      accessToken,
      refreshToken
    });

  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Login failed. Please try again later." });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// REFRESH TOKEN ENDPOINT - POST /api/auth/refresh-token
// Gets a new access token using a valid refresh token
// ──────────────────────────────────────────────────────────────────────────
router.post("/refresh-token", async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(401).json({ message: "Refresh token is required" });
    }

    // Check if refresh token exists in our store
    const userId = refreshTokens.get(refreshToken);

    if (!userId) {
      return res.status(403).json({ message: "Invalid or expired refresh token" });
    }

    // Get latest user data from database
    const user = await User.findById(userId).select("-password"); // Exclude password

    if (!user) {
      refreshTokens.delete(refreshToken); // Clean up invalid token
      return res.status(403).json({ message: "User not found" });
    }

    // Prepare fresh user payload
    const userPayload = {
      _id: user._id,
      username: user.username,
      email: user.email,
      businessName: user.businessName || "",
      businessAddress: user.businessAddress || "",
      businessPhone: user.businessPhone || "",
      businessEmail: user.businessEmail || "",
      plan: user.plan || "free",
      isVerified: user.isVerified
    };

    // Generate NEW access token (refresh token remains the same)
    const newAccessToken = jwt.sign({ user: userPayload }, JWT_SECRET, {
      expiresIn: JWT_EXPIRES_IN
    });

    res.json({ accessToken: newAccessToken });

  } catch (error) {
    console.error("Token refresh error:", error);
    res.status(500).json({ message: "Failed to refresh token" });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// LOGOUT ENDPOINT - POST /api/auth/logout
// Invalidates the refresh token (requires authentication)
// ──────────────────────────────────────────────────────────────────────────
router.post("/logout", verifyToken, async (req, res) => {
  try {
    const { refreshToken } = req.body;

    // Remove refresh token from store if it exists
    if (refreshToken && refreshTokens.has(refreshToken)) {
      refreshTokens.delete(refreshToken);
    }

    res.json({ message: "Logged out successfully" });

  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({ message: "Logout failed" });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// GET CURRENT USER - GET /api/auth/me
// Returns current logged-in user's profile (protected route)
// ──────────────────────────────────────────────────────────────────────────
router.get("/me", verifyToken, async (req, res) => {
  try {
    const userId = getUId(req); // Extract user ID from verified token
    if (!userId) {
      return res.status(401).json({ message: "User not identified in token" });
    }

    // Find user and exclude sensitive fields
    const user = await User.findById(userId).select("-password -verificationToken -verificationExpiry");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json(user); // Return user data

  } catch (error) {
    console.error("Get user error:", error);
    res.status(500).json({ message: "Failed to get user profile" });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// UPDATE PROFILE - PUT /api/auth/profile
// Updates user's business/profile information (protected route)
// ──────────────────────────────────────────────────────────────────────────
router.put("/profile", verifyToken, async (req, res) => {
  try {
    const userId = getUId(req);
    if (!userId) {
      return res.status(401).json({ message: "User not identified in token" });
    }

    const { businessName, businessAddress, businessPhone, businessEmail, username } = req.body;

    // Validate username if provided (when updating)
    if (username && (username.length < 3 || username.length > 30)) {
      return res.status(400).json({ message: "Username must be between 3 and 30 characters" });
    }

    if (username && !/^[a-zA-Z0-9_]+$/.test(username)) {
      return res.status(400).json({ message: "Username can only contain letters, numbers, and underscores" });
    }

    // Validate business email if provided
    if (businessEmail && !isValidEmail(businessEmail)) {
      return res.status(400).json({ message: "Please provide a valid business email address" });
    }

    // Build update object (only include fields that were actually sent)
    const updateFields = {};
    if (businessName !== undefined) updateFields.businessName = businessName;
    if (businessAddress !== undefined) updateFields.businessAddress = businessAddress;
    if (businessPhone !== undefined) updateFields.businessPhone = businessPhone;
    if (businessEmail !== undefined) updateFields.businessEmail = businessEmail;
    if (username !== undefined) updateFields.username = username;

    // Update user in database
    const updated = await User.findByIdAndUpdate(
      userId,
      { $set: updateFields }, // $set only updates specified fields
      { new: true, runValidators: true } // Return updated doc & run schema validation
    ).select("-password -verificationToken -verificationExpiry"); // Exclude sensitive fields

    if (!updated) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json(updated); // Return updated user data

  } catch (error) {
    console.error("Profile update error:", error);
    res.status(500).json({ message: "Profile update failed" });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// VERIFY TOKEN - GET /api/auth/verify-token
// Checks if the current JWT token is still valid (for client-side session check)
// ──────────────────────────────────────────────────────────────────────────
router.get("/verify-token", verifyToken, async (req, res) => {
  try {
    const userId = getUId(req);
    if (!userId) {
      return res.status(401).json({ valid: false, message: "User not identified" });
    }

    const user = await User.findById(userId).select("-password -verificationToken -verificationExpiry");

    if (!user) {
      return res.status(401).json({ valid: false, message: "User not found" });
    }

    // Token is valid - return success with basic user info
    res.json({
      valid: true,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        isVerified: user.isVerified,
        plan: user.plan
      }
    });

  } catch (error) {
    res.status(401).json({ valid: false, message: "Invalid token" });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// CHANGE PASSWORD - PUT /api/auth/change-password
// Updates user's password after verifying current password (protected route)
// ──────────────────────────────────────────────────────────────────────────
router.put("/change-password", verifyToken, async (req, res) => {
  try {
    const userId = getUId(req);
    if (!userId) {
      return res.status(401).json({ message: "User not identified in token" });
    }

    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "Current password and new password are required" });
    }

    // Validate new password strength
    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({
        message: "New password must be at least 8 characters and contain at least 1 uppercase letter, 1 lowercase letter, and 1 number"
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Verify current password is correct
    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }

    // Hash and save new password
    const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);
    user.password = hashedPassword;
    await user.save();

    // Invalidate all refresh tokens for this user (force re-login everywhere)
    for (const [token, tokenUserId] of refreshTokens.entries()) {
      if (tokenUserId.toString() === userId.toString()) {
        refreshTokens.delete(token);
      }
    }

    res.json({ message: "Password changed successfully. Please login again." });

  } catch (error) {
    console.error("Password change error:", error);
    res.status(500).json({ message: "Failed to change password" });
  }
});

export default router; // Export router to be used in main server file