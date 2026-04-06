import { Router, Request, Response } from 'express';
import { LedgerEntry, Account, User } from '../../modules/models';
import { requireAdmin } from '../middleware/auth';
import { centsToDisplay } from '../../modules/ledger/ledger.service';
import { Op } from 'sequelize';

const router = Router();
router.use(requireAdmin);

/** GET /admin-api/ledger — all real transactions (no contra rows) */
router.get('/', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const offset = parseInt(req.query.offset as string) || 0;

    const entries = await LedgerEntry.findAndCountAll({
      where: { description: { [Op.notLike]: '[CONTRA]%' } },
      order: [['createdAt', 'DESC']],
      include: [{ model: Account, as: 'account', include: [{ model: User, as: 'owner', attributes: ['fullName', 'email'] }] }],
      limit,
      offset,
    });

    return res.json({
      total: entries.count,
      entries: entries.rows.map(e => ({
        id: e.id,
        ref: e.transactionRef,
        type: e.entryType,
        amount: centsToDisplay(e.amount),
        amountCents: e.amount,
        description: e.description,
        date: e.createdAt,
        account: {
          accountNumber: (e as any).account?.accountNumber,
          owner: (e as any).account?.owner,
        },
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
