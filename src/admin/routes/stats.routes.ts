import { Router, Request, Response } from 'express';
import { User, Account, LedgerEntry } from '../../modules/models';
import { requireAdmin } from '../middleware/auth';
import { getBalance, centsToDisplay } from '../../modules/ledger/ledger.service';
import { Op } from 'sequelize';

const router = Router();
router.use(requireAdmin);

/** GET /admin-api/stats */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const [totalUsers, pendingKyc, approvedKyc, rejectedKyc, totalAccounts, totalTx] = await Promise.all([
      User.count({ where: { role: ['USER', 'MERCHANT'] } }),
      User.count({ where: { kycStatus: 'PENDING' } }),
      User.count({ where: { kycStatus: 'APPROVED' } }),
      User.count({ where: { kycStatus: 'REJECTED' } }),
      Account.count(),
      LedgerEntry.count({ where: { description: { [Op.notLike]: '[CONTRA]%' } } }),
    ]);

    // Compute total deposits (all CREDIT entries that are not contra)
    const creditSum = await LedgerEntry.sum('amount', {
      where: { entryType: 'CREDIT', description: { [Op.notLike]: '[CONTRA]%' } },
    }) as number;

    return res.json({
      totalUsers,
      pendingKyc,
      approvedKyc,
      rejectedKyc,
      totalAccounts,
      totalTransactions: totalTx,
      totalVolumeDisplay: centsToDisplay(creditSum || 0),
      totalVolumeCents: creditSum || 0,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
