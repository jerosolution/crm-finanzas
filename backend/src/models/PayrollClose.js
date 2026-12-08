import mongoose from 'mongoose';

const payrollLineSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    name: { type: String, required: true },
    position: { type: String, default: '' },
    baseSalary: { type: Number, default: 0 },
    discountLimit: { type: Number, default: 0 },
    bonusesInClose: { type: Number, default: 0 },
    bonusesApart: { type: Number, default: 0 },
    purchasesToDeduct: { type: Number, default: 0 },
    purchasesApart: { type: Number, default: 0 },
    paymentsApplied: { type: Number, default: 0 },
    remainingPurchaseDebt: { type: Number, default: 0 },
    netToPay: { type: Number, default: 0 },
    exceededDiscountLimit: { type: Boolean, default: false },
  },
  { _id: false }
);

const payrollCloseSchema = new mongoose.Schema(
  {
    period: { type: String, required: true, unique: true }, // 'YYYY-MM'
    closedAt: { type: Date, default: Date.now },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    closedByName: { type: String, required: true },
    notes: { type: String, trim: true, default: '' },
    totals: {
      baseSalary: { type: Number, default: 0 },
      bonusesInClose: { type: Number, default: 0 },
      bonusesApart: { type: Number, default: 0 },
      purchasesToDeduct: { type: Number, default: 0 },
      purchasesApart: { type: Number, default: 0 },
      paymentsApplied: { type: Number, default: 0 },
      remainingPurchaseDebt: { type: Number, default: 0 },
      netToPay: { type: Number, default: 0 },
    },
    lines: [payrollLineSchema],
  },
  { timestamps: true }
);

export const PayrollClose = mongoose.model('PayrollClose', payrollCloseSchema);
