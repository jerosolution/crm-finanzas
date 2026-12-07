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
      ],
      default: 'nota',
      index: true,
    },
    summary: { type: String, required: true, trim: true },
    outcome: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export const Activity = mongoose.model('Activity', activitySchema);
