import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },

    // ✅ ADD THESE MISSING FIELDS:
    isVerified: { type: Boolean, default: false },
    verificationToken: { type: String },
    verificationExpiry: { type: Date },

    businessName: { type: String, default: "" },
    businessAddress: { type: String, default: "" },
    businessPhone: { type: String, default: "" },
    businessEmail: { type: String, default: "" },
    plan: { type: String, enum: ["free", "pro"], default: "free" }
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
export default User;