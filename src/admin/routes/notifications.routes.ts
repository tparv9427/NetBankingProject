import { Router, Request, Response } from 'express';
import { User, Notification } from '../../modules/models';
import { requireAdmin } from '../middleware/auth';

const router = Router();
router.use(requireAdmin);

/** GET /admin-api/notifications — list recent notifications across all users */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const notifs = await Notification.findAll({
      include: [{ model: User, as: 'user', attributes: ['fullName', 'email'] }],
      order: [['createdAt', 'DESC']],
      limit: 50
    });
    return res.json(notifs);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** POST /admin-api/notifications/send — send notification to a user */
router.post('/send', async (req: Request, res: Response) => {
  try {
    const { userId, message, type } = req.body;
    if (!message) return res.status(400).json({ error: 'message is required' }) as any;

    if (userId) {
      // Send to specific user
      const user = await User.findByPk(userId);
      if (!user) return res.status(404).json({ error: 'User not found' }) as any;

      await Notification.create({ userId, message, type: type || 'INFO' });
      return res.json({ message: `Notification sent to ${user.fullName}` });
    } else {
      // Broadcast to all users
      const users = await User.findAll({ where: { role: ['USER', 'MERCHANT'] }, attributes: ['id'] });
      await Promise.all(users.map(u => Notification.create({ userId: u.id, message, type: type || 'INFO' })));
      return res.json({ message: `Broadcast sent to ${users.length} users` });
    }
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

export default router;
