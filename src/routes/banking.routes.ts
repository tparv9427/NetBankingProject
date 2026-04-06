import { Router, Request, Response } from 'express';
import { Account, LedgerEntry, User } from '../modules/models';
import { requireAuth, requireRole, AuthPayload } from '../middleware/auth';
import { deposit, withdraw, transfer, getBalance, centsToDisplay } from '../modules/ledger/ledger.service';

const router = Router();
router.use(requireAuth, requireRole('USER', 'MERCHANT'));

function getUser(req: Request): AuthPayload { return (req as any).user; }

/** GET /api/banking/dashboard — current user's account & balance */
router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const user = await User.findByPk(userId, { attributes: ['id', 'fullName', 'email', 'role', 'kycStatus'] });
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;

    const accounts = await Account.findAll({ where: { userId } });
    const accountsWithBalance = await Promise.all(accounts.map(async (acc) => {
      const balanceCents = await getBalance(acc.id);
      return { ...acc.toJSON(), balanceCents, balanceDisplay: centsToDisplay(balanceCents) };
    }));

    return res.json({ user, accounts: accountsWithBalance });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** GET /api/banking/transactions — transaction history */
router.get('/transactions', async (req: Request, res: Response) => {
  try {
    const { accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No account linked' }) as any;

    const entries = await LedgerEntry.findAll({
      where: { accountId, entryType: 'CREDIT' },  // Show only "real" rows, not contra
      order: [['createdAt', 'DESC']],
      limit: 50,
    });

    // Also show debits that are NOT contra entries
    const debits = await LedgerEntry.findAll({
      where: { accountId, entryType: 'DEBIT' },
      order: [['createdAt', 'DESC']],
      limit: 50,
    });

    const all = [...entries, ...debits]
      .filter(e => !e.description.startsWith('[CONTRA]'))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return res.json(all.map(e => ({
      id: e.id,
      ref: e.transactionRef,
      type: e.entryType,
      amount: centsToDisplay(e.amount),
      amountCents: e.amount,
      description: e.description,
      date: e.createdAt,
    })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** POST /api/banking/deposit */
router.post('/deposit', async (req: Request, res: Response) => {
  try {
    const { accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No account linked' }) as any;

    const amountCents = Math.round(parseFloat(req.body.amount) * 100);
    if (isNaN(amountCents) || amountCents <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    const result = await deposit(accountId, amountCents, req.body.description || 'Deposit');
    return res.json({ message: 'Deposit successful', balance: centsToDisplay(result.balance) });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/** POST /api/banking/withdraw */
router.post('/withdraw', async (req: Request, res: Response) => {
  try {
    const { accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No account linked' }) as any;

    const amountCents = Math.round(parseFloat(req.body.amount) * 100);
    if (isNaN(amountCents) || amountCents <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    const result = await withdraw(accountId, amountCents, req.body.description || 'Withdrawal');
    return res.json({ message: 'Withdrawal successful', balance: centsToDisplay(result.balance) });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/** POST /api/banking/transfer */
router.post('/transfer', async (req: Request, res: Response) => {
  try {
    const { accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No account linked' }) as any;

    const { toAccountNumber, amount, description } = req.body;
    const toAccount = await Account.findOne({ where: { accountNumber: toAccountNumber } });
    if (!toAccount) return res.status(404).json({ error: 'Destination account not found' }) as any;

    const amountCents = Math.round(parseFloat(amount) * 100);
    const result = await transfer(accountId, toAccount.id, amountCents, description || 'Transfer');
    return res.json({ message: 'Transfer successful', newBalance: centsToDisplay(result.fromBalance) });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/** GET /api/banking/profile — full profile for User Portal */
router.get('/profile', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const user = await User.findByPk(userId, {
      attributes: ['id', 'fullName', 'email', 'phone', 'role', 'kycStatus', 'kycNotes', 'createdAt'],
    });
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;

    const accounts = await Account.findAll({ where: { userId } });
    const accountsWithBalance = await Promise.all(accounts.map(async (acc) => {
      const balanceCents = await getBalance(acc.id);
      return { ...acc.toJSON(), balanceCents, balanceDisplay: centsToDisplay(balanceCents) };
    }));

    return res.json({ user, accounts: accountsWithBalance });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;

