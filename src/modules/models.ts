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
  mfaEnabled: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}
interface UserCreationAttributes extends Optional<UserAttributes, 'id' | 'kycNotes' | 'mfaEnabled'> {}

export class User extends Model<UserAttributes, UserCreationAttributes> implements UserAttributes {
  declare id: string;
  declare fullName: string;
  declare email: string;
  declare phone: string;
  declare passwordHash: string;
  declare role: UserRole;
  declare kycStatus: KycStatus;
  declare kycNotes: string | null;
  declare mfaEnabled: boolean;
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
  mfaEnabled: { type: DataTypes.BOOLEAN, defaultValue: false },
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

// ─── Beneficiary ───────────────────────────────────────────────────────────
interface BeneficiaryAttributes {
  id: string;
  userId: string;
  name: string;
  accountNumber: string;
  nickname: string;
  createdAt?: Date;
  updatedAt?: Date;
}
interface BeneficiaryCreationAttributes extends Optional<BeneficiaryAttributes, 'id'> {}

export class Beneficiary extends Model<BeneficiaryAttributes, BeneficiaryCreationAttributes> implements BeneficiaryAttributes {
  declare id: string;
  declare userId: string;
  declare name: string;
  declare accountNumber: string;
  declare nickname: string;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Beneficiary.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  name: { type: DataTypes.STRING, allowNull: false },
  accountNumber: { type: DataTypes.STRING, allowNull: false },
  nickname: { type: DataTypes.STRING, allowNull: true },
}, { sequelize, tableName: 'beneficiaries' });

// ─── Deposit ───────────────────────────────────────────────────────────────
export type DepositType = 'FIXED' | 'RECURRING';
export type DepositStatus = 'ACTIVE' | 'MATURED' | 'CLOSED';

interface DepositAttributes {
  id: string;
  userId: string;
  type: DepositType;
  principalAmount: number; // cents
  interestRate: number;    // percentage
  maturityDate: Date;
  status: DepositStatus;
  createdAt?: Date;
  updatedAt?: Date;
}
interface DepositCreationAttributes extends Optional<DepositAttributes, 'id' | 'status'> {}

export class Deposit extends Model<DepositAttributes, DepositCreationAttributes> implements DepositAttributes {
  declare id: string;
  declare userId: string;
  declare type: DepositType;
  declare principalAmount: number;
  declare interestRate: number;
  declare maturityDate: Date;
  declare status: DepositStatus;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Deposit.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  type: { type: DataTypes.ENUM('FIXED', 'RECURRING'), allowNull: false },
  principalAmount: { type: DataTypes.INTEGER, allowNull: false },
  interestRate: { type: DataTypes.FLOAT, allowNull: false },
  maturityDate: { type: DataTypes.DATE, allowNull: false },
  status: { type: DataTypes.ENUM('ACTIVE', 'MATURED', 'CLOSED'), defaultValue: 'ACTIVE' },
}, { sequelize, tableName: 'deposits' });

// ─── Nominee ───────────────────────────────────────────────────────────────
interface NomineeAttributes {
  id: string;
  userId: string;
  name: string;
  relationship: string;
  dateOfBirth: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
interface NomineeCreationAttributes extends Optional<NomineeAttributes, 'id'> {}

export class Nominee extends Model<NomineeAttributes, NomineeCreationAttributes> implements NomineeAttributes {
  declare id: string;
  declare userId: string;
  declare name: string;
  declare relationship: string;
  declare dateOfBirth: Date;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Nominee.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  name: { type: DataTypes.STRING, allowNull: false },
  relationship: { type: DataTypes.STRING, allowNull: false },
  dateOfBirth: { type: DataTypes.DATEONLY, allowNull: false },
}, { sequelize, tableName: 'nominees' });

// ─── UPILink ───────────────────────────────────────────────────────────────
interface UPILinkAttributes {
  id: string;
  userId: string;
  accountId: string;
  upiId: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: Date;
  updatedAt?: Date;
}
interface UPILinkCreationAttributes extends Optional<UPILinkAttributes, 'id' | 'status'> {}

export class UPILink extends Model<UPILinkAttributes, UPILinkCreationAttributes> implements UPILinkAttributes {
  declare id: string;
  declare userId: string;
  declare accountId: string;
  declare upiId: string;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

UPILink.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  accountId: { type: DataTypes.UUID, allowNull: false, references: { model: 'accounts', key: 'id' } },
  upiId: { type: DataTypes.STRING, allowNull: false, unique: true },
  status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), defaultValue: 'ACTIVE' },
}, { sequelize, tableName: 'upi_links' });

// ─── BillPayment ───────────────────────────────────────────────────────────
interface BillPaymentAttributes {
  id: string;
  userId: string;
  billerName: string;
  category: string;
  amount: number; // cents
  referenceNumber: string;
  status: 'PAID';
  createdAt?: Date;
  updatedAt?: Date;
}
interface BillPaymentCreationAttributes extends Optional<BillPaymentAttributes, 'id' | 'status'> {}

