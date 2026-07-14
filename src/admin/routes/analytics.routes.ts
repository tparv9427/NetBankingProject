import { Router, Request, Response } from 'express';
import { User, Account, LedgerEntry } from '../../modules/models';
import { requireAdmin } from '../middleware/auth';
import { centsToDisplay } from '../../modules/ledger/ledger.service';
import { Op } from 'sequelize';

const router = Router();
router.use(requireAdmin);

/** GET /admin-api/analytics — platform analytics data */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // User registrations in last 30 days
    const [newUsers30d, newMerchants30d, recentTx, totalVolume7d] = await Promise.all([
      User.count({ where: { role: 'USER', createdAt: { [Op.gte]: thirtyDaysAgo } } }),
      User.count({ where: { role: 'MERCHANT', createdAt: { [Op.gte]: thirtyDaysAgo } } }),
      LedgerEntry.findAll({
        where: {
          entryType: 'CREDIT',
          description: { [Op.notLike]: '[CONTRA]%' },
          createdAt: { [Op.gte]: sevenDaysAgo }
        },
        order: [['createdAt', 'DESC']],
        limit: 100
      }),
      LedgerEntry.sum('amount', {
        where: {
          entryType: 'CREDIT',
          description: { [Op.notLike]: '[CONTRA]%' },
          createdAt: { [Op.gte]: sevenDaysAgo }
        }
      }) as Promise<number>
    ]);

    // Build daily transaction chart data (last 7 days)
    const dailyData: Record<string, number> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      dailyData[d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })] = 0;
    }

    for (const tx of recentTx) {
      const label = new Date(tx.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      if (label in dailyData) {
        dailyData[label] = (dailyData[label] || 0) + tx.amount;
      }
    }

    const chartLabels = Object.keys(dailyData);
    const chartValues = Object.values(dailyData).map(v => parseFloat(centsToDisplay(v).replace(/[₹,]/g, '')));

    // Top accounts by balance
    const accounts = await Account.findAll({
      include: [{ model: User, as: 'owner', attributes: ['fullName', 'role'] }],
      limit: 5
    });

    const topAccounts = await Promise.all(accounts.map(async (a: any) => {
      const { getBalance: gb } = await import('../../modules/ledger/ledger.service');
      const bal = await gb(a.id);
      return { accountNumber: a.accountNumber, owner: a.owner?.fullName || '—', role: a.owner?.role, balanceDisplay: centsToDisplay(bal), balanceCents: bal };
    }));
    topAccounts.sort((a, b) => b.balanceCents - a.balanceCents);

    return res.json({
      newUsers30d,
      newMerchants30d,
      volume7dDisplay: centsToDisplay(totalVolume7d || 0),
      txCount7d: recentTx.length,
      chartLabels,
      chartValues,
      topAccounts,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
