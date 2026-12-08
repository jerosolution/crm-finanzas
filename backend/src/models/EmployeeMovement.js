import mongoose from 'mongoose';

const employeeMovementSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    period: { type: String, required: true, index: true }, // 'YYYY-MM'
    type: {
      type: String,
      enum: ['compra', 'bono', 'pago'],
      required: true,
      index: true,
    },
    date: { type: Date, required: true, default: Date.now },
    amount: { type: Number, required: true, min: 0.01 },
    description: { type: String, required: true, trim: true },
    reference: { type: String, trim: true, default: '' },
    settlementMode: {
      type: String,
      enum: ['cierre_sueldo', 'aparte'],
      default: 'cierre_sueldo',
    },
    paymentMethod: {
      type: String,
      enum: ['', 'efectivo', 'transferencia'],
      default: '',
    },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const EmployeeMovement = mongoose.model('EmployeeMovement', employeeMovementSchema);
