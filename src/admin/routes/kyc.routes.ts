import { Router, Request, Response } from 'express';
import { User, Account } from '../../modules/models';
import { requireAdmin } from '../middleware/auth';
import { getBalance } from '../../modules/ledger/ledger.service';

const router = Router();
router.use(requireAdmin);

/** GET /admin-api/kyc?status=PENDING */
router.get('/', async (req: Request, res: Response) => {
  const { status } = req.query;
  const where: any = { role: ['USER', 'MERCHANT'] };
  if (status) where.kycStatus = status;
  const users = await User.findAll({
    where,
    attributes: ['id', 'fullName', 'email', 'phone', 'role', 'kycStatus', 'kycNotes', 'createdAt'],
    order: [['createdAt', 'DESC']],
  });
  return res.json(users);
});

/** PATCH /admin-api/kyc/:id/approve */
router.patch('/:id/approve', async (req: Request, res: Response) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;
    if (user.kycStatus === 'APPROVED') return res.status(409).json({ error: 'Already approved' }) as any;

    await user.update({ kycStatus: 'APPROVED', kycNotes: req.body.notes || 'Approved by admin' });

    // Auto-generate account on approval
    const prefix = user.role === 'MERCHANT' ? 'MR' : 'TP';
    const accountNumber = `${prefix}-${Date.now().toString().slice(-8)}`;
    const account = await Account.create({
      userId: user.id,
      accountNumber,
      type: user.role === 'MERCHANT' ? 'MERCHANT' : 'CHECKING',
      status: 'ACTIVE',
    });

    return res.json({ message: 'User KYC approved', accountNumber: account.accountNumber, userId: user.id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** PATCH /admin-api/kyc/:id/reject */
router.patch('/:id/reject', async (req: Request, res: Response) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;
    await user.update({ kycStatus: 'REJECTED', kycNotes: req.body.reason || 'Rejected by admin' });
    return res.json({ message: 'User KYC rejected' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
