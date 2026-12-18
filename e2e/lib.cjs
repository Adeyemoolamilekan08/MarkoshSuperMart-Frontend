// Small helpers shared by the browser tests. Plain Node, no test framework: `node e2e/run.cjs`.
const crypto = require('crypto');

const API = process.env.E2E_API || 'http://127.0.0.1:8000/api';
const APP = process.env.E2E_APP || 'http://127.0.0.1:5173';

async function api(method, path, { token, branch, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(branch ? { 'X-Branch-Id': String(branch) } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 300)}`);
  return json;
}

async function login(email, password) {
  const r = await api('POST', '/login', { body: { email, password } });
  return r.token;
}

// RFC 6238 code for a base32 secret (same algorithm as the server).
function totp(secret, offsetSteps = 0) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/=+$/, '')) bits += A.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const step = Math.floor(Date.now() / 30000) + offsetSteps;
  const msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step >>> 0, 4);
  const h = crypto.createHmac('sha1', key).update(msg).digest();
  const o = h[19] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1e6).padStart(6, '0');
}

let passed = 0; const failed = [];
async function step(name, fn, page) {
  try { await fn(); passed++; console.log('  ok  ', name); }
  catch (e) {
    failed.push(name);
    console.log('  FAIL', name, '\n      ', String(e.message).split('\n').slice(0, 4).join('\n       '));
    if (page) { const f = `e2e-fail-${failed.length}.png`; await page.screenshot({ path: f, fullPage: true }).catch(() => {}); console.log('       screenshot:', f); }
  }
}
const summary = () => { console.log(`\n${passed} passed, ${failed.length} failed`); if (failed.length) { console.log('Failed:', failed.join('; ')); process.exitCode = 1; } };

module.exports = { API, APP, api, login, totp, step, summary };
