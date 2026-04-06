import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { User, Account } from '../modules/models';
import { signToken } from '../middleware/auth';
import sequelize from '../database';

const router = Router();

/** POST /api/auth/login — works for User, Merchant, Admin */
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' }) as any;

    const user = await User.findOne({ where: { email } });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' }) as any;

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' }) as any;

    // KYC gate — only ADMIN can log in while PENDING
    if (user.kycStatus !== 'APPROVED' && user.role !== 'ADMIN') {
      return res.status(403).json({
        error: 'Account pending KYC approval. Please wait for admin review.',
        kycStatus: user.kycStatus,
      }) as any;
    }

    // Fetch primary account
    const account = await Account.findOne({ where: { userId: user.id, status: 'ACTIVE' } });

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      accountId: account?.id,
    });

    return res.json({
      token,
      user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role },
      accountId: account?.id,
      accountNumber: account?.accountNumber,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** POST /api/auth/request-account — public registration request */
router.post('/request-account', async (req: Request, res: Response) => {
  try {
    const { fullName, email, phone, password, role } = req.body;
    if (!fullName || !email || !phone || !password) {
      return res.status(400).json({ error: 'All fields are required' }) as any;
    }

    const existing = await User.findOne({ where: { email } });
    if (existing) return res.status(409).json({ error: 'Email already registered' }) as any;

    const allowedRole = role === 'MERCHANT' ? 'MERCHANT' : 'USER';
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({ fullName, email, phone, passwordHash, role: allowedRole, kycStatus: 'PENDING', kycNotes: null });

    return res.status(201).json({
      message: 'Account request submitted. Pending admin approval.',
      userId: user.id,
      kycStatus: user.kycStatus,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
