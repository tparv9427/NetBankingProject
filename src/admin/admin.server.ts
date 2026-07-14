import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import sequelize from '../database';
import { User, Account, LedgerEntry } from '../modules/models';

import adminAuthRoutes from './routes/auth.routes';
import adminUserRoutes from './routes/users.routes';
import adminKycRoutes from './routes/kyc.routes';
import adminLedgerRoutes from './routes/ledger.routes';
import adminStatsRoutes from './routes/stats.routes';
import adminMerchantsRoutes from './routes/merchants.routes';
import adminAnalyticsRoutes from './routes/analytics.routes';
import adminNotificationsRoutes from './routes/notifications.routes';

const app = express();
const PORT = process.env.ADMIN_PORT || 8001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', '..', 'public', 'admin')));

// ── Admin API Endpoints ──────────────────────────────────────────────────
app.use('/admin-api/auth', adminAuthRoutes);
app.use('/admin-api/kyc', adminKycRoutes);
app.use('/admin-api/users', adminUserRoutes);
app.use('/admin-api/ledger', adminLedgerRoutes);
app.use('/admin-api/stats', adminStatsRoutes);
app.use('/admin-api/merchants', adminMerchantsRoutes);
app.use('/admin-api/analytics', adminAnalyticsRoutes);
app.use('/admin-api/notifications', adminNotificationsRoutes);

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', '..', 'public', 'admin', 'index.html'));
});

async function bootstrap() {
  await sequelize.authenticate();
  console.log('✅ Admin Portal connected to shared database');
  app.listen(PORT, () => {
    console.log(`🛡️  Admin Portal running → http://localhost:${PORT}`);
  });
}

bootstrap().catch(console.error);
