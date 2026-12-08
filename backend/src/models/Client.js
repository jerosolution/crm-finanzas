import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, required: true },
  },
  { timestamps: true }
);

const clientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    taxId: { type: String, trim: true, default: '' },
    contactName: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: 'General' },
    assignedSeller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // Control financiero (solo Finanzas / Admin pueden modificar)
    creditLimit: { type: Number, default: 0, min: 0 },
    paymentTermsDays: { type: Number, default: 30, min: 0 },
    creditStatusOverride: {
      type: String,
      enum: ['auto', 'habilitado', 'bloqueado'],
      default: 'auto',
    },
    creditNotes: { type: String, trim: true, default: '' },
    reconciliationStatus: {
      type: String,
      enum: ['conciliado', 'pendiente', 'con_diferencia'],
      default: 'pendiente',
    },
    lastReconciledAt: { type: Date, default: null },
    reconciledBalance: { type: Number, default: null },
    reconciliationNotes: { type: String, trim: true, default: '' },
    notes: [noteSchema],
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Client = mongoose.model('Client', clientSchema);
