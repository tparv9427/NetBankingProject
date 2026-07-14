const axios = require('axios');

const API = 'http://localhost:8002/api';
const ADMIN_API = 'http://localhost:8002/admin-api';
const results = { passed: 0, failed: 0, errors: [] };

function pass(name) {
  console.log(`  ✅ PASS: ${name}`);
  results.passed++;
}

function fail(name, reason) {
  console.log(`  ❌ FAIL: ${name} — ${reason}`);
  results.failed++;
  results.errors.push(`[${name}] ${reason}`);
}

async function run() {
  console.log('\n══════════════════════════════════════════════');
  console.log('   TPBanking — Merchant API Automated Tests   ');
  console.log('══════════════════════════════════════════════\n');

  // ── Step 1: Admin Login ────────────────────────────────────────────────────
  let adminToken = null;
  console.log('📋 Step 1: Admin Login');
  try {
    const r = await axios.post(`${API}/auth/login`, { email: 'admin@tpbanking.com', password: 'admin123' });
    adminToken = r.data.token;
    pass('Admin Login');
  } catch (e) {
    fail('Admin Login', e.response?.data?.error || e.message);
    return;
  }

  // ── Step 2: Register a test merchant ──────────────────────────────────────
  const testEmail = `merchant_test_${Date.now()}@test.com`;
  const testPassword = 'TestPass123!';
  let merchantUserId = null;
  console.log('\n📋 Step 2: Register Test Merchant');
  try {
    const r = await axios.post(`${API}/auth/request-account`, {
      fullName: 'AutoTest Merchant',
      email: testEmail,
      phone: '9876543210',
      password: testPassword,
      role: 'MERCHANT'
    });
    merchantUserId = r.data.userId;
    pass(`Merchant Registration (userId: ${merchantUserId})`);
  } catch (e) {
    fail('Merchant Registration', e.response?.data?.error || e.message);
  }

  // ── Step 3: Find userId from KYC list if not returned ─────────────────────
  if (!merchantUserId) {
    try {
      const r = await axios.get(`${ADMIN_API}/kyc?status=PENDING`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const user = r.data.find(u => u.email === testEmail);
      if (user) merchantUserId = user.id;
    } catch (e) { /* ignore */ }
  }

  // ── Step 4: Admin KYC Approve ─────────────────────────────────────────────
  console.log('\n📋 Step 3: Admin KYC Approval');
  if (merchantUserId) {
    try {
      const r = await axios.patch(
        `${ADMIN_API}/kyc/${merchantUserId}/approve`,
        { notes: 'Auto-approved by test runner' },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      if (!r.data.accountNumber) throw new Error('No accountNumber in approval response');
      pass(`KYC Approve (account: ${r.data.accountNumber})`);
    } catch (e) {
      fail('Admin KYC Approve', e.response?.data?.error || e.message);
    }
  } else {
    fail('Admin KYC Approve', 'Could not find merchant userId');
  }

  // ── Step 5: Merchant Login ─────────────────────────────────────────────────
  let merchantToken = null;
  let merchantAccountNumber = null;
  console.log('\n📋 Step 4: Merchant Login');
  try {
    const r = await axios.post(`${API}/auth/login`, { email: testEmail, password: testPassword });
    if (r.data.user.role !== 'MERCHANT') throw new Error(`Role is ${r.data.user.role}, expected MERCHANT`);
    merchantToken = r.data.token;
    merchantAccountNumber = r.data.accountNumber;
    pass(`Merchant Login (account: ${merchantAccountNumber})`);
  } catch (e) {
    fail('Merchant Login', e.response?.data?.error || e.message);
    return;
  }

  const mh = { Authorization: `Bearer ${merchantToken}`, 'Content-Type': 'application/json' };

  // ── Step 6: GET /api/merchant/profile ─────────────────────────────────────
  console.log('\n📋 Step 5: Profile API');
  try {
    const r = await axios.get(`${API}/merchant/profile`, { headers: mh });
    if (!r.data.user) throw new Error('Missing: user');
    if (!r.data.merchantProfile) throw new Error('Missing: merchantProfile');
    if (!r.data.account) throw new Error('Missing: account');
    if (!r.data.merchantProfile.apiKey) throw new Error('Missing: apiKey in profile');
    pass(`GET /merchant/profile (balance: ${r.data.account.balanceDisplay})`);
  } catch (e) {
    fail('GET /merchant/profile', e.response?.data?.error || e.message);
  }

  // ── Step 7: PATCH /api/merchant/profile ───────────────────────────────────
  try {
    const r = await axios.patch(`${API}/merchant/profile`, {
      businessName: 'AutoTest Biz',
      businessCategory: 'TECHNOLOGY',
      gstNumber: '22AAAAA0000A1Z5',
      businessAddress: '123 Test Street, TestCity'
    }, { headers: mh });
    if (r.data.profile?.businessName !== 'AutoTest Biz') throw new Error('businessName not saved');
    if (r.data.profile?.gstNumber !== '22AAAAA0000A1Z5') throw new Error('gstNumber not saved');
    pass('PATCH /merchant/profile (businessName, gstNumber updated)');
  } catch (e) {
    fail('PATCH /merchant/profile', e.response?.data?.error || e.message);
  }

  // ── Step 8: GET /api/merchant/stats ───────────────────────────────────────
  console.log('\n📋 Step 6: Stats API');
  try {
    const r = await axios.get(`${API}/merchant/stats`, { headers: mh });
    const fields = ['balanceCents','balanceDisplay','totalLinks','activeLinks','paidLinks','totalRevenueCents','monthlyRevenueCents','incomingCount'];
    fields.forEach(f => { if (r.data[f] === undefined) throw new Error(`Missing field: ${f}`); });
    pass(`GET /merchant/stats (balance: ${r.data.balanceDisplay}, links: ${r.data.totalLinks})`);
  } catch (e) {
    fail('GET /merchant/stats', e.response?.data?.error || e.message);
  }

  // ── Step 9: GET /api/merchant/transactions ────────────────────────────────
  console.log('\n📋 Step 7: Transactions API');
  try {
    const r = await axios.get(`${API}/merchant/transactions`, { headers: mh });
    if (!Array.isArray(r.data)) throw new Error('Response is not an array');
    pass(`GET /merchant/transactions (${r.data.length} entries)`);
  } catch (e) {
    fail('GET /merchant/transactions', e.response?.data?.error || e.message);
  }

  // ── Step 10: POST /api/merchant/payment-links ──────────────────────────────
  console.log('\n📋 Step 8: Payment Links API');
  let createdLinkId = null;
  let createdLinkCode = null;
  try {
    const r = await axios.post(`${API}/merchant/payment-links`, {
      title: 'Test Product',
      description: 'Automated test',
      amount: '199.99',
      expiresInHours: 24
    }, { headers: mh });
    if (!r.data.link?.id) throw new Error('Missing link.id');
    if (!r.data.link?.linkCode) throw new Error('Missing link.linkCode');
    if (r.data.link.status !== 'ACTIVE') throw new Error(`Status: ${r.data.link.status}`);
    if (r.data.link.amountCents !== 19999) throw new Error(`Amount cents: ${r.data.link.amountCents}`);
    createdLinkId = r.data.link.id;
    createdLinkCode = r.data.link.linkCode;
    pass(`POST /merchant/payment-links (code: ${createdLinkCode}, ₹${r.data.link.amountDisplay})`);
  } catch (e) {
    fail('POST /merchant/payment-links', e.response?.data?.error || e.message);
  }

  // ── Step 11: GET /api/merchant/payment-links ──────────────────────────────
  try {
    const r = await axios.get(`${API}/merchant/payment-links`, { headers: mh });
    if (!Array.isArray(r.data)) throw new Error('Not an array');
    const found = r.data.find(l => l.id === createdLinkId);
    if (!found) throw new Error('Created link not found in list');
    pass(`GET /merchant/payment-links (${r.data.length} total)`);
  } catch (e) {
    fail('GET /merchant/payment-links', e.response?.data?.error || e.message);
  }

  // ── Step 12: DELETE /api/merchant/payment-links/:id ───────────────────────
  if (createdLinkId) {
    try {
      const r = await axios.delete(`${API}/merchant/payment-links/${createdLinkId}`, { headers: mh });
      if (!r.data.message) throw new Error('No message in response');
      pass(`DELETE /merchant/payment-links/${createdLinkId}`);
    } catch (e) {
      fail('DELETE /merchant/payment-links', e.response?.data?.error || e.message);
    }
  }

  // ── Step 13: Validation: create link without title ────────────────────────
  try {
    await axios.post(`${API}/merchant/payment-links`, { amount: '100' }, { headers: mh });
    fail('Validation: no title should be rejected', 'No error was thrown');
  } catch (e) {
    if (e.response?.status === 400) pass('Validation: missing title rejected (400)');
    else fail('Validation: missing title', `Expected 400, got ${e.response?.status}`);
  }

  // ── Step 14: POST /api/merchant/regen-api-key ─────────────────────────────
  console.log('\n📋 Step 9: API Key');
  try {
    const r = await axios.post(`${API}/merchant/regen-api-key`, {}, { headers: mh });
    if (!r.data.apiKey?.startsWith('tpmp_')) throw new Error(`Bad format: ${r.data.apiKey}`);
    pass(`POST /merchant/regen-api-key (key: ${r.data.apiKey.slice(0,12)}...)`);
  } catch (e) {
    fail('POST /merchant/regen-api-key', e.response?.data?.error || e.message);
  }

  // ── Step 15: POST /api/merchant/change-password ───────────────────────────
  console.log('\n📋 Step 10: Change Password');
  const newPassword = 'NewTestPass456!';
  try {
    // Wrong current password
    try {
      await axios.post(`${API}/merchant/change-password`, {
        currentPassword: 'WrongPass!',
        newPassword: newPassword
      }, { headers: mh });
      fail('Change password with wrong current password', 'Should have returned 401');
    } catch (e2) {
      if (e2.response?.status === 401) pass('Wrong current password rejected (401)');
      else throw e2;
    }

    // Correct change
    const r = await axios.post(`${API}/merchant/change-password`, {
      currentPassword: testPassword,
      newPassword: newPassword
    }, { headers: mh });
    if (!r.data.message) throw new Error('No message in response');
    pass('POST /merchant/change-password (success)');

    // Verify new password works
    const loginR = await axios.post(`${API}/auth/login`, { email: testEmail, password: newPassword });
    merchantToken = loginR.data.token;
    pass('Login with new password verified');
  } catch (e) {
    fail('POST /merchant/change-password', e.response?.data?.error || e.message);
  }

  // ── Step 16: POST /api/merchant/withdraw (insufficient balance) ────────────
  console.log('\n📋 Step 11: Withdraw / Payout API');
  try {
    await axios.post(`${API}/merchant/withdraw`, {
      amount: '9999999',
      toAccountNumber: 'TP-00000001',
      description: 'Test'
    }, { headers: mh });
    fail('Withdraw insufficient balance', 'Should have returned 400');
  } catch (e) {
    if (e.response?.status === 400 && e.response.data.error?.toLowerCase().includes('insufficient')) {
      pass('Withdraw insufficient balance correctly rejected (400)');
    } else {
      fail('Withdraw insufficient balance', e.response?.data?.error || e.message);
    }
  }

  // Missing destination account
  try {
    await axios.post(`${API}/merchant/withdraw`, { amount: '10' }, { headers: mh });
    fail('Withdraw missing account', 'Should have returned 400');
  } catch (e) {
    if (e.response?.status === 400) pass('Withdraw without destination account rejected (400)');
    else fail('Withdraw missing account', e.response?.data?.error || e.message);
  }

  // ── Step 17: POST /api/merchant/refund (insufficient balance) ─────────────
  console.log('\n📋 Step 12: Refund API');
  try {
    await axios.post(`${API}/merchant/refund`, {
      amount: '9999999',
      toAccountNumber: 'TP-00000001',
      description: 'Test refund'
    }, { headers: { Authorization: `Bearer ${merchantToken}`, 'Content-Type': 'application/json' } });
    fail('Refund insufficient balance', 'Should have returned 400');
  } catch (e) {
    if (e.response?.status === 400 && e.response.data.error?.toLowerCase().includes('insufficient')) {
      pass('Refund insufficient balance correctly rejected (400)');
    } else {
      fail('Refund insufficient balance', e.response?.data?.error || e.message);
    }
  }

  // ── Step 18: Unauthorized access (no token) ────────────────────────────────
  console.log('\n📋 Step 13: Security / Auth Guards');
  const endpoints = [
    { method: 'get', url: `${API}/merchant/profile` },
    { method: 'get', url: `${API}/merchant/stats` },
    { method: 'get', url: `${API}/merchant/transactions` },
    { method: 'get', url: `${API}/merchant/payment-links` },
  ];
  for (const ep of endpoints) {
    try {
      await axios[ep.method](ep.url);
      fail(`${ep.method.toUpperCase()} ${ep.url} without token`, 'Should have returned 401');
    } catch (e) {
      if (e.response?.status === 401) {
        pass(`${ep.method.toUpperCase()} ${ep.url} → 401 (correct)`);
      } else {
        fail(`${ep.method.toUpperCase()} ${ep.url} without token`, `Expected 401, got ${e.response?.status}`);
      }
    }
  }

  // ── Step 19: Admin token cannot access MERCHANT routes ────────────────────
  console.log('\n📋 Step 14: Role Guard (admin blocked from merchant routes)');
  try {
    await axios.get(`${API}/merchant/profile`, { headers: { Authorization: `Bearer ${adminToken}` } });
    fail('Admin accessing /merchant/profile', 'Should have returned 403');
  } catch (e) {
    if (e.response?.status === 403) pass('Admin accessing merchant route → 403 Forbidden (correct)');
    else fail('Role Guard', `Expected 403, got ${e.response?.status}`);
  }

  // ── Final Summary ──────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════');
  console.log(`   ✅ ${results.passed} PASSED   |   ❌ ${results.failed} FAILED`);
  console.log('══════════════════════════════════════════════');
  if (results.errors.length > 0) {
    console.log('\n❌ ERRORS FOUND:');
    results.errors.forEach((e, i) => console.log(`  ${i + 1}. ${e}`));
  } else {
    console.log('\n🎉 All tests passed! Merchant system is fully operational.\n');
  }
}

run().catch(err => console.error('Test runner crashed:', err.message));
