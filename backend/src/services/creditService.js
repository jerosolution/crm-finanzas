import { Sale } from '../models/Sale.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Calcula en tiempo real la situación crediticia de un cliente
 * a partir de sus ventas aprobadas (con saldo pendiente) y su límite de deuda.
 */
export function evaluateClientCredit(client, salesForClient, now = new Date()) {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const in7Days = new Date(startOfToday.getTime() + 7 * MS_PER_DAY);

  let totalDebt = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  let upcomingAmount = 0;
  let upcomingCount = 0;
  let pendingApprovalCount = 0;
  let nextDueDate = null;

  for (const s of salesForClient) {
    if (s.status === 'pendiente_aprobacion') {
      pendingApprovalCount += 1;
      continue;
    }
    if (s.status !== 'aprobada') continue;

    const remaining = Math.max(0, Number(s.total) - Number(s.paidAmount || 0));
    if (remaining <= 0) continue;

    totalDebt += remaining;
    const due = new Date(s.dueDate);
    if (!nextDueDate || due < nextDueDate) {
      nextDueDate = due;
    }

    if (due < startOfToday) {
      overdueAmount += remaining;
      overdueCount += 1;
    } else if (due <= in7Days) {
      upcomingAmount += remaining;
      upcomingCount += 1;
    }
  }

  const creditLimit = Number(client.creditLimit || 0);
  const availableCredit = Math.max(0, creditLimit - totalDebt);
  const utilizationPct =
    creditLimit > 0 ? Math.round((totalDebt / creditLimit) * 100) : totalDebt > 0 ? 100 : 0;

  const reasons = [];
  let status = 'habilitado';
  let canSell = true;

  if (client.creditStatusOverride === 'bloqueado') {
    status = 'bloqueado';
    canSell = false;
    reasons.push(
      client.creditNotes
        ? `Bloqueado por Finanzas: ${client.creditNotes}`
        : 'Bloqueado manualmente por Finanzas'
    );
  } else if (client.creditStatusOverride === 'habilitado') {
    status = 'habilitado';
    canSell = true;
    reasons.push(
      client.creditNotes
        ? `Habilitado con excepción: ${client.creditNotes}`
        : 'Habilitado por excepción de Finanzas'
    );
  } else {
    // Reglas automáticas
    if (overdueCount > 0) {
      status = 'bloqueado';
      canSell = false;
      reasons.push(
        `Tiene ${overdueCount} comprobante(s) vencido(s) por $${overdueAmount.toLocaleString('es-AR')}`
      );
    }
    if (creditLimit <= 0) {
      status = 'bloqueado';
      canSell = false;
      reasons.push('Sin límite de crédito asignado por Finanzas');
    } else if (totalDebt >= creditLimit) {
      status = 'bloqueado';
      canSell = false;
      reasons.push('Alcanzó o superó el límite de deuda permitido');
    }

    if (canSell) {
      if (utilizationPct >= 80) {
        status = 'alerta';
        reasons.push(`Utilizó el ${utilizationPct}% de su límite de crédito`);
      }
      if (upcomingCount > 0) {
        status = 'alerta';
        reasons.push(
          `Tiene ${upcomingCount} vencimiento(s) en los próximos 7 días ($${upcomingAmount.toLocaleString('es-AR')})`
        );
      }
    }
  }

  return {
    creditLimit,
    totalDebt,
    availableCredit,
    utilizationPct,
    overdueAmount,
    overdueCount,
    upcomingAmount,
    upcomingCount,
    pendingApprovalCount,
    nextDueDate,
    status, // 'habilitado' | 'alerta' | 'bloqueado'
    canSell,
    reasons,
    override: client.creditStatusOverride || 'auto',
  };
}

export async function getClientCreditSummary(client) {
  const sales = await Sale.find({
    client: client._id,
    status: { $in: ['aprobada', 'pendiente_aprobacion'] },
  }).lean();
  return evaluateClientCredit(client, sales);
}

export async function enrichClientsWithCredit(clients) {
  const ids = clients.map((c) => c._id);
  const allSales = await Sale.find({
    client: { $in: ids },
    status: { $in: ['aprobada', 'pendiente_aprobacion'] },
  }).lean();

  const byClient = new Map();
  for (const s of allSales) {
    const key = String(s.client);
    if (!byClient.has(key)) byClient.set(key, []);
    byClient.get(key).push(s);
  }

  return clients.map((c) => ({
    ...c,
    credit: evaluateClientCredit(c, byClient.get(String(c._id)) || []),
  }));
}
