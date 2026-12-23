import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const ADMIN_STAFF_ROLES = ['admin'];

const adminRefreshTokenSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    userAgent: { type: String, default: '' }
  },
  { _id: false }
);

const adminUserSchema = new mongoose.Schema(
  {
    staffCode: { type: String, unique: true, sparse: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ADMIN_STAFF_ROLES, default: 'admin', index: true },
    refreshTokens: { type: [adminRefreshTokenSchema], default: [], select: false },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date }
  },
  { timestamps: true }
);

adminUserSchema.index({ role: 1, isActive: 1 });

adminUserSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  if (!this.passwordHash) return false;
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

adminUserSchema.statics.hashPassword = async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, 12);
};

export const AdminUser = mongoose.model('AdminUser', adminUserSchema);
