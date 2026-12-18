import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api, errorText, getUser } from '../api';
import { Field } from '../ui';

/** Each person can switch on two-factor login (an authenticator app). Strongly recommended for the owner, who can see every branch. */
export default function Security() {
  const [on, setOn] = useState(!!getUser()?.two_factor);
  const [setup, setSetup] = useState(null); // { secret, uri, qr }
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState(null);
  const [off, setOff] = useState({ password: '', code: '' });
  const [error, setError] = useState('');

  const remember = (v) => { setOn(v); const u = getUser(); if (u) localStorage.setItem('user', JSON.stringify({ ...u, two_factor: v })); };
  const start = async () => {
    try { setError(''); const { data } = await api.post('/me/two-factor/setup'); setSetup({ ...data, qr: await QRCode.toDataURL(data.uri, { width: 200, margin: 1 }) }); } catch (e) { setError(errorText(e)); }
  };
  const confirm = async (e) => {
    e.preventDefault();
    try { setError(''); const { data } = await api.post('/me/two-factor/confirm', { code }); setCodes(data.recovery_codes); setSetup(null); setCode(''); remember(true); } catch (err) { setError(errorText(err)); }
  };
  const disable = async (e) => {
    e.preventDefault();
    try { setError(''); await api.post('/me/two-factor/disable', off); setOff({ password: '', code: '' }); remember(false); } catch (err) { setError(errorText(err)); }
  };

  return (
    <div className="max-w-lg space-y-4">
      <h1 className="text-xl font-semibold">My security</h1>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {codes && (
        <div className="card space-y-2 border-amber-300 bg-amber-50">
          <p className="font-medium">Save these recovery codes now. They are shown only once.</p>
          <p className="text-sm">Each code works one time if you lose your phone. Keep them somewhere safe, not on the same phone.</p>
          <pre className="rounded bg-white p-2 text-sm" data-testid="recovery-codes">{codes.join('\n')}</pre>
          <button className="btn-ghost" onClick={() => setCodes(null)}>I have saved them</button>
        </div>
      )}
      {!on && !setup && (
        <div className="card space-y-2">
          <p>Two-factor login is <b>off</b>. When it is on, signing in also needs a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator or Authy), so a stolen password is not enough.</p>
          <button className="btn" onClick={start}>Turn on two-factor login</button>
        </div>
      )}
      {setup && (
        <form onSubmit={confirm} className="card space-y-3">
          <p className="text-sm">1. Open your authenticator app and scan this picture, or type the key by hand.</p>
          <img src={setup.qr} alt="QR code" width="200" height="200" />
          <p className="break-all rounded bg-slate-50 p-2 font-mono text-sm" data-testid="secret">{setup.secret}</p>
          <Field label="2. Type the 6-digit code the app shows" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} required />
          <button className="btn w-full">Confirm and turn on</button>
        </form>
      )}
      {on && (
        <form onSubmit={disable} className="card space-y-3">
          <p>Two-factor login is <b className="text-emerald-700">on</b>.</p>
          <p className="text-sm text-slate-500">To turn it off, enter your password and a current code.</p>
          <Field label="Password" type="password" value={off.password} onChange={(e) => setOff({ ...off, password: e.target.value })} required />
          <Field label="Code" inputMode="numeric" value={off.code} onChange={(e) => setOff({ ...off, code: e.target.value })} required />
          <button className="btn-ghost w-full">Turn off</button>
        </form>
      )}
    </div>
  );
}
