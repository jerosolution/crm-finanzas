# CampoGestión — CRM Comercial y Control de Crédito

Sistema web de gestión de clientes, ventas, historial/recordatorios de seguimiento y módulo de finanzas conectado en tiempo real con límites de deuda y vencimientos de pago.

## Requisitos
- Node.js 20+
- MongoDB local o MongoDB Atlas

## Instalación rápida

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run seed
node src/seedActivities.js
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

## Usuarios de prueba (seed)
- **Gerencia (Admin):** `admin@empresa.com` / `admin123`
- **Finanzas:** `finanzas@empresa.com` / `finanzas123`
- **Vendedor:** `ventas@empresa.com` / `ventas123`
