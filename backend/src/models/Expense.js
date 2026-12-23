import mongoose from 'mongoose';

export const EXPENSE_CATEGORIES = [
  'shipping',
  'packaging',
  'marketing',
  'payment_gateway',
  'rent_utilities',
  'salaries',
  'software',
  'other'
];

const expenseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true, default: Date.now, index: true },
    reference: { type: String, default: '' },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

export const Expense = mongoose.model('Expense', expenseSchema);
