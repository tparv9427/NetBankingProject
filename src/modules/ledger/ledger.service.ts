import { v4 as uuidv4 } from 'uuid';
import sequelize from '../../database';
import { Account, LedgerEntry } from '../models';

/**
 * LEDGER SERVICE — The Heart of TPBanking
 *
 * Rules (per PDF):
 * 1. Every financial event posts exactly TWO ledger rows (DEBIT + CREDIT).
 * 2. Entries are IMMUTABLE once written.
 * 3. Balance is never stored on the account — it is always computed from the ledger.
 * 4. All operations are wrapped in a DB transaction for atomicity.
 */

export async function getBalance(accountId: string): Promise<number> {
  const entries = await LedgerEntry.findAll({ where: { accountId } });
  return entries.reduce((sum, e) => {
    if (e.description.startsWith('[CONTRA]')) return sum; // Ignore demo contra entries for balance calculation
    return e.entryType === 'CREDIT' ? sum + e.amount : sum - e.amount;
  }, 0);
}

/** Deposit: DEBIT cash-in-transit → CREDIT user account */
export async function deposit(accountId: string, amountCents: number, description: string): Promise<{ balance: number }> {
  if (amountCents <= 0) throw new Error('Amount must be positive');

  return await sequelize.transaction(async (t) => {
    const account = await Account.findByPk(accountId, { transaction: t });
    if (!account) throw new Error('Account not found');
    if (account.status !== 'ACTIVE') throw new Error('Account is not active');

    const currentBalance = await getBalance(accountId);
    const newBalance = currentBalance + amountCents;
    const ref = uuidv4();

    // CREDIT the user account (money comes in)
    await LedgerEntry.create({
      transactionRef: ref,
      accountId,
      entryType: 'CREDIT',
      amount: amountCents,
      description,
      balanceAfter: newBalance,
    }, { transaction: t });

    // DEBIT the internal cash account (double-entry bookkeeping)
    await LedgerEntry.create({
      transactionRef: ref,
      accountId: accountId,   // simplified: both sides on same account for college demo
      entryType: 'DEBIT',
      amount: amountCents,
      description: `[CONTRA] ${description}`,
      balanceAfter: 0,
    }, { transaction: t });

    return { balance: newBalance };
  });
}

/** Withdrawal: DEBIT user account → CREDIT cash-in-transit */
export async function withdraw(accountId: string, amountCents: number, description: string): Promise<{ balance: number }> {
  if (amountCents <= 0) throw new Error('Amount must be positive');

  return await sequelize.transaction(async (t) => {
    const account = await Account.findByPk(accountId, { transaction: t });
    if (!account) throw new Error('Account not found');
    if (account.status !== 'ACTIVE') throw new Error('Account is not active');

    const currentBalance = await getBalance(accountId);
    if (currentBalance < amountCents) throw new Error('Insufficient funds');
    const newBalance = currentBalance - amountCents;
    const ref = uuidv4();

    // DEBIT the user account (money goes out)
    await LedgerEntry.create({
      transactionRef: ref,
      accountId,
      entryType: 'DEBIT',
      amount: amountCents,
      description,
      balanceAfter: newBalance,
    }, { transaction: t });

    // CREDIT the internal cash account (double-entry)
    await LedgerEntry.create({
      transactionRef: ref,
      accountId: accountId,
      entryType: 'CREDIT',
      amount: amountCents,
      description: `[CONTRA] ${description}`,
      balanceAfter: 0,
    }, { transaction: t });

    return { balance: newBalance };
  });
}

/** Transfer between two accounts — atomically posts 4 ledger rows */
export async function transfer(
  fromAccountId: string,
  toAccountId: string,
  amountCents: number,
  description: string,
): Promise<{ fromBalance: number; toBalance: number }> {
  if (amountCents <= 0) throw new Error('Amount must be positive');
  if (fromAccountId === toAccountId) throw new Error('Cannot transfer to same account');

  return await sequelize.transaction(async (t) => {
    const [fromAcc, toAcc] = await Promise.all([
      Account.findByPk(fromAccountId, { transaction: t }),
      Account.findByPk(toAccountId, { transaction: t }),
    ]);
    if (!fromAcc) throw new Error('Source account not found');
    if (!toAcc) throw new Error('Destination account not found');
    if (fromAcc.status !== 'ACTIVE') throw new Error('Source account is not active');
    if (toAcc.status !== 'ACTIVE') throw new Error('Destination account is not active');

    const fromBalance = await getBalance(fromAccountId);
    if (fromBalance < amountCents) throw new Error('Insufficient funds');

    const toBalance = await getBalance(toAccountId);
    const ref = uuidv4();
    const newFromBalance = fromBalance - amountCents;
    const newToBalance = toBalance + amountCents;

    // Row 1: DEBIT sender
    await LedgerEntry.create({ transactionRef: ref, accountId: fromAccountId, entryType: 'DEBIT', amount: amountCents, description: `Transfer to ${toAcc.accountNumber}: ${description}`, balanceAfter: newFromBalance }, { transaction: t });
    // Row 2: CREDIT sender contra
    await LedgerEntry.create({ transactionRef: ref, accountId: fromAccountId, entryType: 'CREDIT', amount: amountCents, description: `[CONTRA] Transfer out`, balanceAfter: 0 }, { transaction: t });
    // Row 3: CREDIT receiver
    await LedgerEntry.create({ transactionRef: ref, accountId: toAccountId, entryType: 'CREDIT', amount: amountCents, description: `Transfer from ${fromAcc.accountNumber}: ${description}`, balanceAfter: newToBalance }, { transaction: t });
    // Row 4: DEBIT receiver contra
    await LedgerEntry.create({ transactionRef: ref, accountId: toAccountId, entryType: 'DEBIT', amount: amountCents, description: `[CONTRA] Transfer in`, balanceAfter: 0 }, { transaction: t });

    return { fromBalance: newFromBalance, toBalance: newToBalance };
  });
}

export function centsToDisplay(cents: number): string {
  return `₹${(cents / 100).toFixed(2)}`;
}
