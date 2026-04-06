import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../../modules/models';
import { signAdminToken } from '../middleware/auth';

const router = Router();

router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' }) as any;

    const user = await User.findOne({ where: { email, role: 'ADMIN' } });
    if (!user) return res.status(401).json({ error: 'Invalid admin credentials' }) as any;

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Invalid admin credentials' }) as any;

    const token = signAdminToken({ userId: user.id, email: user.email, role: user.role });
    return res.json({ token, admin: { id: user.id, fullName: user.fullName, email: user.email } });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
