import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { AuthPayload } from '../middleware/auth';
import { PaymentLink, MerchantProfile } from '../modules/merchant/merchant.models';
import { Account } from '../modules/models';
import { getBalance, transfer, centsToDisplay } from '../modules/ledger/ledger.service';

// Public/semi-public routes for paying payment links
// These allow any authenticated user (USER or MERCHANT) to pay a link
const router = Router();

function getUser(req: Request): AuthPayload { return (req as any).user; }

/** GET /api/pay/:code — Fetch payment link details (public, no auth needed) */
router.get('/:code', async (req: Request, res: Response) => {
  try {
    const link = await PaymentLink.findOne({
      where: { linkCode: req.params.code },
      include: [{ model: MerchantProfile, as: 'merchant', attributes: ['businessName', 'businessCategory'] }],
    });
    if (!link) return res.status(404).json({ error: 'Payment link not found' }) as any;

    // Auto-expire
    if (link.status === 'ACTIVE' && link.expiresAt && new Date() > link.expiresAt) {
      await link.update({ status: 'EXPIRED' });
    }

    const merchant = (link as any).merchant;
    return res.json({
      linkCode: link.linkCode,
      title: link.title,
      description: link.description,
      amountDisplay: centsToDisplay(link.amountCents),
      amountCents: link.amountCents,
      currency: link.currency,
      status: link.status,
      businessName: merchant?.businessName || 'Merchant',
      businessCategory: merchant?.businessCategory || 'OTHER',
      expiresAt: link.expiresAt,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** POST /api/pay/:code/pay — Authenticated user pays a payment link */
router.post('/:code/pay', requireAuth, async (req: Request, res: Response) => {
  try {
    const { userId, accountId } = getUser(req);

    const link = await PaymentLink.findOne({
      where: { linkCode: req.params.code },
      include: [{ model: MerchantProfile, as: 'merchant' }],
    });
    if (!link) return res.status(404).json({ error: 'Payment link not found' }) as any;
    if (link.status !== 'ACTIVE') return res.status(409).json({ error: `Payment link is ${link.status.toLowerCase()}` }) as any;
    if (link.expiresAt && new Date() > link.expiresAt) {
      await link.update({ status: 'EXPIRED' });
      return res.status(409).json({ error: 'Payment link has expired' }) as any;
    }

    if (!accountId) return res.status(400).json({ error: 'No active bank account found for your profile' }) as any;

    const payerBalance = await getBalance(accountId);
    if (payerBalance < link.amountCents) {
      return res.status(400).json({ error: `Insufficient balance. You need ${centsToDisplay(link.amountCents)} but have ${centsToDisplay(payerBalance)}` }) as any;
    }

    // Get merchant's account
    const merchant = (link as any).merchant as MerchantProfile;
    const merchantAccount = await Account.findOne({ where: { userId: merchant.userId, type: 'MERCHANT', status: 'ACTIVE' } });
    if (!merchantAccount) return res.status(500).json({ error: 'Merchant account unavailable' }) as any;

    // Transfer via ledger
    await transfer(
      accountId,
      merchantAccount.id,
      link.amountCents,
      `Payment to ${merchant.businessName} — ${link.title}`,
    );

    // Mark link as paid
    await link.update({ status: 'PAID', paidByUserId: userId, paidAt: new Date() });

    const newBalance = await getBalance(accountId);

    return res.json({
      message: 'Payment successful',
      amountPaid: centsToDisplay(link.amountCents),
      newBalance: centsToDisplay(newBalance),
      merchantName: merchant.businessName,
      linkTitle: link.title,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

export default router;
