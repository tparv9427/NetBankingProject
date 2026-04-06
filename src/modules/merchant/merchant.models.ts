import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../../database';
import { User, Account } from '../models';

// ─── MerchantProfile ──────────────────────────────────────────────────────
// Extended info for merchant users: business name, category, API key, etc.
export type MerchantStatus = 'ACTIVE' | 'SUSPENDED';
export type MerchantCategory = 'RETAIL' | 'FOOD' | 'SERVICES' | 'TECHNOLOGY' | 'HEALTHCARE' | 'EDUCATION' | 'OTHER';

interface MerchantProfileAttributes {
  id: string;
  userId: string;            // FK → users.id
  businessName: string;
  businessCategory: MerchantCategory;
  gstNumber: string | null;
  businessAddress: string | null;
  webhookUrl: string | null;
  apiKey: string;            // Auto-generated merchant API key
  status: MerchantStatus;
  totalVolumeCents: number;  // Cumulative settlement volume (derived on read, stored as cache)
  settlementDelay: number;   // Payout delay in hours (default 24)
  createdAt?: Date;
  updatedAt?: Date;
}
interface MerchantProfileCreationAttributes
  extends Optional<MerchantProfileAttributes, 'id' | 'gstNumber' | 'businessAddress' | 'webhookUrl' | 'totalVolumeCents' | 'settlementDelay'> {}

export class MerchantProfile
  extends Model<MerchantProfileAttributes, MerchantProfileCreationAttributes>
  implements MerchantProfileAttributes {
  declare id: string;
  declare userId: string;
  declare businessName: string;
  declare businessCategory: MerchantCategory;
  declare gstNumber: string | null;
  declare businessAddress: string | null;
  declare webhookUrl: string | null;
  declare apiKey: string;
  declare status: MerchantStatus;
  declare totalVolumeCents: number;
  declare settlementDelay: number;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

MerchantProfile.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, unique: true, references: { model: 'users', key: 'id' } },
  businessName: { type: DataTypes.STRING, allowNull: false },
  businessCategory: {
    type: DataTypes.ENUM('RETAIL', 'FOOD', 'SERVICES', 'TECHNOLOGY', 'HEALTHCARE', 'EDUCATION', 'OTHER'),
    defaultValue: 'OTHER',
  },
  gstNumber: { type: DataTypes.STRING, allowNull: true },
  businessAddress: { type: DataTypes.TEXT, allowNull: true },
  webhookUrl: { type: DataTypes.STRING, allowNull: true },
  apiKey: { type: DataTypes.STRING, allowNull: false, unique: true },
  status: { type: DataTypes.ENUM('ACTIVE', 'SUSPENDED'), defaultValue: 'ACTIVE' },
  totalVolumeCents: { type: DataTypes.INTEGER, defaultValue: 0 },
  settlementDelay: { type: DataTypes.INTEGER, defaultValue: 24 },
}, { sequelize, tableName: 'merchant_profiles' });

// ─── PaymentLink ────────────────────────────────────────────────────────────
// A merchant creates a PaymentLink with a fixed amount; the payer visits a URL
// and pays using their bank account. This is the "payment request" primitive.
export type PaymentLinkStatus = 'ACTIVE' | 'PAID' | 'EXPIRED' | 'CANCELLED';

interface PaymentLinkAttributes {
  id: string;
  merchantId: string;         // FK → merchant_profiles.id
  title: string;
  description: string | null;
  amountCents: number;
  currency: string;
  status: PaymentLinkStatus;
  paidByUserId: string | null;
  paidAt: Date | null;
  expiresAt: Date | null;
  linkCode: string;           // Short unique code for the payment URL
  createdAt?: Date;
  updatedAt?: Date;
}
interface PaymentLinkCreationAttributes
  extends Optional<PaymentLinkAttributes, 'id' | 'description' | 'paidByUserId' | 'paidAt' | 'expiresAt'> {}

export class PaymentLink
  extends Model<PaymentLinkAttributes, PaymentLinkCreationAttributes>
  implements PaymentLinkAttributes {
  declare id: string;
  declare merchantId: string;
  declare title: string;
  declare description: string | null;
  declare amountCents: number;
  declare currency: string;
  declare status: PaymentLinkStatus;
  declare paidByUserId: string | null;
  declare paidAt: Date | null;
  declare expiresAt: Date | null;
  declare linkCode: string;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

PaymentLink.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  merchantId: { type: DataTypes.UUID, allowNull: false, references: { model: 'merchant_profiles', key: 'id' } },
  title: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  amountCents: { type: DataTypes.INTEGER, allowNull: false },
  currency: { type: DataTypes.STRING, defaultValue: 'INR' },
  status: { type: DataTypes.ENUM('ACTIVE', 'PAID', 'EXPIRED', 'CANCELLED'), defaultValue: 'ACTIVE' },
  paidByUserId: { type: DataTypes.UUID, allowNull: true, references: { model: 'users', key: 'id' } },
  paidAt: { type: DataTypes.DATE, allowNull: true },
  expiresAt: { type: DataTypes.DATE, allowNull: true },
  linkCode: { type: DataTypes.STRING, allowNull: false, unique: true },
}, { sequelize, tableName: 'payment_links' });

// ─── Associations ────────────────────────────────────────────────────────────
User.hasOne(MerchantProfile, { foreignKey: 'userId', as: 'merchantProfile' });
MerchantProfile.belongsTo(User, { foreignKey: 'userId', as: 'user' });
MerchantProfile.hasMany(PaymentLink, { foreignKey: 'merchantId', as: 'paymentLinks' });
PaymentLink.belongsTo(MerchantProfile, { foreignKey: 'merchantId', as: 'merchant' });
PaymentLink.belongsTo(User, { foreignKey: 'paidByUserId', as: 'paidBy' });

export { sequelize };
