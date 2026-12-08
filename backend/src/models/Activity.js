import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
  {
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, required: true },
    department: {
      type: String,
      enum: ['ventas', 'finanzas'],
      default: 'ventas',
      index: true,
    },
    type: {
      type: String,
      enum: [
        'llamada',
        'whatsapp',
        'visita',
        'reunion',
        'email',
        'nota',
        'venta',
        'pago',
        'credito',
        'cobranza',
        'consulta_factura',
        'promesa_pago',
        'pago_banco',
        'conciliacion',
      ],
      default: 'nota',
      index: true,
    },
    summary: { type: String, required: true, trim: true },
    outcome: { type: String, trim: true, default: '' },
    // Campos estructurados para Promesa de pago
    promisedAmount: { type: Number, default: 0 },
    promisedDate: { type: Date, default: null },
    promiseStatus: {
      type: String,
      enum: ['', 'pendiente', 'cumplida'],
      default: '',
    },
    // Campos estructurados para Pago informado · Verificar en banco
    reportedAmount: { type: Number, default: 0 },
    estimatedDate: { type: Date, default: null },
    paymentMethod: { type: String, trim: true, default: '' },
    askReceipt: { type: Boolean, default: false },
    bankStatus: {
      type: String,
      enum: ['', 'pendiente_banco', 'confirmado', 'con_diferencia', 'no_encontrado'],
      default: '',
    },
    confirmedAmount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Activity = mongoose.model('Activity', activitySchema);
