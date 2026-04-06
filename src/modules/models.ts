import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../database';

// ─── User ──────────────────────────────────────────────────────────────────
export type UserRole = 'USER' | 'MERCHANT' | 'ADMIN';
export type KycStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

interface UserAttributes {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  kycStatus: KycStatus;
  kycNotes: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}
interface UserCreationAttributes extends Optional<UserAttributes, 'id' | 'kycNotes'> {}

export class User extends Model<UserAttributes, UserCreationAttributes> implements UserAttributes {
  declare id: string;
  declare fullName: string;
  declare email: string;
  declare phone: string;
  declare passwordHash: string;
  declare role: UserRole;
  declare kycStatus: KycStatus;
  declare kycNotes: string | null;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

User.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  fullName: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { isEmail: true } },
  phone: { type: DataTypes.STRING, allowNull: false },
  passwordHash: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM('USER', 'MERCHANT', 'ADMIN'), defaultValue: 'USER' },
  kycStatus: { type: DataTypes.ENUM('PENDING', 'APPROVED', 'REJECTED'), defaultValue: 'PENDING' },
  kycNotes: { type: DataTypes.TEXT, allowNull: true },
}, { sequelize, tableName: 'users' });

// ─── Account ───────────────────────────────────────────────────────────────
export type AccountType = 'CHECKING' | 'MERCHANT';
export type AccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';

interface AccountAttributes {
  id: string;
  userId: string;
  accountNumber: string;
  type: AccountType;
  status: AccountStatus;
  createdAt?: Date;
  updatedAt?: Date;
}
interface AccountCreationAttributes extends Optional<AccountAttributes, 'id'> {}

export class Account extends Model<AccountAttributes, AccountCreationAttributes> implements AccountAttributes {
  declare id: string;
  declare userId: string;
  declare accountNumber: string;
  declare type: AccountType;
  declare status: AccountStatus;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Account.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  accountNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
  type: { type: DataTypes.ENUM('CHECKING', 'MERCHANT'), allowNull: false },
  status: { type: DataTypes.ENUM('ACTIVE', 'FROZEN', 'CLOSED'), defaultValue: 'ACTIVE' },
}, { sequelize, tableName: 'accounts' });

// ─── LedgerEntry ───────────────────────────────────────────────────────────
// THE HEART: Each financial event = exactly 2 rows (DEBIT + CREDIT)
export type EntryType = 'DEBIT' | 'CREDIT';

interface LedgerEntryAttributes {
  id: string;
  transactionRef: string;      // Groups the debit/credit pair
  accountId: string;
  entryType: EntryType;
  amount: number;              // Stored as cents (integer) to avoid float issues
  description: string;
  balanceAfter: number;        // Running balance in cents
  createdAt?: Date;
}
interface LedgerEntryCreationAttributes extends Optional<LedgerEntryAttributes, 'id'> {}

export class LedgerEntry extends Model<LedgerEntryAttributes, LedgerEntryCreationAttributes> implements LedgerEntryAttributes {
  declare id: string;
  declare transactionRef: string;
  declare accountId: string;
  declare entryType: EntryType;
  declare amount: number;
  declare description: string;
  declare balanceAfter: number;
  declare readonly createdAt: Date;
}

LedgerEntry.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  transactionRef: { type: DataTypes.STRING, allowNull: false, index: true } as any,
  accountId: { type: DataTypes.UUID, allowNull: false, references: { model: 'accounts', key: 'id' } },
  entryType: { type: DataTypes.ENUM('DEBIT', 'CREDIT'), allowNull: false },
  amount: { type: DataTypes.INTEGER, allowNull: false },          // cents
  description: { type: DataTypes.STRING, allowNull: false },
  balanceAfter: { type: DataTypes.INTEGER, allowNull: false },    // cents
}, {
  sequelize,
  tableName: 'ledger_entries',
  updatedAt: false,   // IMMUTABLE: no update timestamps
  hooks: {
    beforeUpdate: () => { throw new Error('LEDGER_IMMUTABLE: Ledger entries cannot be modified'); },
    beforeDestroy: () => { throw new Error('LEDGER_IMMUTABLE: Ledger entries cannot be deleted'); },
  },
});

// ─── Associations ───────────────────────────────────────────────────────────
User.hasMany(Account, { foreignKey: 'userId', as: 'accounts' });
Account.belongsTo(User, { foreignKey: 'userId', as: 'owner' });
Account.hasMany(LedgerEntry, { foreignKey: 'accountId', as: 'entries' });
LedgerEntry.belongsTo(Account, { foreignKey: 'accountId', as: 'account' });

export { sequelize };
