import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from './models/User.js';
import { Client } from './models/Client.js';
import { Activity } from './models/Activity.js';
import { Reminder } from './models/Reminder.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/crm_finanzas';
const DAY = 24 * 60 * 60 * 1000;

async function run() {
  await mongoose.connect(MONGODB_URI);

  const existingActs = await Activity.countDocuments();
  const existingRems = await Reminder.countDocuments();
  if (existingActs > 0 || existingRems > 0) {
    console.log('Ya existen actividades o recordatorios, no se duplicaron.');
    await mongoose.disconnect();
    return;
  }

  const vendedor1 = await User.findOne({ email: 'ventas@empresa.com' }).lean();
  const finanzas = await User.findOne({ email: 'finanzas@empresa.com' }).lean();
  const clients = await Client.find().lean();
  if (!vendedor1 || clients.length === 0) {
    console.log('Sin usuarios o clientes base.');
    await mongoose.disconnect();
    return;
  }

  const byName = (part) => clients.find((c) => c.name.includes(part)) || clients[0];
  const roble = byName('Roble');
  const ferresur = byName('Ferretería');
  const nortena = byName('Norteña');
  const agro = byName('Agroservicios');
  const pradera = byName('Pradera');

  const now = new Date();

  await Activity.create([
    {
      client: roble._id,
      author: vendedor1._id,
      authorName: vendedor1.name,
      authorRole: vendedor1.role,
      type: 'llamada',
      summary: 'Llamada con Carlos Méndez para presentar nueva línea de repuestos.',
      outcome: 'Pide cotización formal para el lunes',
      createdAt: new Date(now.getTime() - 2 * DAY),
    },
    {
      client: ferresur._id,
      author: vendedor1._id,
      authorName: vendedor1.name,
      authorRole: vendedor1.role,
      type: 'whatsapp',
      summary: 'Se envió lista de precios actualizada por WhatsApp a Patricia Gómez.',
      outcome: 'Confirmó recepción, revisa stock esta semana',
      createdAt: new Date(now.getTime() - 1 * DAY),
    },
    {
      client: nortena._id,
      author: (finanzas || vendedor1)._id,
      authorName: (finanzas || vendedor1).name,
      authorRole: (finanzas || vendedor1).role,
      type: 'llamada',
      summary: 'Contacto con tesorería por factura V-0003 vencida hace 12 días.',
      outcome: 'Prometieron transferir saldo parcial mañana',
      createdAt: new Date(now.getTime() - 1 * DAY),
    },
    {
      client: pradera._id,
      author: vendedor1._id,
      authorName: vendedor1.name,
      authorRole: vendedor1.role,
      type: 'visita',
      summary: 'Visita presencial en sucursal centro con Valeria Castro.',
      outcome: 'Quieren ampliar pedido pero están al 100% del límite',
      createdAt: new Date(now.getTime() - 3 * DAY),
    },
  ]);

  await Reminder.create([
    {
      client: nortena._id,
      assignedTo: vendedor1._id,
      createdBy: vendedor1._id,
      title: 'Confirmar transferencia de saldo vencido antes de cotizar',
      notes: 'Hablar con Ricardo Paz (tesorería)',
      dueAt: new Date(now.getTime() - 1 * DAY),
      priority: 'alta',
      status: 'pendiente',
    },
    {
      client: ferresur._id,
      assignedTo: vendedor1._id,
      createdBy: vendedor1._id,
      title: 'Llamar a Patricia por reposición semanal',
      notes: 'Verificar cupo disponible antes de cerrar monto',
      dueAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
      priority: 'alta',
      status: 'pendiente',
    },
    {
      client: roble._id,
      assignedTo: vendedor1._id,
      createdBy: vendedor1._id,
      title: 'Enviar presupuesto línea B por correo',
      notes: 'Cliente habilitado con buen margen disponible',
      dueAt: new Date(now.getTime() + 2 * DAY),
      priority: 'normal',
      status: 'pendiente',
    },
    {
      client: agro._id,
      assignedTo: vendedor1._id,
      createdBy: vendedor1._id,
      title: 'Seguimiento campaña otoño y vencimiento próximo',
      notes: 'Avisar vencimiento de V-0004',
      dueAt: new Date(now.getTime() + 4 * DAY),
      priority: 'normal',
      status: 'pendiente',
    },
  ]);

  console.log('Actividades y recordatorios iniciales creados.');
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
