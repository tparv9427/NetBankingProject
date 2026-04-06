import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import sequelize from './database';
import { User, Account, LedgerEntry } from './modules/models';
// Import merchant models so they are registered with sequelize before sync
import './modules/merchant/merchant.models';

import authRoutes from './routes/auth.routes';
import adminRoutes from './routes/admin.routes';
import bankingRoutes from './routes/banking.routes';
import merchantRoutes from './routes/merchant.routes';
import payRoutes from './routes/pay.routes';

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ─────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ─── API Routes ─────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/banking', bankingRoutes);
app.use('/api/merchant', merchantRoutes);
app.use('/api/pay', payRoutes);

// ─── Portal Routes ──────────────────────────────────────────────────────────
// Merchant portal is a separate SPA at /merchant
app.get('/merchant', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'merchant.html'));
});
app.get('/merchant.html', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'merchant.html'));
});
app.get('/pay/*', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'pay.html'));
});

// User portal is a separate SPA at /user-portal
app.get('/user-portal', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'user-portal.html'));
});
app.get('/user-portal.html', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'user-portal.html'));
});

// ─── SPA Fallback ───────────────────────────────────────────────────────────
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ─── Boot ────────────────────────────────────────────────────────────────────
async function bootstrap() {
  await sequelize.sync({ alter: true });
  console.log('✅ Database synced (including merchant tables)');

  app.listen(PORT, () => {
    console.log(`🏦 TPBanking running → http://localhost:${PORT}`);
    console.log(`   Banking Portal:  http://localhost:${PORT}/`);
    console.log(`   Merchant Portal: http://localhost:${PORT}/merchant`);
    console.log(`   Admin: admin@tpbanking.com / admin123`);
  });
}

bootstrap().catch(console.error);
