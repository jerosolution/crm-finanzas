export function CreditBadge({ status }: { status: 'habilitado' | 'alerta' | 'bloqueado' }) {
  if (status === 'habilitado') {
    return (
      <span className="badge badge-green">
        <span className="badge-dot" />
        Habilitado
      </span>
    );
  }
  if (status === 'alerta') {
    return (
      <span className="badge badge-amber">
        <span className="badge-dot" />
        En alerta
      </span>
    );
  }
  return (
    <span className="badge badge-red">
      <span className="badge-dot" />
      Bloqueado
    </span>
  );
}

export function CreditBar({ pct, status }: { pct: number; status: string }) {
  const clamped = Math.min(100, Math.max(0, pct));
  const color = status === 'bloqueado' ? 'red' : status === 'alerta' ? 'amber' : 'green';
  return (
    <div className="credit-bar">
      <div className={`credit-bar-fill ${color}`} style={{ width: `${clamped}%` }} />
    </div>
  );
}
