import mongoose from 'mongoose';

const reminderSchema = new mongoose.Schema(
  {
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    department: {
      type: String,
      enum: ['ventas', 'finanzas'],
      default: 'ventas',
      index: true,
    },
    title: { type: String, required: true, trim: true },
    notes: { type: String, trim: true, default: '' },
    dueAt: { type: Date, required: true, index: true },
    priority: {
      type: String,
      enum: ['normal', 'alta'],
      default: 'normal',
    },
    status: {
      type: String,
      enum: ['pendiente', 'completado'],
      default: 'pendiente',
      index: true,
    },
    completedAt: { type: Date, default: null },
    completionNote: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export const Reminder = mongoose.model('Reminder', reminderSchema);
