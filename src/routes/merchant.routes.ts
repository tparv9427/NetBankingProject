import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { Op } from 'sequelize';
import { requireAuth, requireRole, AuthPayload } from '../middleware/auth';
import { MerchantProfile, PaymentLink } from '../modules/merchant/merchant.models';
import { User, Account, LedgerEntry } from '../modules/models';
import { getBalance, transfer, centsToDisplay } from '../modules/ledger/ledger.service';

const router = Router();
router.use(requireAuth, requireRole('MERCHANT'));

function getUser(req: Request): AuthPayload { return (req as any).user; }

function generateApiKey(): string {
  return `tpmp_${crypto.randomBytes(24).toString('hex')}`;
}

function generateLinkCode(): string {
  return crypto.randomBytes(6).toString('hex').toUpperCase();
}

// ─── GET /api/merchant/profile ─────────────────────────────────────────────
router.get('/profile', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const user = await User.findByPk(userId, { attributes: ['id', 'fullName', 'email', 'phone', 'role', 'kycStatus'] });
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;

    const account = await Account.findOne({ where: { userId, type: 'MERCHANT', status: 'ACTIVE' } });
    let merchantProfile = await MerchantProfile.findOne({ where: { userId } });

    // Auto-create a merchant profile if one doesn't exist yet
    if (!merchantProfile && account) {
      merchantProfile = await MerchantProfile.create({
        userId,
        businessName: user.fullName + "'s Business",
        businessCategory: 'OTHER',
        apiKey: generateApiKey(),
        status: 'ACTIVE',
      });
    }

    const balanceCents = account ? await getBalance(account.id) : 0;

    return res.json({
      user,
      account: account ? {
        ...account.toJSON(),
        balanceCents,
        balanceDisplay: centsToDisplay(balanceCents),
      } : null,
      merchantProfile,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── PATCH /api/merchant/profile ───────────────────────────────────────────
router.patch('/profile', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const { businessName, businessCategory, gstNumber, businessAddress, webhookUrl, settlementDelay } = req.body;

    let profile = await MerchantProfile.findOne({ where: { userId } });
    if (!profile) return res.status(404).json({ error: 'Merchant profile not found. Please refresh.' }) as any;

    await profile.update({
      ...(businessName && { businessName }),
      ...(businessCategory && { businessCategory }),
      ...(gstNumber !== undefined && { gstNumber }),
      ...(businessAddress !== undefined && { businessAddress }),
      ...(webhookUrl !== undefined && { webhookUrl }),
      ...(settlementDelay !== undefined && { settlementDelay: Number(settlementDelay) }),
    });

    return res.json({ message: 'Profile updated', profile });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/merchant/regen-api-key ─────────────────────────────────────
router.post('/regen-api-key', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const profile = await MerchantProfile.findOne({ where: { userId } });
    if (!profile) return res.status(404).json({ error: 'Profile not found' }) as any;

    const newKey = generateApiKey();
    await profile.update({ apiKey: newKey });

    return res.json({ message: 'API key regenerated', apiKey: newKey });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/merchant/stats ───────────────────────────────────────────────
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const profile = await MerchantProfile.findOne({ where: { userId } });
    if (!profile) return res.status(404).json({ error: 'Profile not found' }) as any;

    const account = await Account.findOne({ where: { userId, type: 'MERCHANT', status: 'ACTIVE' } });
    const balanceCents = account ? await getBalance(account.id) : 0;

    // Payment link stats
    const totalLinks = await PaymentLink.count({ where: { merchantId: profile.id } });
    const activeLinks = await PaymentLink.count({ where: { merchantId: profile.id, status: 'ACTIVE' } });
    const paidLinks = await PaymentLink.count({ where: { merchantId: profile.id, status: 'PAID' } });

    // Total revenue from paid links
    const paidLinksList = await PaymentLink.findAll({ where: { merchantId: profile.id, status: 'PAID' } });
    const totalRevenueCents = paidLinksList.reduce((sum, l) => sum + l.amountCents, 0);

    // Recent 30-day revenue
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentPaid = await PaymentLink.findAll({
      where: { merchantId: profile.id, status: 'PAID', paidAt: { [Op.gte]: thirtyDaysAgo } },
    });
    const monthlyRevenueCents = recentPaid.reduce((sum, l) => sum + l.amountCents, 0);

    // Incoming transfers from ledger
    const incomingCount = account
      ? await LedgerEntry.count({
          where: {
            accountId: account.id,
            entryType: 'CREDIT',
            description: { [Op.notLike]: '[CONTRA]%' },
          },
        })
      : 0;

    return res.json({
      balanceCents,
      balanceDisplay: centsToDisplay(balanceCents),
      totalLinks,
      activeLinks,
      paidLinks,
      totalRevenueCents,
      totalRevenueDisplay: centsToDisplay(totalRevenueCents),
      monthlyRevenueCents,
      monthlyRevenueDisplay: centsToDisplay(monthlyRevenueCents),
      incomingCount,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/merchant/transactions ────────────────────────────────────────
router.get('/transactions', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const account = await Account.findOne({ where: { userId, type: 'MERCHANT', status: 'ACTIVE' } });
    if (!account) return res.json([]) as any;

    const entries = await LedgerEntry.findAll({
      where: {
        accountId: account.id,
        description: { [Op.notLike]: '[CONTRA]%' },
      },
      order: [['createdAt', 'DESC']],
      limit: 100,
    });

    return res.json(entries.map(e => ({
      id: e.id,
      ref: e.transactionRef,
      type: e.entryType,
      amount: centsToDisplay(e.amount),
      amountCents: e.amount,
      description: e.description,
      balanceAfter: centsToDisplay(e.balanceAfter),
      date: e.createdAt,
    })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/merchant/payment-links ──────────────────────────────────────
router.post('/payment-links', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const profile = await MerchantProfile.findOne({ where: { userId } });
    if (!profile) return res.status(404).json({ error: 'Merchant profile not found' }) as any;
    if (profile.status === 'SUSPENDED') return res.status(403).json({ error: 'Merchant account is suspended' }) as any;

    const { title, description, amount, expiresInHours } = req.body;
    if (!title || !amount) return res.status(400).json({ error: 'Title and amount are required' }) as any;

    const amountCents = Math.round(parseFloat(amount) * 100);
    if (isNaN(amountCents) || amountCents <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    const expiresAt = expiresInHours
      ? new Date(Date.now() + Number(expiresInHours) * 3600 * 1000)
      : null;

    const link = await PaymentLink.create({
      merchantId: profile.id,
      title,
      description: description || null,
      amountCents,
      currency: 'INR',
      status: 'ACTIVE',
      linkCode: generateLinkCode(),
      expiresAt,
    });

    return res.status(201).json({
      message: 'Payment link created',
      link: {
        id: link.id,
        linkCode: link.linkCode,
        title: link.title,
        amountDisplay: centsToDisplay(link.amountCents),
        amountCents: link.amountCents,
        status: link.status,
        expiresAt: link.expiresAt,
        createdAt: link.createdAt,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/merchant/payment-links ───────────────────────────────────────
router.get('/payment-links', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const profile = await MerchantProfile.findOne({ where: { userId } });
    if (!profile) return res.json([]) as any;

    // Auto-expire links
    await PaymentLink.update(
      { status: 'EXPIRED' },
      { where: { merchantId: profile.id, status: 'ACTIVE', expiresAt: { [Op.lt]: new Date() } } },
    );

    const links = await PaymentLink.findAll({
      where: { merchantId: profile.id },
      include: [{ model: User, as: 'paidBy', attributes: ['id', 'fullName', 'email'] }],
      order: [['createdAt', 'DESC']],
    });

    return res.json(links.map(l => ({
      id: l.id,
      linkCode: l.linkCode,
      title: l.title,
      description: l.description,
      amountDisplay: centsToDisplay(l.amountCents),
      amountCents: l.amountCents,
      status: l.status,
      paidBy: (l as any).paidBy || null,
      paidAt: l.paidAt,
      expiresAt: l.expiresAt,
      createdAt: l.createdAt,
    })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── DELETE /api/merchant/payment-links/:id ─────────────────────────────────
router.delete('/payment-links/:id', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const profile = await MerchantProfile.findOne({ where: { userId } });
    if (!profile) return res.status(404).json({ error: 'Profile not found' }) as any;

    const link = await PaymentLink.findOne({ where: { id: req.params.id, merchantId: profile.id } });
    if (!link) return res.status(404).json({ error: 'Payment link not found' }) as any;
    if (link.status === 'PAID') return res.status(409).json({ error: 'Cannot cancel a paid link' }) as any;

    await link.update({ status: 'CANCELLED' });
    return res.json({ message: 'Payment link cancelled' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/merchant/withdraw ────────────────────────────────────────────
// Merchant withdraws from their MERCHANT account to any destination
router.post('/withdraw', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const account = await Account.findOne({ where: { userId, type: 'MERCHANT', status: 'ACTIVE' } });
    if (!account) return res.status(400).json({ error: 'No active merchant account found' }) as any;

    const { amount, toAccountNumber, description } = req.body;
    const amountCents = Math.round(parseFloat(amount) * 100);
    if (isNaN(amountCents) || amountCents <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    const fromBalance = await getBalance(account.id);
    if (fromBalance < amountCents) return res.status(400).json({ error: 'Insufficient balance' }) as any;

    if (toAccountNumber) {
      // Transfer to another account
      const toAccount = await Account.findOne({ where: { accountNumber: toAccountNumber } });
      if (!toAccount) return res.status(404).json({ error: 'Destination account not found' }) as any;

      const result = await transfer(account.id, toAccount.id, amountCents, description || 'Merchant Payout');
      return res.json({
        message: 'Payout successful',
        amountDisplay: centsToDisplay(amountCents),
        newBalance: centsToDisplay(result.fromBalance),
      });
    }

    return res.status(400).json({ error: 'Destination account number is required' });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ─── POST /api/merchant/change-password ───────────────────────────────────────
import bcrypt from 'bcryptjs';
router.post('/change-password', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Current and new password are required' }) as any;
    if (newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' }) as any;

    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Incorrect current password' }) as any;

    const newHash = await bcrypt.hash(newPassword, 10);
    await user.update({ passwordHash: newHash });

    return res.json({ message: 'Password updated successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/merchant/refund ──────────────────────────────────────────────
router.post('/refund', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const account = await Account.findOne({ where: { userId, type: 'MERCHANT', status: 'ACTIVE' } });
    if (!account) return res.status(400).json({ error: 'No active merchant account found' }) as any;

    const { amount, toAccountNumber, description } = req.body;
    const amountCents = Math.round(parseFloat(amount) * 100);
    if (isNaN(amountCents) || amountCents <= 0) return res.status(400).json({ error: 'Invalid refund amount' }) as any;

    const fromBalance = await getBalance(account.id);
    if (fromBalance < amountCents) return res.status(400).json({ error: 'Insufficient merchant balance to process refund' }) as any;

    if (!toAccountNumber) return res.status(400).json({ error: 'Destination account number is required' }) as any;

    const toAccount = await Account.findOne({ where: { accountNumber: toAccountNumber } });
    if (!toAccount) return res.status(404).json({ error: 'Customer account not found' }) as any;

    const result = await transfer(account.id, toAccount.id, amountCents, description || 'Merchant Refund');
    return res.json({
      message: 'Refund successful',
      amountDisplay: centsToDisplay(amountCents),
      newBalance: centsToDisplay(result.fromBalance),
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

export default router;
