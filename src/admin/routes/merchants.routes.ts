import { Router, Request, Response } from 'express';
import { User, Account } from '../../modules/models';
import { requireAdmin } from '../middleware/auth';
import { getBalance, centsToDisplay, deposit, withdraw } from '../../modules/ledger/ledger.service';

const router = Router();
router.use(requireAdmin);

/** GET /admin-api/merchants — all merchant accounts with stats */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const merchants = await User.findAll({
      where: { role: 'MERCHANT' },
      attributes: ['id', 'fullName', 'email', 'phone', 'kycStatus', 'createdAt'],
      order: [['createdAt', 'DESC']],
    });

    const result = await Promise.all(merchants.map(async (m) => {
      const account = await Account.findOne({ where: { userId: m.id } });
      const balance = account ? await getBalance(account.id) : 0;
      return {
        ...m.toJSON(),
        account: account ? {
          id: account.id,
          accountNumber: account.accountNumber,
          status: account.status,
          balanceDisplay: centsToDisplay(balance),
          balanceCents: balance,
        } : null,
      };
    }));

    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** PATCH /admin-api/merchants/:accountId/freeze */
router.patch('/:accountId/freeze', async (req: Request, res: Response) => {
  try {
    const account = await Account.findByPk(req.params.accountId);
    if (!account) return res.status(404).json({ error: 'Account not found' }) as any;
    account.status = account.status === 'FROZEN' ? 'ACTIVE' : 'FROZEN';
    await account.save();
    return res.json({ message: `Account ${account.status.toLowerCase()}`, status: account.status });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/** POST /admin-api/merchants/:accountId/adjust — manual balance adjustment */
router.post('/:accountId/adjust', async (req: Request, res: Response) => {
  try {
    const account = await Account.findByPk(req.params.accountId);
    if (!account) return res.status(404).json({ error: 'Account not found' }) as any;

    const { type, amount, reason } = req.body;
    if (!type || !amount || !reason) return res.status(400).json({ error: 'type, amount, and reason required' }) as any;

    const amountCents = Math.round(parseFloat(amount) * 100);
    if (amountCents <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    const description = `[ADMIN] ${reason}`;
    if (type === 'CREDIT') {
      await deposit(account.id, amountCents, description);
    } else if (type === 'DEBIT') {
      await withdraw(account.id, amountCents, description);
    } else {
      return res.status(400).json({ error: 'type must be CREDIT or DEBIT' }) as any;
    }

    const newBalance = await getBalance(account.id);
    return res.json({ message: 'Adjustment applied', newBalance: centsToDisplay(newBalance) });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

export default router;
