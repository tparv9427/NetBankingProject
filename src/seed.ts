import 'dotenv/config';
import bcrypt from 'bcryptjs';
import sequelize from './database';
import { User, Account } from './modules/models';

async function seed() {
  console.log('🌱 Seeding database...');
  await sequelize.sync({ force: true });

  const passwordHash = await bcrypt.hash('admin123', 12);
  const admin = await User.create({
    fullName: 'System Administrator',
    email: 'admin@tpbanking.com',
    phone: '0000000000',
    passwordHash,
    role: 'ADMIN',
    kycStatus: 'APPROVED',
    kycNotes: 'System admin — pre-approved',
  });

  console.log('✅ Admin created:', admin.email);
  console.log('   Password: admin123');
  console.log('🏦 Database ready. Run: npm run dev');
  process.exit(0);
}

seed().catch((err) => { console.error(err); process.exit(1); });
