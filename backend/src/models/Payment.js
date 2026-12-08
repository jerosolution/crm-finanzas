import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    sale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
    amount: { type: Number, required: true, min: 0.01 },
    method: {
      type: String,
      enum: ['transferencia', 'efectivo', 'cheque', 'tarjeta'],
      default: 'transferencia',
    },
    reference: { type: String, trim: true, default: '' },
    date: { type: Date, default: Date.now },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    notes: { type: String, trim: true, default: '' },
    reconciled: {
      type: String,
      enum: ['conciliado', 'pendiente', 'con_diferencia'],
      default: 'pendiente',
    },
    reconcileNote: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export const Payment = mongoose.model('Payment', paymentSchema);
