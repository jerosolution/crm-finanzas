import mongoose from 'mongoose';

const employeeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    documentId: { type: String, trim: true, default: '' },
    position: { type: String, trim: true, default: 'General' },
    baseSalary: { type: Number, default: 0, min: 0 },
    discountLimit: { type: Number, default: 0, min: 0 },
    discountRule: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Employee = mongoose.model('Employee', employeeSchema);
