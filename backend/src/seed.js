import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { Client } from './models/Client.js';
import { Sale } from './models/Sale.js';
import { Payment } from './models/Payment.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/crm_finanzas';
const DAY = 24 * 60 * 60 * 1000;

async function run() {
  await mongoose.connect(MONGODB_URI);

  await Promise.all([
    User.deleteMany({}),
    Client.deleteMany({}),
    Sale.deleteMany({}),
    Payment.deleteMany({}),
  ]);

  const [adminHash, finanzasHash, ventasHash] = await Promise.all([
    bcrypt.hash('admin123', 10),
    bcrypt.hash('finanzas123', 10),
    bcrypt.hash('ventas123', 10),
  ]);

  const [admin, finanzas, vendedor1, vendedor2] = await User.create([
    { name: 'Martín Herrera', email: 'admin@empresa.com', passwordHash: adminHash, role: 'admin' },
    {
      name: 'Laura Giménez',
      email: 'finanzas@empresa.com',
      passwordHash: finanzasHash,
      role: 'finanzas',
    },
    {
      name: 'Diego Morales',
      email: 'ventas@empresa.com',
      passwordHash: ventasHash,
      role: 'vendedor',
    },
    {
      name: 'Sofía Benítez',
      email: 'sofia@empresa.com',
      passwordHash: ventasHash,
      role: 'vendedor',
    },
  ]);

  const now = new Date();

  const clients = await Client.create([
    {
      name: 'Distribuidora El Roble S.A.',
      taxId: '30-71458290-4',
      contactName: 'Carlos Méndez',
      email: 'compras@elroble.com',
      phone: '+54 11 4821-9034',
      address: 'Av. San Martín 2450',
      city: 'Córdoba',
      category: 'Mayorista',
      assignedSeller: vendedor1._id,
      creditLimit: 2500000,
      paymentTermsDays: 30,
      creditStatusOverride: 'auto',
      notes: [
        {
          text: 'Cliente puntual. Interesado en ampliar línea de insumos para la próxima temporada.',
          authorName: vendedor1.name,
          authorRole: 'vendedor',
        },
      ],
    },
    {
      name: 'Ferretería Industrial Sur',
      taxId: '30-69882114-9',
      contactName: 'Patricia Gómez',
      email: 'pagos@ferresur.com',
      phone: '+54 341 519-4410',
      address: 'Bv. Seguí 880',
      city: 'Rosario',
      category: 'Minorista',
      assignedSeller: vendedor1._id,
      creditLimit: 1200000,
      paymentTermsDays: 30,
      creditStatusOverride: 'auto',
      notes: [
        {
          text: 'Se envió lista de precios actualizada. Quedaron en confirmar reposición el viernes.',
          authorName: vendedor1.name,
          authorRole: 'vendedor',
        },
      ],
    },
    {
      name: 'Agroservicios Pampeanos S.R.L.',
      taxId: '30-70933412-1',
      contactName: 'Fernando Ruiz',
      email: 'administracion@agropampeanos.com',
      phone: '+54 2954 43-8821',
      address: 'Ruta 5 Km 604',
      city: 'Santa Rosa',
      category: 'Agro / Campo',
      assignedSeller: vendedor2._id,
      creditLimit: 1800000,
      paymentTermsDays: 15,
      creditStatusOverride: 'auto',
      notes: [
        {
          text: 'Avisaron que transfieren el saldo que vence esta semana el jueves por la mañana.',
          authorName: finanzas.name,
          authorRole: 'finanzas',
        },
      ],
    },
    {
      name: 'Constructora Norteña S.A.',
      taxId: '30-71120588-3',
      contactName: 'Ricardo Paz',
      email: 'tesoreria@nortena.com',
      phone: '+54 381 422-7740',
      address: 'Av. Mate de Luna 1900',
      city: 'Tucumán',
      category: 'Construcción',
      assignedSeller: vendedor1._id,
      creditLimit: 1500000,
      paymentTermsDays: 30,
      creditStatusOverride: 'auto',
      notes: [
        {
          text: 'Reclamo de pago enviado por factura V-0003 vencida hace 12 días.',
          authorName: finanzas.name,
          authorRole: 'finanzas',
        },
      ],
    },
    {
      name: 'Supermercados La Pradera',
      taxId: '30-68441209-7',
      contactName: 'Valeria Castro',
      email: 'proveedores@lapradera.com',
      phone: '+54 261 429-1180',
      address: 'Calle Las Heras 415',
      city: 'Mendoza',
      category: 'Retail',
      assignedSeller: vendedor2._id,
      creditLimit: 1000000,
      paymentTermsDays: 30,
      creditStatusOverride: 'auto',
      notes: [
        {
          text: 'Alcanzó el 100% del límite. Solicitaron nueva orden que quedó pendiente de aprobación.',
          authorName: vendedor2.name,
          authorRole: 'vendedor',
        },
      ],
    },
    {
      name: 'Logística del Litoral S.R.L.',
      taxId: '30-71600231-5',
      contactName: 'Jorge Pereyra',
      email: 'jorge@litorallog.com',
      phone: '+54 342 455-2090',
      address: 'Av. Alem 3200',
      city: 'Santa Fe',
      category: 'Servicios',
      assignedSeller: vendedor2._id,
      creditLimit: 900000,
      paymentTermsDays: 30,
      creditStatusOverride: 'auto',
      notes: [
        {
          text: 'Cuenta al día sin deuda vigente.',
          authorName: finanzas.name,
          authorRole: 'finanzas',
        },
      ],
    },
  ]);

  const [roble, ferresur, agro, nortena, pradera, litoral] = clients;

  const [v1, v2, v3, v4, v5, v6] = await Sale.create([
    // El Roble: habilitado (deuda 650k / límite 2.5M)
    {
      number: 'V-0001',
      client: roble._id,
      seller: vendedor1._id,
      items: [
        { description: 'Lote repuestos línea A (x50)', quantity: 50, unitPrice: 13000, subtotal: 650000 },
      ],
      total: 650000,
      paidAmount: 0,
      issueDate: new Date(now.getTime() - 10 * DAY),
      dueDate: new Date(now.getTime() + 20 * DAY),
      status: 'aprobada',
      creditCheckNote: 'Aprobada automáticamente dentro del límite',
      approvedBy: vendedor1._id,
      approvedAt: new Date(now.getTime() - 10 * DAY),
    },
    // Ferretería Sur: en alerta (85% del límite -> 1.02M / 1.2M)
    {
      number: 'V-0002',
      client: ferresur._id,
      seller: vendedor1._id,
      items: [
        { description: 'Herramientas eléctricas surtidas', quantity: 12, unitPrice: 85000, subtotal: 1020000 },
      ],
      total: 1020000,
      paidAmount: 0,
      issueDate: new Date(now.getTime() - 12 * DAY),
      dueDate: new Date(now.getTime() + 18 * DAY),
      status: 'aprobada',
      creditCheckNote: 'Aprobada automáticamente dentro del límite',
      approvedBy: vendedor1._id,
      approvedAt: new Date(now.getTime() - 12 * DAY),
    },
    // Constructora Norteña: BLOQUEADA por factura vencida hace 12 días
    {
      number: 'V-0003',
      client: nortena._id,
      seller: vendedor1._id,
      items: [
        { description: 'Materiales obra etapa 2', quantity: 1, unitPrice: 890000, subtotal: 890000 },
      ],
      total: 890000,
      paidAmount: 200000,
      issueDate: new Date(now.getTime() - 42 * DAY),
      dueDate: new Date(now.getTime() - 12 * DAY),
      status: 'aprobada',
      creditCheckNote: 'Aprobada automáticamente dentro del límite',
      approvedBy: vendedor1._id,
      approvedAt: new Date(now.getTime() - 42 * DAY),
    },
    // Agroservicios: en ALERTA por vencer en 3 días
    {
      number: 'V-0004',
      client: agro._id,
      seller: vendedor2._id,
      items: [
        { description: 'Insumos campaña otoño', quantity: 20, unitPrice: 38000, subtotal: 760000 },
      ],
      total: 760000,
      paidAmount: 0,
      issueDate: new Date(now.getTime() - 12 * DAY),
      dueDate: new Date(now.getTime() + 3 * DAY),
      status: 'aprobada',
      creditCheckNote: 'Aprobada automáticamente dentro del límite',
      approvedBy: vendedor2._id,
      approvedAt: new Date(now.getTime() - 12 * DAY),
    },
    // La Pradera: BLOQUEADA por alcanzar 100% del límite (1M / 1M)
    {
      number: 'V-0005',
      client: pradera._id,
      seller: vendedor2._id,
      items: [
        { description: 'Reposición mensual sucursales', quantity: 1, unitPrice: 1000000, subtotal: 1000000 },
      ],
      total: 1000000,
      paidAmount: 0,
      issueDate: new Date(now.getTime() - 8 * DAY),
      dueDate: new Date(now.getTime() + 22 * DAY),
      status: 'aprobada',
      creditCheckNote: 'Aprobada automáticamente dentro del límite',
      approvedBy: vendedor2._id,
      approvedAt: new Date(now.getTime() - 8 * DAY),
    },
    // La Pradera: solicitud PENDIENTE DE APROBACIÓN de Finanzas
    {
      number: 'V-0006',
      client: pradera._id,
      seller: vendedor2._id,
      items: [
        { description: 'Pedido urgente fin de semana', quantity: 10, unitPrice: 28000, subtotal: 280000 },
      ],
      total: 280000,
      paidAmount: 0,
      issueDate: now,
      dueDate: new Date(now.getTime() + 30 * DAY),
      status: 'pendiente_aprobacion',
      creditCheckNote: 'Alcanzó el límite de deuda ($1.000.000). Requiere autorización de Finanzas.',
      notes: 'Cliente promete cancelar V-0005 el lunes.',
    },
  ]);

  // Venta ya pagada de Logística del Litoral
  const v7 = await Sale.create({
    number: 'V-0007',
    client: litoral._id,
    seller: vendedor2._id,
    items: [{ description: 'Equipamiento depósito', quantity: 4, unitPrice: 110000, subtotal: 440000 }],
    total: 440000,
    paidAmount: 440000,
    issueDate: new Date(now.getTime() - 25 * DAY),
    dueDate: new Date(now.getTime() + 5 * DAY),
    status: 'pagada',
    creditCheckNote: 'Aprobada automáticamente dentro del límite',
    approvedBy: vendedor2._id,
    approvedAt: new Date(now.getTime() - 25 * DAY),
  });

  await Payment.create([
    {
      client: nortena._id,
      sale: v3._id,
      amount: 200000,
      method: 'transferencia',
      reference: 'TRF-88341',
      date: new Date(now.getTime() - 18 * DAY),
      recordedBy: finanzas._id,
      notes: 'Pago parcial a cuenta de V-0003',
    },
    {
      client: litoral._id,
      sale: v7._id,
      amount: 440000,
      method: 'transferencia',
      reference: 'TRF-90122',
      date: new Date(now.getTime() - 5 * DAY),
      recordedBy: finanzas._id,
      notes: 'Cancelación total V-0007',
    },
  ]);

  console.log('Seed completado con éxito:');
  console.log(' - Admin:    admin@empresa.com / admin123');
  console.log(' - Finanzas: finanzas@empresa.com / finanzas123');
  console.log(' - Ventas:   ventas@empresa.com / ventas123');
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
