import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { User, Account } from '../modules/models';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

/** GET /api/admin/kyc — list all KYC requests */
router.get('/kyc', async (_req: Request, res: Response) => {
  const users = await User.findAll({
    where: { role: ['USER', 'MERCHANT'] },
    attributes: ['id', 'fullName', 'email', 'phone', 'role', 'kycStatus', 'kycNotes', 'createdAt'],
    order: [['createdAt', 'DESC']],
  });
  return res.json(users);
});

/** PATCH /api/admin/kyc/:id/approve */
router.patch('/kyc/:id/approve', async (req: Request, res: Response) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;
    if (user.kycStatus === 'APPROVED') return res.status(409).json({ error: 'Already approved' }) as any;

    await user.update({ kycStatus: 'APPROVED', kycNotes: req.body.notes || null });

    // Auto-create an account upon approval
    const prefix = user.role === 'MERCHANT' ? 'MR' : 'TP';
    const accountNumber = `${prefix}-${Date.now().toString().slice(-8)}`;
    const accountType = user.role === 'MERCHANT' ? 'MERCHANT' : 'CHECKING';
    const account = await Account.create({ userId: user.id, accountNumber, type: accountType, status: 'ACTIVE' });

    return res.json({ message: 'User approved and account created', accountNumber: account.accountNumber });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** PATCH /api/admin/kyc/:id/reject */
router.patch('/kyc/:id/reject', async (req: Request, res: Response) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;

    await user.update({ kycStatus: 'REJECTED', kycNotes: req.body.reason || 'Rejected by admin' });
    return res.json({ message: 'User rejected' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** GET /api/admin/users — all users with accounts */
router.get('/users', async (_req: Request, res: Response) => {
  const users = await User.findAll({
    include: [{ model: Account, as: 'accounts' }],
    order: [['createdAt', 'DESC']],
  });
  return res.json(users);
});

export default router;