export class BillPayment extends Model<BillPaymentAttributes, BillPaymentCreationAttributes> implements BillPaymentAttributes {
  declare id: string;
  declare userId: string;
  declare billerName: string;
  declare category: string;
  declare amount: number;
  declare referenceNumber: string;
  declare status: 'PAID';
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

BillPayment.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  billerName: { type: DataTypes.STRING, allowNull: false },
  category: { type: DataTypes.STRING, allowNull: false },
  amount: { type: DataTypes.INTEGER, allowNull: false },
  referenceNumber: { type: DataTypes.STRING, allowNull: false },
  status: { type: DataTypes.ENUM('PAID'), defaultValue: 'PAID' },
}, { sequelize, tableName: 'bill_payments' });

// ─── DebitCard ─────────────────────────────────────────────────────────────
interface DebitCardAttributes {
  id: string;
  userId: string;
  accountId: string;
  cardNumber: string;
  expiryDate: string; // MM/YY
  cvv: string;
  status: 'ACTIVE' | 'BLOCKED';
  dailyLimit: number; // cents
  createdAt?: Date;
  updatedAt?: Date;
}
interface DebitCardCreationAttributes extends Optional<DebitCardAttributes, 'id' | 'status' | 'dailyLimit'> {}

export class DebitCard extends Model<DebitCardAttributes, DebitCardCreationAttributes> implements DebitCardAttributes {
  declare id: string;
  declare userId: string;
  declare accountId: string;
  declare cardNumber: string;
  declare expiryDate: string;
  declare cvv: string;
  declare status: 'ACTIVE' | 'BLOCKED';
  declare dailyLimit: number;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

DebitCard.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  accountId: { type: DataTypes.UUID, allowNull: false, references: { model: 'accounts', key: 'id' } },
  cardNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
  expiryDate: { type: DataTypes.STRING, allowNull: false },
  cvv: { type: DataTypes.STRING, allowNull: false },
  status: { type: DataTypes.ENUM('ACTIVE', 'BLOCKED'), defaultValue: 'ACTIVE' },
  dailyLimit: { type: DataTypes.INTEGER, defaultValue: 10000000 }, // 1 Lakh default
}, { sequelize, tableName: 'debit_cards' });

// ─── Loan ──────────────────────────────────────────────────────────────────
export type LoanStatus = 'ACTIVE' | 'PAID_OFF' | 'DEFAULTED';

interface LoanAttributes {
  id: string;
  userId: string;
  accountId: string;
  type: string;
  principal: number; // cents
  remainingBalance: number; // cents
  interestRate: number; // percentage
  emiAmount: number; // cents
  nextDueDate: Date;
  status: LoanStatus;
  createdAt?: Date;
  updatedAt?: Date;
}
interface LoanCreationAttributes extends Optional<LoanAttributes, 'id' | 'status'> {}

export class Loan extends Model<LoanAttributes, LoanCreationAttributes> implements LoanAttributes {
  declare id: string;
  declare userId: string;
  declare accountId: string;
  declare type: string;
  declare principal: number;
  declare remainingBalance: number;
  declare interestRate: number;
  declare emiAmount: number;
  declare nextDueDate: Date;
  declare status: LoanStatus;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Loan.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  accountId: { type: DataTypes.UUID, allowNull: false, references: { model: 'accounts', key: 'id' } },
  type: { type: DataTypes.STRING, allowNull: false },
  principal: { type: DataTypes.INTEGER, allowNull: false },
  remainingBalance: { type: DataTypes.INTEGER, allowNull: false },
  interestRate: { type: DataTypes.FLOAT, allowNull: false },
  emiAmount: { type: DataTypes.INTEGER, allowNull: false },
  nextDueDate: { type: DataTypes.DATE, allowNull: false },
  status: { type: DataTypes.ENUM('ACTIVE', 'PAID_OFF', 'DEFAULTED'), defaultValue: 'ACTIVE' },
}, { sequelize, tableName: 'loans' });

// ─── SupportTicket ─────────────────────────────────────────────────────────
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

interface SupportTicketAttributes {
  id: string;
  userId: string;
  subject: string;
  message: string;
  status: TicketStatus;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  createdAt?: Date;
  updatedAt?: Date;
}
interface SupportTicketCreationAttributes extends Optional<SupportTicketAttributes, 'id' | 'status'> {}

