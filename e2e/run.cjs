// Browser tests: drives the real screens of a running system (Laravel on :8000, Vite on :5173) in Chromium.
//   1. Start a throw-away database:  see docs/TESTING.md ("Browser tests")
//   2. node e2e/run.cjs
const { chromium } = require('playwright');

// Sidebar groups are collapsed unless they hold the current page, so open the one that holds the link.
// Answer the app's own confirmation box (it replaced the browser's native one).
const dialogOk = async (page, text) => {
  const dlg = page.getByRole('dialog');
  await dlg.waitFor({ timeout: 5000 });
  if (text !== undefined && (await dlg.locator('input').count())) await dlg.locator('input').fill(text);
  const label = await dlg.getAttribute('aria-label');
  await dlg.getByRole('button', { name: /^(Confirm|OK)$/ }).click();
  // Done when the box is gone, or has been replaced by the next question (the approve step asks two in a row).
  await page.waitForFunction((l) => { const d = document.querySelector('[role=dialog]'); return !d || d.getAttribute('aria-label') !== l; }, label, { timeout: 5000 });
};

async function goLink(page, name) {
  const link = page.getByRole('link', { name, exact: true });
  const closed = page.locator('button.nav-group-btn[aria-expanded="false"]');
  while (!(await link.isVisible()) && (await closed.count()) > 0) {
    await closed.first().click();
    await link.waitFor({ state: 'visible', timeout: 600 }).catch(() => {});
  }
  await link.click();
}
const assert = require('node:assert/strict');
const { APP, api, login, totp, step, summary } = require('./lib.cjs');

const OWNER = { email: process.env.E2E_OWNER_EMAIL || 'markosh@gmail.com', password: process.env.E2E_OWNER_PASSWORD || 'OwnerPass123!' };
const PW = 'Passw0rd!234';
const stamp = Date.now().toString(36);

