import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { Account, LedgerEntry, User, Beneficiary, Deposit, Nominee, UPILink, BillPayment, DebitCard, Loan, SupportTicket, Notification, ChequeRequest } from '../modules/models';
import { requireAuth, requireRole, AuthPayload } from '../middleware/auth';
import { deposit, withdraw, transfer, getBalance, centsToDisplay } from '../modules/ledger/ledger.service';

const router = Router();
router.use(requireAuth, requireRole('USER', 'MERCHANT'));

function getUser(req: Request): AuthPayload { return (req as any).user; }

/** GET /api/banking/dashboard — current user's account & balance */
router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const user = await User.findByPk(userId, { attributes: ['id', 'fullName', 'email', 'role', 'kycStatus'] });
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;

    const accounts = await Account.findAll({ where: { userId } });
    const accountsWithBalance = await Promise.all(accounts.map(async (acc) => {
      const balanceCents = await getBalance(acc.id);
      return { ...acc.toJSON(), balanceCents, balanceDisplay: centsToDisplay(balanceCents) };
    }));

    return res.json({ user, accounts: accountsWithBalance });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** GET /api/banking/transactions — transaction history */
router.get('/transactions', async (req: Request, res: Response) => {
  try {
    const { accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No account linked' }) as any;

    const entries = await LedgerEntry.findAll({
      where: { accountId, entryType: 'CREDIT' },  // Show only "real" rows, not contra
      order: [['createdAt', 'DESC']],
      limit: 50,
    });

    // Also show debits that are NOT contra entries
    const debits = await LedgerEntry.findAll({
      where: { accountId, entryType: 'DEBIT' },
      order: [['createdAt', 'DESC']],
      limit: 50,
    });

    const all = [...entries, ...debits]
      .filter(e => !e.description.startsWith('[CONTRA]'))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return res.json(all.map(e => ({
      id: e.id,
      ref: e.transactionRef,
      type: e.entryType,
      amount: centsToDisplay(e.amount),
      amountCents: e.amount,
      description: e.description,
      date: e.createdAt,
    })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** POST /api/banking/deposit */
router.post('/deposit', async (req: Request, res: Response) => {
  try {
    const { accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No account linked' }) as any;

    const amountCents = Math.round(parseFloat(req.body.amount) * 100);
    if (isNaN(amountCents) || amountCents <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    const result = await deposit(accountId, amountCents, req.body.description || 'Deposit');
    return res.json({ message: 'Deposit successful', balance: centsToDisplay(result.balance) });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/** POST /api/banking/withdraw */
router.post('/withdraw', async (req: Request, res: Response) => {
  try {
    const { accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No account linked' }) as any;

    const amountCents = Math.round(parseFloat(req.body.amount) * 100);
    if (isNaN(amountCents) || amountCents <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    const result = await withdraw(accountId, amountCents, req.body.description || 'Withdrawal');
    return res.json({ message: 'Withdrawal successful', balance: centsToDisplay(result.balance) });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/** POST /api/banking/transfer */
router.post('/transfer', async (req: Request, res: Response) => {
  try {
    const { accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No account linked' }) as any;

    const { toAccountNumber, amount, description } = req.body;
    const toAccount = await Account.findOne({ where: { accountNumber: toAccountNumber } });
    if (!toAccount) return res.status(404).json({ error: 'Destination account not found' }) as any;

    const amountCents = Math.round(parseFloat(amount) * 100);
    const result = await transfer(accountId, toAccount.id, amountCents, description || 'Transfer');
    return res.json({ message: 'Transfer successful', newBalance: centsToDisplay(result.fromBalance) });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/** GET /api/banking/profile — full profile for User Portal */
router.get('/profile', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const user = await User.findByPk(userId, {
      attributes: ['id', 'fullName', 'email', 'phone', 'role', 'kycStatus', 'kycNotes', 'mfaEnabled', 'createdAt'],
    });
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;

    const accounts = await Account.findAll({ where: { userId } });
    const accountsWithBalance = await Promise.all(accounts.map(async (acc) => {
      const balanceCents = await getBalance(acc.id);
      return { ...acc.toJSON(), balanceCents, balanceDisplay: centsToDisplay(balanceCents) };
    }));

    return res.json({ user, accounts: accountsWithBalance });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/** PATCH /api/banking/profile — update profile and/or password */
router.patch('/profile', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;

    const { fullName, phone, currentPassword, newPassword } = req.body;

    if (fullName) user.fullName = fullName;
    if (newPassword) {
      if (!currentPassword) return res.status(400).json({ error: 'Current password required to set new password' }) as any;
      const valid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!valid) return res.status(401).json({ error: 'Invalid current password' }) as any;
      user.passwordHash = await bcrypt.hash(newPassword, 12);
    }
    if (fullName) user.fullName = fullName;
    if (phone) user.phone = phone;
    await user.save();
    return res.json({ message: 'Profile updated successfully' });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.patch('/profile/mfa', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ error: 'User not found' }) as any;

    const { enabled } = req.body;
    if (enabled === undefined) return res.status(400).json({ error: 'Missing enabled flag' }) as any;

    user.mfaEnabled = !!enabled;
    await user.save();
    return res.json({ message: `MFA ${user.mfaEnabled ? 'enabled' : 'disabled'} successfully`, mfaEnabled: user.mfaEnabled });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// --- Beneficiaries ---
router.get('/beneficiaries', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await Beneficiary.findAll({ where: { userId } });
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/beneficiaries', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const { name, accountNumber, nickname } = req.body;
    if (!name || !accountNumber) return res.status(400).json({ error: 'Name and account number are required' }) as any;
    
    const b = await Beneficiary.create({ userId, name, accountNumber, nickname: nickname || null });
    return res.json({ message: 'Beneficiary added', beneficiary: b });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/beneficiaries/:id', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    await Beneficiary.destroy({ where: { id: req.params.id, userId } });
    return res.json({ message: 'Beneficiary removed' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// --- Deposits ---
router.get('/deposits', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await Deposit.findAll({ where: { userId } });
    return res.json(list.map(d => ({
      ...d.toJSON(),
      principalDisplay: centsToDisplay(d.principalAmount)
    })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/deposits', async (req: Request, res: Response) => {
  try {
    const { userId, accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No active account' }) as any;
    
    const { type, amount, durationMonths } = req.body;
    if (!type || !amount || !durationMonths) return res.status(400).json({ error: 'Missing deposit details' }) as any;
    
    const amountCents = Math.round(parseFloat(amount) * 100);
    if (amountCents <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    await withdraw(accountId, amountCents, `Opening ${type} Deposit`);

    const interestRate = type === 'FIXED' ? 7.5 : 6.0;
    const maturityDate = new Date();
    maturityDate.setMonth(maturityDate.getMonth() + parseInt(durationMonths));

    const d = await Deposit.create({
      userId,
      type,
      principalAmount: amountCents,
      interestRate,
      maturityDate,
      status: 'ACTIVE'
    });

    return res.json({ message: 'Deposit created successfully', deposit: d });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// --- Nominees ---
router.get('/nominees', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await Nominee.findAll({ where: { userId } });
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/nominees', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const { name, relationship, dateOfBirth } = req.body;
    if (!name || !relationship || !dateOfBirth) return res.status(400).json({ error: 'All fields are required' }) as any;
    
    const n = await Nominee.create({ userId, name, relationship, dateOfBirth });
    return res.json({ message: 'Nominee added', nominee: n });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/nominees/:id', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    await Nominee.destroy({ where: { id: req.params.id, userId } });
    return res.json({ message: 'Nominee removed' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// --- UPI Management ---
router.get('/upi', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await UPILink.findAll({ where: { userId } });
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/upi', async (req: Request, res: Response) => {
  try {
    const { userId, accountId } = getUser(req);
    const { upiId } = req.body;
    if (!upiId || !accountId) return res.status(400).json({ error: 'Missing UPI details' }) as any;
    
    // Validate format like something@tpbank
    if (!upiId.includes('@')) return res.status(400).json({ error: 'Invalid UPI format. Must include @' }) as any;

    const u = await UPILink.create({ userId, accountId, upiId, status: 'ACTIVE' });
    return res.json({ message: 'UPI ID created successfully', upi: u });
  } catch (err: any) {
    return res.status(400).json({ error: 'UPI ID already taken or invalid' });
  }
});

// --- Bill Payments ---
router.get('/bills', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await BillPayment.findAll({ where: { userId }, order: [['createdAt', 'DESC']] });
    return res.json(list.map(b => ({
      ...b.toJSON(),
      amountDisplay: centsToDisplay(b.amount)
    })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/bills/pay', async (req: Request, res: Response) => {
  try {
    const { userId, accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No active account' }) as any;

    const { billerName, category, amount } = req.body;
    if (!billerName || !category || !amount) return res.status(400).json({ error: 'Missing bill details' }) as any;

    const amountCents = Math.round(parseFloat(amount) * 100);
    if (amountCents <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    // Deduct from account
    await withdraw(accountId, amountCents, `Bill Payment: ${category} - ${billerName}`);

    const referenceNumber = 'BP' + Math.random().toString(36).substring(2, 10).toUpperCase();

    const bp = await BillPayment.create({
      userId,
      billerName,
      category,
      amount: amountCents,
      referenceNumber,
      status: 'PAID'
    });

    return res.json({ message: 'Bill paid successfully', bill: bp });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// --- Debit Cards ---
router.get('/cards', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await DebitCard.findAll({ where: { userId } });
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/cards', async (req: Request, res: Response) => {
  try {
    const { userId, accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No active account' }) as any;

    // Generate Mock Card Details
    const cardNumber = '4111' + Math.floor(Math.random() * 1000000000000).toString().padStart(12, '0');
    const cvv = Math.floor(100 + Math.random() * 900).toString();
    const futureDate = new Date();
    futureDate.setFullYear(futureDate.getFullYear() + 5);
    const expiryDate = `${String(futureDate.getMonth() + 1).padStart(2, '0')}/${String(futureDate.getFullYear()).slice(-2)}`;

    const c = await DebitCard.create({
      userId, accountId, cardNumber, expiryDate, cvv, status: 'ACTIVE'
    });

    return res.json({ message: 'Debit card issued successfully', card: c });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.patch('/cards/:id', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const card = await DebitCard.findOne({ where: { id: req.params.id, userId } });
    if (!card) return res.status(404).json({ error: 'Card not found' }) as any;

    const { status, dailyLimit } = req.body;
    if (status) card.status = status;
    if (dailyLimit !== undefined) card.dailyLimit = parseInt(dailyLimit);
    
    await card.save();
    return res.json({ message: 'Card settings updated', card });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// --- Loans ---
router.get('/loans', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await Loan.findAll({ where: { userId } });
    return res.json(list.map(l => ({
      ...l.toJSON(),
      principalDisplay: centsToDisplay(l.principal),
      remainingBalanceDisplay: centsToDisplay(l.remainingBalance),
      emiAmountDisplay: centsToDisplay(l.emiAmount)
    })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/loans', async (req: Request, res: Response) => {
  try {
    const { userId, accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No active account' }) as any;

    const { type, amount, durationMonths } = req.body;
    if (!type || !amount || !durationMonths) return res.status(400).json({ error: 'Missing loan details' }) as any;

    const principal = Math.round(parseFloat(amount) * 100);
    if (principal <= 0) return res.status(400).json({ error: 'Invalid amount' }) as any;

    const interestRate = 10.5; // Fixed 10.5%
    const totalPayable = principal + (principal * interestRate * parseInt(durationMonths) / 1200);
    const emiAmount = Math.round(totalPayable / parseInt(durationMonths));
    
    const nextDueDate = new Date();
    nextDueDate.setMonth(nextDueDate.getMonth() + 1);

    const loan = await Loan.create({
      userId, accountId, type, principal, remainingBalance: Math.round(totalPayable),
      interestRate, emiAmount, nextDueDate, status: 'ACTIVE'
    });

    // Deposit loan amount to user account
    await deposit(accountId, principal, `Loan Disbursement: ${type}`);

    return res.json({ message: 'Loan approved and disbursed', loan });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/loans/:id/pay-emi', async (req: Request, res: Response) => {
  try {
    const { userId, accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No active account' }) as any;

    const loan = await Loan.findOne({ where: { id: req.params.id, userId, status: 'ACTIVE' } });
    if (!loan) return res.status(404).json({ error: 'Active loan not found' }) as any;

    if (loan.remainingBalance <= 0) return res.status(400).json({ error: 'Loan already paid off' }) as any;

    const paymentAmount = Math.min(loan.emiAmount, loan.remainingBalance);

    // Deduct EMI from account
    await withdraw(accountId, paymentAmount, `EMI Payment for Loan ${loan.type}`);

    loan.remainingBalance -= paymentAmount;
    if (loan.remainingBalance <= 0) {
      loan.status = 'PAID_OFF';
    } else {
      const nextDate = new Date(loan.nextDueDate);
      nextDate.setMonth(nextDate.getMonth() + 1);
      loan.nextDueDate = nextDate;
    }
    await loan.save();

    return res.json({ message: 'EMI paid successfully', loan });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// --- Support Tickets ---
router.get('/support', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await SupportTicket.findAll({ where: { userId }, order: [['createdAt', 'DESC']] });
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/support', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const { subject, message, priority } = req.body;
    if (!subject || !message) return res.status(400).json({ error: 'Subject and message are required' }) as any;

    const t = await SupportTicket.create({ userId, subject, message, priority: priority || 'MEDIUM', status: 'OPEN' });
    return res.json({ message: 'Support ticket raised', ticket: t });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// --- Notifications ---
router.get('/notifications', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await Notification.findAll({ where: { userId }, order: [['createdAt', 'DESC']] });
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/notifications/:id/read', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const n = await Notification.findOne({ where: { id: req.params.id, userId } });
    if (n) {
      n.isRead = true;
      await n.save();
    }
    return res.json({ message: 'Marked as read' });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// --- Certificate & Statement Downloads (Simulated) ---
router.get('/download/:type', async (req: Request, res: Response) => {
  try {
    const { userId, accountId } = getUser(req);
    const { type } = req.params; // 'tax' | 'interest' | 'statement'
    
    // Simulate generation delay
    await new Promise(resolve => setTimeout(resolve, 500));
    
    let content = `=== TPBanking ${type.toUpperCase()} DOCUMENT ===\nUser ID: ${userId}\nDate: ${new Date().toISOString()}\n\n`;
    
    if (type === 'statement' && accountId) {
      // Fetch full ledger for statement
      const entries = await LedgerEntry.findAll({ where: { accountId }, order: [['createdAt', 'ASC']] });
      content += `Account Statement for AC: ${accountId}\n\n`;
      content += `DATE                 | TYPE   | AMOUNT       | BALANCE      | DESCRIPTION\n`;
      content += `---------------------------------------------------------------------------------\n`;
      for (const e of entries) {
        content += `${new Date(e.createdAt).toLocaleDateString().padEnd(20)} | ${e.entryType.padEnd(6)} | ${centsToDisplay(e.amount).padEnd(12)} | ${centsToDisplay(e.balanceAfter).padEnd(12)} | ${e.description}\n`;
      }
    } else {
      content += `This is a simulated certificate generated for testing.`;
    }

    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Content-Disposition', `attachment; filename=${type}_document.txt`);
    return res.send(content);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// --- Cheque Requests ---
router.get('/cheques', async (req: Request, res: Response) => {
  try {
    const { userId } = getUser(req);
    const list = await ChequeRequest.findAll({ where: { userId }, order: [['createdAt', 'DESC']] });
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/cheques', async (req: Request, res: Response) => {
  try {
    const { userId, accountId } = getUser(req);
    if (!accountId) return res.status(400).json({ error: 'No active account' }) as any;

    const { requestType, chequeNumber } = req.body;
    if (!requestType) return res.status(400).json({ error: 'Missing request type' }) as any;

    if (requestType === 'STOP_CHEQUE' && !chequeNumber) {
      return res.status(400).json({ error: 'Cheque number is required to stop a cheque' }) as any;
    }

    const cr = await ChequeRequest.create({ userId, accountId, requestType, chequeNumber, status: 'PENDING' });
    return res.json({ message: 'Request submitted successfully', request: cr });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

export default router;