export class SupportTicket extends Model<SupportTicketAttributes, SupportTicketCreationAttributes> implements SupportTicketAttributes {
  declare id: string;
  declare userId: string;
  declare subject: string;
  declare message: string;
  declare status: TicketStatus;
  declare priority: 'LOW' | 'MEDIUM' | 'HIGH';
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

SupportTicket.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  subject: { type: DataTypes.STRING, allowNull: false },
  message: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.ENUM('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'), defaultValue: 'OPEN' },
  priority: { type: DataTypes.ENUM('LOW', 'MEDIUM', 'HIGH'), defaultValue: 'MEDIUM' },
}, { sequelize, tableName: 'support_tickets' });

// ─── Notification ──────────────────────────────────────────────────────────
export type NotificationType = 'INFO' | 'ALERT' | 'PROMO';

interface NotificationAttributes {
  id: string;
  userId: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}
interface NotificationCreationAttributes extends Optional<NotificationAttributes, 'id' | 'isRead'> {}

export class Notification extends Model<NotificationAttributes, NotificationCreationAttributes> implements NotificationAttributes {
  declare id: string;
  declare userId: string;
  declare message: string;
  declare type: NotificationType;
  declare isRead: boolean;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Notification.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  message: { type: DataTypes.STRING, allowNull: false },
  type: { type: DataTypes.ENUM('INFO', 'ALERT', 'PROMO'), defaultValue: 'INFO' },
  isRead: { type: DataTypes.BOOLEAN, defaultValue: false },
}, { sequelize, tableName: 'notifications' });

// ─── ChequeRequest ───────────────────────────────────────────────────────────
export type ChequeRequestType = 'NEW_BOOK' | 'STOP_CHEQUE';

interface ChequeRequestAttributes {
  id: string;
  userId: string;
  accountId: string;
  requestType: ChequeRequestType;
  chequeNumber?: string;
  status: 'PENDING' | 'PROCESSED' | 'REJECTED';
  createdAt?: Date;
  updatedAt?: Date;
}
interface ChequeRequestCreationAttributes extends Optional<ChequeRequestAttributes, 'id' | 'status'> {}

export class ChequeRequest extends Model<ChequeRequestAttributes, ChequeRequestCreationAttributes> implements ChequeRequestAttributes {
  declare id: string;
  declare userId: string;
  declare accountId: string;
  declare requestType: ChequeRequestType;
  declare chequeNumber?: string;
  declare status: 'PENDING' | 'PROCESSED' | 'REJECTED';
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

ChequeRequest.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  accountId: { type: DataTypes.UUID, allowNull: false, references: { model: 'accounts', key: 'id' } },
  requestType: { type: DataTypes.ENUM('NEW_BOOK', 'STOP_CHEQUE'), allowNull: false },
  chequeNumber: { type: DataTypes.STRING, allowNull: true },
  status: { type: DataTypes.ENUM('PENDING', 'PROCESSED', 'REJECTED'), defaultValue: 'PENDING' },
}, { sequelize, tableName: 'cheque_requests' });

// ─── Associations ───────────────────────────────────────────────────────────
User.hasMany(Account, { foreignKey: 'userId', as: 'accounts' });
Account.belongsTo(User, { foreignKey: 'userId', as: 'owner' });

Account.hasMany(LedgerEntry, { foreignKey: 'accountId', as: 'entries' });
LedgerEntry.belongsTo(Account, { foreignKey: 'accountId', as: 'account' });

User.hasMany(Beneficiary, { foreignKey: 'userId', as: 'beneficiaries' });
Beneficiary.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(Deposit, { foreignKey: 'userId', as: 'deposits' });
Deposit.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(Nominee, { foreignKey: 'userId', as: 'nominees' });
Nominee.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(UPILink, { foreignKey: 'userId', as: 'upiLinks' });
UPILink.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Account.hasMany(UPILink, { foreignKey: 'accountId', as: 'upiLinks' });
UPILink.belongsTo(Account, { foreignKey: 'accountId', as: 'account' });

User.hasMany(BillPayment, { foreignKey: 'userId', as: 'billPayments' });
BillPayment.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(DebitCard, { foreignKey: 'userId', as: 'debitCards' });
DebitCard.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Account.hasMany(DebitCard, { foreignKey: 'accountId', as: 'debitCards' });
DebitCard.belongsTo(Account, { foreignKey: 'accountId', as: 'account' });

User.hasMany(Loan, { foreignKey: 'userId', as: 'loans' });
Loan.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Account.hasMany(Loan, { foreignKey: 'accountId', as: 'loans' });
Loan.belongsTo(Account, { foreignKey: 'accountId', as: 'account' });

User.hasMany(SupportTicket, { foreignKey: 'userId', as: 'supportTickets' });
SupportTicket.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(ChequeRequest, { foreignKey: 'userId', as: 'chequeRequests' });
ChequeRequest.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Account.hasMany(ChequeRequest, { foreignKey: 'accountId', as: 'chequeRequests' });
ChequeRequest.belongsTo(Account, { foreignKey: 'accountId', as: 'account' });

export { sequelize };
