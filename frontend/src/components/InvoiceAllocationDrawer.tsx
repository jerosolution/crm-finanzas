import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Square, X } from 'lucide-react';
import { formatDate, formatMoney } from '../api/client';

export interface InvoiceAllocation {
  saleId: string;
  number: string;
  owed: number;
  applied: number;
  partial: boolean;
}

export function computeAllocations(
  invoices: any[],
  selectedIds: string[],
  paymentAmount: number
): {
  allocations: InvoiceAllocation[];
  totalAssigned: number;
  remainingAmount: number;
  byId: Record<string, InvoiceAllocation>;
} {
  const mapById = new Map<string, any>();
  for (const inv of invoices) {
    mapById.set(String(inv._id), inv);
  }

  const hasBudget = Number.isFinite(paymentAmount) && paymentAmount > 0;
  let budgetLeft = hasBudget ? paymentAmount : Number.POSITIVE_INFINITY;
  const allocations: InvoiceAllocation[] = [];
  const byId: Record<string, InvoiceAllocation> = {};

  for (const id of selectedIds) {
    const inv = mapById.get(id);
    if (!inv) continue;
    const owed = Math.max(0, Number(inv.total || 0) - Number(inv.paidAmount || 0));
    if (owed <= 0) continue;
    if (hasBudget && budgetLeft <= 0) continue;

    const applied = hasBudget ? Math.min(owed, budgetLeft) : owed;
    if (applied <= 0) continue;

    const item: InvoiceAllocation = {
      saleId: id,
      number: inv.number,
      owed,
      applied,
      partial: applied < owed,
    };
    allocations.push(item);
    byId[id] = item;
    if (hasBudget) {
      budgetLeft = Math.max(0, budgetLeft - applied);
    }
  }

  const totalAssigned = allocations.reduce((acc, a) => acc + a.applied, 0);
  const remainingAmount = hasBudget ? Math.max(0, paymentAmount - totalAssigned) : 0;
  return { allocations, totalAssigned, remainingAmount, byId };
}

interface Props {
  open: boolean;
  clientName?: string;
  invoices: any[];
  paymentAmount: number;
  selectedIds: string[];
  onApply: (selectedIds: string[], suggestedAmount?: number) => void;
  onClose: () => void;
}

export function InvoiceAllocationDrawer({
  open,
  clientName,
  invoices,
  paymentAmount,
  selectedIds,
  onApply,
  onClose,
}: Props) {
  const [draftIds, setDraftIds] = useState<string[]>(selectedIds);

  useEffect(() => {
    if (open) {
      setDraftIds(selectedIds);
    }
  }, [open, selectedIds]);

  const hasBudget = Number.isFinite(paymentAmount) && paymentAmount > 0;

  const { allocations, totalAssigned, remainingAmount, byId } = useMemo(
    () => computeAllocations(invoices, draftIds, paymentAmount),
    [invoices, draftIds, paymentAmount]
  );

  if (!open) return null;

  const toggleInvoice = (id: string) => {
    if (draftIds.includes(id)) {
      setDraftIds((prev) => prev.filter((x) => x !== id));
    } else {
      if (hasBudget && remainingAmount <= 0) return;
      setDraftIds((prev) => [...prev, id]);
    }
  };

  const handleConfirm = () => {
    const validIds = allocations.map((a) => a.saleId);
    onApply(validIds, !hasBudget && totalAssigned > 0 ? totalAssigned : undefined);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.35)',
        zIndex: 1200,
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 460,
          height: '100%',
          background: '#FFFFFF',
          borderLeft: '1px solid var(--border)',
          boxShadow: '-8px 0 28px rgba(15, 23, 42, 0.14)',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Seleccionar facturas a imputar
            </h3>
            {clientName && (
              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                {clientName} · {invoices.length} pendiente{invoices.length === 1 ? '' : 's'}
              </div>
            )}
          </div>
          <button type="button" className="btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            padding: '12px 20px',
            background: 'var(--surface-subtle)',
            borderBottom: '1px solid var(--border)',
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 8,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>Monto recibido</div>
            <div className="num" style={{ fontSize: 15, fontWeight: 700 }}>
              {hasBudget ? formatMoney(paymentAmount) : 'Sin definir'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>Asignado</div>
            <div className="num" style={{ fontSize: 15, fontWeight: 700, color: 'var(--green)' }}>
              {formatMoney(totalAssigned)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>Por asignar</div>
            <div
              className="num"
              style={{
                fontSize: 15,
                fontWeight: 700,
                color: hasBudget && remainingAmount === 0 ? 'var(--green)' : 'var(--ink)',
              }}
            >
              {hasBudget ? formatMoney(remainingAmount) : '—'}
            </div>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!hasBudget && (
            <div
              style={{
                fontSize: 12,
                color: 'var(--ink-secondary)',
                background: 'var(--green-soft)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '8px 10px',
              }}
            >
              Podés tildar las facturas y al aplicar se completará automáticamente el{' '}
              <strong>Monto recibido</strong>, o cargar el monto primero para distribuirlo hasta su
              límite.
            </div>
          )}

          {hasBudget && remainingAmount === 0 && allocations.length > 0 && (
            <div
              style={{
                fontSize: 12,
                color: 'var(--green)',
                background: 'var(--green-soft)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '8px 10px',
                fontWeight: 600,
              }}
            >
              Monto recibido cubierto al 100%. Destildá una factura si querés elegir otra.
            </div>
          )}

          {invoices.length === 0 ? (
            <div className="empty-state">Este cliente no tiene facturas pendientes.</div>
          ) : (
            invoices.map((inv) => {
              const id = String(inv._id);
              const owed = Math.max(0, Number(inv.total || 0) - Number(inv.paidAmount || 0));
              const alloc = byId[id];
              const isSelected = Boolean(alloc);
              const isDisabled = !isSelected && hasBudget && remainingAmount <= 0;

              return (
                <button
                  key={id}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => toggleInvoice(id)}
                  style={{
                    textAlign: 'left',
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: 8,
                    border: `1.5px solid ${isSelected ? 'var(--green)' : 'var(--border)'}`,
                    background: isSelected ? 'var(--green-soft)' : '#FFFFFF',
                    opacity: isDisabled ? 0.5 : 1,
                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                  }}
                >
                  <div style={{ marginTop: 2, color: isSelected ? 'var(--green)' : 'var(--ink-muted)' }}>
                    {isSelected ? <CheckSquare size={18} /> : <Square size={18} />}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span className="num" style={{ fontWeight: 700, color: 'var(--ink)' }}>
                        Factura {inv.number}
                      </span>
                      <span className="num" style={{ fontWeight: 700, color: 'var(--ink)' }}>
                        Saldo: {formatMoney(owed)}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                      Emisión {formatDate(inv.issueDate)} · Vence {formatDate(inv.dueDate)}
                    </div>
                    {alloc && (
                      <div
                        style={{
                          marginTop: 6,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          fontSize: 12,
                        }}
                      >
                        <span className={`badge ${alloc.partial ? 'badge-amber' : 'badge-green'}`}>
                          {alloc.partial ? 'Pago parcial' : 'Cancelación total'}
                        </span>
                        <span className="num" style={{ fontWeight: 700, color: 'var(--green)' }}>
                          Imputa: {formatMoney(alloc.applied)}
                          {alloc.partial ? ` (resta ${formatMoney(owed - alloc.applied)})` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setDraftIds([])}
            disabled={draftIds.length === 0}
          >
            Limpiar ({allocations.length})
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={handleConfirm}>
              Aplicar selección ({allocations.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
