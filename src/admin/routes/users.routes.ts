import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { User, Account } from '../../modules/models';
import { requireAdmin } from '../middleware/auth';
import { getBalance, centsToDisplay } from '../../modules/ledger/ledger.service';

const router = Router();
router.use(requireAdmin);

/** GET /admin-api/users */
router.get('/', async (_req: Request, res: Response) => {
  const users = await User.findAll({
    include: [{ model: Account, as: 'accounts' }],
    order: [['createdAt', 'DESC']],
  });

  const result = await Promise.all(users.map(async (u) => {
    const accounts = (u as any).accounts || [];
    const accountsWithBalance = await Promise.all(accounts.map(async (acc: Account) => {
      const balanceCents = await getBalance(acc.id);
      return { ...acc.toJSON(), balanceCents, balanceDisplay: centsToDisplay(balanceCents) };
    }));
    const plain = u.toJSON();
    delete (plain as any).passwordHash;
    return { ...plain, accounts: accountsWithBalance };
  }));

  return res.json(result);
});

/** GET /admin-api/users/:id */
router.get('/:id', async (req: Request, res: Response) => {
  const user = await User.findByPk(req.params.id, {
    include: [{ model: Account, as: 'accounts' }],
  });
  if (!user) return res.status(404).json({ error: 'User not found' }) as any;

  const accounts = (user as any).accounts || [];
  const accountsWithBalance = await Promise.all(accounts.map(async (acc: Account) => {
    const balanceCents = await getBalance(acc.id);
    return { ...acc.toJSON(), balanceCents, balanceDisplay: centsToDisplay(balanceCents) };
  }));

  const plain = user.toJSON();
  delete (plain as any).passwordHash;
  return res.json({ ...plain, accounts: accountsWithBalance });
});

/** PATCH /admin-api/users/:id/freeze-account */
router.patch('/:id/freeze-account', async (req: Request, res: Response) => {
  try {
    const account = await Account.findOne({ where: { userId: req.params.id } });
    if (!account) return res.status(404).json({ error: 'Account not found' }) as any;
    await account.update({ status: 'FROZEN' });
    return res.json({ message: 'Account frozen successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** PATCH /admin-api/users/:id/unfreeze-account */
router.patch('/:id/unfreeze-account', async (req: Request, res: Response) => {
  try {
    const account = await Account.findOne({ where: { userId: req.params.id } });
    if (!account) return res.status(404).json({ error: 'Account not found' }) as any;
    await account.update({ status: 'ACTIVE' });
    return res.json({ message: 'Account unfrozen successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
