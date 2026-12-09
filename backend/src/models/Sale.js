import mongoose from 'mongoose';

const saleItemSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    subtotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    items: { type: [saleItemSchema], required: true },
    total: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    issueDate: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['aprobada', 'pendiente_aprobacion', 'rechazada', 'pagada'],
      default: 'aprobada',
      index: true,
    },
    deliveryType: {
      type: String,
      enum: ['anticipada', 'contra_entrega', 'retiro_local', 'envio_propio', 'transporte_agencia', 'a_coordinar'],
      default: 'contra_entrega',
    },
    deliverySchedule: {
      type: String,
      trim: true,
      default: '',
    },
    paymentCondition: {
      type: String,
      enum: ['cuenta_corriente', 'contado', 'anticipada', 'contra_entrega'],
      default: 'cuenta_corriente',
    },
    paymentMethod: {
      type: String,
      enum: ['efectivo', 'transferencia', 'cheque', 'tarjeta', 'cuenta_corriente'],
      default: 'transferencia',
    },
    creditCheckNote: { type: String, default: '' },
    notes: { type: String, trim: true, default: '' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, default: '' },
    reconciled: {
      type: String,
      enum: ['conciliado', 'pendiente', 'con_diferencia'],
      default: 'pendiente',
    },
    reconcileNote: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export const Sale = mongoose.model('Sale', saleSchema);