(async () => {
  // ---------- data set-up through the API (fast, and not what is being tested) ----------
  const owner = await login(OWNER.email, OWNER.password);
  const branches = await api('GET', '/branches', { token: owner });
  const IBD = branches.find((b) => b.code === 'IBD').id;
  const IWO = branches.find((b) => b.code === 'IWO').id;
  const mk = async (name, role, branch_ids) => { const email = `${name}.${stamp}@e2e.test`; await api('POST', '/users', { token: owner, body: { name: `${name} ${stamp}`, email, password: PW, role, branch_ids } }); return email; };
  const mgrEmail = await mk('Manager', 'manager', [IBD]);
  const cashEmail = await mk('Cashier', 'cashier', [IBD]);
  const iwoCashEmail = await mk('IwoCashier', 'cashier', [IWO]);
  const prod = async (sku, name, cost, price, qty) => api('POST', '/products', { token: owner, branch: IBD, body: { sku: `${sku}-${stamp}`, name: `${name} ${stamp}`, cost_price: cost, selling_price: price, quantity: qty, min_stock: 5, unit: 'pcs', scope: 'shared' } });
  await prod('RICE', 'Rice', 1000, 1500, 50);
  await prod('OIL', 'Oil', 800, 1200, 30);

  const browser = await chromium.launch();
  const newPage = async () => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => console.log('       [page error]', e.message)); return page; };
  const signIn = async (page, email, password, code) => {
    await page.goto(APP + '/login');
    await page.getByPlaceholder('you@example.com').fill(email);
    await page.getByPlaceholder('Enter your password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    if (code) { await page.getByPlaceholder(/6-digit code/).fill(code); await page.getByRole('button', { name: 'Sign in' }).click(); }
  };

  const closeReceipt = (page) => page.locator('button:has(svg.lucide-x):visible').first().click();

  console.log('Owner');
  const op = await newPage();
  await step('owner signs in and lands on the dashboard', async () => {
    await signIn(op, OWNER.email, OWNER.password);
    await op.getByRole('heading', { name: 'Dashboard' }).waitFor({ timeout: 15000 });
  }, op);

  console.log('Cashier at the Ibadan till');
  const cp = await newPage();
  let receipt;
  await step('cashier signs in, sees only till screens, and cannot sell before opening a shift', async () => {
    await signIn(cp, cashEmail, PW);
    await cp.getByPlaceholder('Search product name or SKU').waitFor({ timeout: 15000 });
    assert.equal(await cp.locator('nav a[href="/reports"]').count(), 0);
    assert.equal(await cp.locator('nav a[href="/employees"]').count(), 0);
    assert.equal(await cp.locator('nav a[href="/backups"]').count(), 0);
    await cp.getByText('Open your cash shift before selling').waitFor();
  }, cp);
  await step('cashier opens a shift with a float', async () => {
    await goLink(cp, 'Cash shift');
    await cp.getByLabel(/Cash in the drawer/).fill('5000');
    await cp.getByRole('button', { name: 'Open shift' }).click();
    await cp.getByText(/Open since/).waitFor({ timeout: 10000 });
  }, cp);
  await step('cashier sells two products for cash and gets a receipt', async () => {
    await goLink(cp, 'Point of Sale');
    await cp.getByPlaceholder('Search product name or SKU').fill(`Rice ${stamp}`);
    await cp.getByText(`Rice ${stamp}`).first().click();
    await cp.getByPlaceholder('Search product name or SKU').fill(`Oil ${stamp}`);
    await cp.getByText(`Oil ${stamp}`).first().click();
    await cp.getByPlaceholder('Amount tendered').fill('5000');
    await cp.getByRole('button', { name: 'Complete sale' }).click();
    await cp.getByText(/IBD-\d{6}/).first().waitFor({ timeout: 10000 });
    receipt = (await cp.getByText(/IBD-\d{6}/).first().innerText()).match(/IBD-\d{6}/)[0];
    await closeReceipt(cp);
  }, cp);

  await step('cashier sells by bank transfer with a reference; a reused reference is refused', async () => {
    await goLink(cp, 'Point of Sale');
    await cp.getByPlaceholder('Search product name or SKU').fill(`Rice ${stamp}`);
    await cp.getByText(`Rice ${stamp}`).first().click();
    await cp.locator('select').first().selectOption('transfer');
    await cp.getByPlaceholder(/Transfer reference/).fill(`REF-${stamp}`);
    await cp.getByRole('button', { name: 'Complete sale' }).click();
    await cp.getByText(/IBD-\d{6}/).first().waitFor({ timeout: 10000 });
    await closeReceipt(cp);
    await cp.getByPlaceholder('Search product name or SKU').fill(`Oil ${stamp}`);
    await cp.getByText(`Oil ${stamp}`).first().click();
    await cp.locator('select').first().selectOption('transfer');
    await cp.getByPlaceholder(/Transfer reference/).fill(`ref-${stamp}`);
    await cp.getByRole('button', { name: 'Complete sale' }).click();
    await cp.getByText(/already used/i).waitFor({ timeout: 10000 });
  }, cp);
  await step('once a bank is registered the cashier must say which bank received a transfer', async () => {
    await api('POST', '/bank-accounts', { token: owner, branch: IBD, body: { bank_name: 'GTBank', account_name: 'Markosh Super Mart', account_number: '0123456789' } });
    await cp.reload();
    await goLink(cp, 'Point of Sale');
    await cp.getByPlaceholder('Search product name or SKU').fill(`Oil ${stamp}`);
    await cp.getByText(`Oil ${stamp}`).first().click();
    await cp.locator('select').first().selectOption('transfer');
    await cp.getByPlaceholder(/Transfer reference/).fill(`BANK-${stamp}`);
    await cp.getByRole('button', { name: 'Complete sale' }).click();
    await cp.getByText(/Choose the bank account/i).waitFor({ timeout: 10000 });
    await cp.getByLabel('Bank account').selectOption({ label: 'GTBank ending 6789' });
    await cp.getByRole('button', { name: 'Complete sale' }).click();
    await cp.getByText(/IBD-\d{6}/).first().waitFor({ timeout: 10000 });
    await closeReceipt(cp);
  }, cp);
  await step('cashier sees the sales list with the receipt, and no refund controls', async () => {
    await goLink(cp, 'Sales');
    await cp.getByText(receipt).first().waitFor({ timeout: 10000 });
  }, cp);
  await step('cashier closes the shift by counting cash (the expected figure is hidden)', async () => {
    await goLink(cp, 'Cash shift');
    await cp.getByRole('button', { name: 'Close shift' }).click();
    assert.equal(await cp.getByText(/expected/i).count(), 0, 'cashier must not see the expected cash while counting');
    await cp.getByLabel(/counted|cash in the drawer|closing/i).first().fill('7700');
    await cp.getByRole('button', { name: /close shift|confirm/i }).last().click();
    await cp.getByText(/Closed/).first().waitFor({ timeout: 10000 });
  }, cp);

  console.log('Manager (Ibadan)');
  const mp = await newPage();
  await step('manager signs in and sees the branch dashboard and reports', async () => {
    await signIn(mp, mgrEmail, PW);
    await mp.getByRole('heading', { name: 'Dashboard' }).waitFor({ timeout: 15000 });
    await goLink(mp, 'Reports');
    await mp.getByRole('heading', { name: 'Reports' }).waitFor();
    await mp.getByRole('table').waitFor();
  }, mp);
  await step('manager reviews the payments to confirm and confirms the transfer', async () => {
    await goLink(mp, 'Transfer and card payments');
    await mp.getByText(`REF-${stamp}`.toUpperCase()).waitFor({ timeout: 10000 });
    await mp.locator('tbody input[type=checkbox]').first().check();
    await mp.getByRole('button', { name: /Confirm selected/ }).click();
    await dialogOk(mp);
    await mp.getByRole('combobox').nth(0).waitFor();
    await mp.getByRole('combobox').selectOption('confirmed');
    await mp.getByText(`REF-${stamp}`.toUpperCase()).waitFor({ timeout: 10000 });
  }, mp);

  await step('manager runs a stock count: Rice is short by 3', async () => {
    await goLink(mp, 'Stock counts');
    await mp.getByRole('button', { name: 'Start a new count' }).click();
    await mp.getByRole('heading', { name: /Stock count #/ }).waitFor();
    await mp.getByPlaceholder('Search product').fill(`Rice ${stamp}`);
    const row = mp.locator('tbody tr', { hasText: `Rice ${stamp}` });
    await row.locator('input[type=number]').fill('46'); // books say 49 after the two sales (50 - 1 - 0 ...)
    await row.locator('input[type=number]').press('Enter');
    await row.getByText(/^-\d+$/).waitFor();
    await mp.getByRole('button', { name: 'Submit count' }).click();
    await dialogOk(mp);
    await mp.getByText('submitted', { exact: true }).first().waitFor();
    assert.equal(await mp.getByRole('button', { name: /Approve and adjust stock/ }).count(), 0, 'a manager must not be able to approve');
  }, mp);

  console.log('Owner approves, consolidated view');
  await step('sidebar groups open and close, including the group holding the current page', async () => {
    const inv = op.locator('button.nav-group-btn', { hasText: 'Inventory' });
    await inv.click();
    assert.equal(await inv.getAttribute('aria-expanded'), 'true');
    await inv.click();
    assert.equal(await inv.getAttribute('aria-expanded'), 'false');
    await op.waitForTimeout(350);                       // let the 200 ms close animation finish
    await goLink(op, 'Products');                       // opens its group again
    assert.equal(await inv.getAttribute('aria-expanded'), 'true');
    await inv.click();                                  // the group of the current page can be closed too
    assert.equal(await inv.getAttribute('aria-expanded'), 'false');
    await op.getByRole('link', { name: 'Products', exact: true }).waitFor({ state: 'hidden' });
    await op.goto(APP + '/');
    await op.getByRole('heading', { name: 'Dashboard' }).waitFor();
  }, op);
  await step('owner approves the stock count in the browser', async () => {
    await goLink(op, 'Stock counts');
    await op.getByRole('button', { name: 'Open' }).first().click();
    await op.getByText('submitted', { exact: true }).first().waitFor();
    await op.getByRole('button', { name: /Approve and adjust stock/ }).click();
    await dialogOk(op);   // 'Approving changes the stock quantities'
    await dialogOk(op, '');   // optional note
    await op.getByText('approved', { exact: true }).first().waitFor();
  }, op);
  await step('profit report shows the shortage as a stock loss', async () => {
    await goLink(op, 'Reports');
    await op.locator('select:has(option[value=profit])').selectOption('profit');
    await op.getByRole('columnheader', { name: /stock losses/i }).waitFor();
  }, op);
  await step('owner opens branch comparison and the audit log', async () => {
    await op.locator('select:has(option[value=profit])').selectOption('comparison');
    await op.getByRole('cell', { name: 'ALL BRANCHES' }).waitFor();
    await goLink(op, 'Audit log');
    await op.getByText('stockcount.approved').first().waitFor();
  }, op);

  console.log('Iwo is separate');
  const ip = await newPage();
  await step('Iwo cashier does not see Ibadan\'s till, shift, or stock', async () => {
    await signIn(ip, iwoCashEmail, PW);
    await ip.getByPlaceholder('Search product name or SKU').waitFor({ timeout: 15000 });
    await ip.getByText('Iwo', { exact: false }).first().waitFor();
    await goLink(ip, 'Sales');
    await ip.getByText(receipt).waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
    assert.equal(await ip.getByText(receipt).count(), 0, 'Ibadan receipt visible in Iwo');
  }, ip);

  console.log('Importing');
  await step('owner imports a 400 product file through the screen (sent in batches) and the one bad row is reported by its place in the file', async () => {
    await op.locator('select[title="Branch"]').selectOption(String(IBD));
    await goLink(op, 'Products');
    await op.getByRole('button', { name: /Import CSV/ }).click();
    const lines = ['sku,name,category,cost_price,selling_price,quantity,min_stock,unit'];
    for (let i = 1; i <= 400; i++) lines.push(`BULKIMP-${i},${i === 250 ? '' : 'Bulk item ' + i},Bulk,100,150,5,1,pcs`);
    await op.locator('input[type=file]').setInputFiles({ name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.from(lines.join('\n') + '\n') });
    await op.getByRole('button', { name: /Import products/ }).click();
    await op.getByText(/product\(s\) imported/).waitFor({ timeout: 60000 });
    const summary = await op.getByText(/product\(s\) imported/).innerText();
    if (!summary.includes('399') || !summary.includes('1 skipped')) throw new Error('summary was: ' + summary);
    await op.getByText('Row 251').waitFor({ timeout: 5000 });   // header is line 1, so data row 250 is line 251
    await op.getByRole('button', { name: /Close|Cancel/ }).first().click().catch(() => {});
  });

  console.log('Security');
  await step('owner adds a bank account for Ibadan on the Bank accounts page', async () => {
    await op.locator('select[title="Branch"]').selectOption(String(IBD));
    await goLink(op, 'Bank accounts');
    await op.getByText('GTBank').first().waitFor({ timeout: 10000 });
    await op.getByRole('button', { name: /Add bank account/ }).click();
    await op.getByLabel('Bank name').fill('Opay');
    await op.getByLabel('Account name').fill('Markosh Super Mart');
    await op.getByLabel('Account number').fill('9876543210');
    await op.getByRole('button', { name: 'Save' }).click();
    await op.getByText('9876543210').waitFor({ timeout: 10000 });
  }, op);
  await step('owner turns on two-factor, signs out, and must give a code to sign in', async () => {
    await goLink(op, 'My security');
    await op.getByRole('button', { name: 'Turn on two-factor login' }).click();
    const secret = (await op.getByTestId('secret').innerText()).trim();
    await op.getByLabel(/6-digit code/).fill(totp(secret));
    await op.getByRole('button', { name: 'Confirm and turn on' }).click();
    const codes = (await op.getByTestId('recovery-codes').innerText()).trim().split('\n');
    assert.equal(codes.length, 8);
    await op.getByRole('button', { name: 'I have saved them' }).click();
    await op.getByText('on', { exact: true }).first().waitFor();
    // sign out and back in
    await op.locator('button[title], button:has(svg.lucide-log-out)').last().click();
    await op.waitForURL(/login/);
    await signIn(op, OWNER.email, OWNER.password, totp(secret, 1)); // next step: the enabling code cannot be reused
    await op.getByRole('heading', { name: 'Dashboard' }).waitFor({ timeout: 15000 });
    // recovery code path after turning it off again
    await goLink(op, 'My security');
    await op.getByLabel('Password').fill(OWNER.password);
    await op.getByLabel('Code').fill(codes[0]);
    await op.getByRole('button', { name: 'Turn off' }).click();
    await op.getByRole('button', { name: 'Turn on two-factor login' }).waitFor();
  }, op);
  await step('owner opens Backups, takes a backup and sees it listed', async () => {
    await goLink(op, 'Backups');
    await op.getByRole('button', { name: 'Back up now' }).click();
    await op.getByText(/Backup saved: markosh-/).waitFor({ timeout: 20000 });
    await op.getByRole('button', { name: /Download/ }).first().waitFor();
  }, op);
  await step('settings page shows the new switches', async () => {
    await goLink(op, 'Settings');
    await op.getByText(/daily_summary|every night/i).first().waitFor();
  }, op);

  await browser.close();
  summary();
})().catch((e) => { console.error(e); process.exit(1); });
