import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, Eye, EyeOff, Lock, Mail, MapPin, PackageCheck, ShoppingCart, WifiOff } from 'lucide-react';
import { api, errorText, initBranch } from '../api';
import { brand } from '../brand';
import { refreshProducts } from '../sync';

const points = [
  [ShoppingCart, 'Fast checkout', 'Sell, take payment and print receipts in a few taps.'],
  [PackageCheck, 'Stock you can trust', 'Every delivery, sale and return is recorded.'],
  [BarChart3, 'Know your profit', 'Daily sales, expenses and reports for the owner.'],
  [WifiOff, 'Works offline', 'Keep selling when the network is down. It syncs later.'],
];

const Logo = ({ className = 'h-11 w-11' }) => (
  <div className={`flex items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm ${className}`}>
    <ShoppingCart size={22} />
  </div>
);

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = challenge ? await api.post('/login/two-factor', { challenge, code }) : await api.post('/login', form);
      if (data.two_factor_required) { setChallenge(data.challenge); setCode(''); return; }
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      sessionStorage.setItem('signed_in', String(data.user.id));
      initBranch(data.user);
      await refreshProducts();
      navigate(data.user.permissions.includes('dashboard.view') ? '/' : '/pos');
    } catch (err) {
      const msg = errorText(err);
      if (challenge && /expired|Too many/.test(msg)) { setChallenge(null); setCode(''); }
      setError(navigator.onLine ? msg : 'You need an internet connection for the first login.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-teal-950 via-teal-800 to-teal-600 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-28 -top-28 h-80 w-80 rounded-full bg-white/10" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-3">
          <Logo className="h-12 w-12" />
          <div>
            <p className="text-xl font-semibold leading-tight">{brand.name}</p>
            <p className="text-sm text-teal-100">{brand.subtitle}</p>
          </div>
        </div>
        <div className="relative max-w-md space-y-8">
          <h2 className="text-4xl font-semibold leading-tight">Run the whole shop from one place.</h2>
          <ul className="space-y-5">
            {points.map(([Icon, title, text]) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15"><Icon size={20} /></span>
                <span><span className="block font-medium">{title}</span><span className="text-sm text-teal-100">{text}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative flex items-center gap-2 text-sm text-teal-100"><MapPin size={16} /> {brand.address}</p>
      </aside>

      <main className="flex items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white"><ShoppingCart size={22} /></div>
            <div>
              <p className="text-lg font-semibold leading-tight text-teal-900">{brand.name}</p>
              <p className="text-xs text-slate-500">{brand.address}</p>
            </div>
          </div>

          <h1 className="text-2xl font-semibold text-slate-900">Welcome back</h1>
          <p className="mb-6 mt-1 text-sm text-slate-500">Sign in to {brand.name} to continue.</p>

          <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {challenge ? (
              <label className="block text-sm font-medium text-slate-700">Code from your authenticator app
                <input className="input mt-1" inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="6-digit code, or a recovery code" value={code} onChange={(e) => setCode(e.target.value)} required />
              </label>
            ) : <>
            <label className="block text-sm font-medium text-slate-700">Email
              <span className="relative mt-1 block">
                <Mail size={16} className="absolute left-3 top-3 text-slate-400" />
                <input className="input" style={{ paddingLeft: 40 }} type="email" autoComplete="username" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </span>
            </label>
            <label className="block text-sm font-medium text-slate-700">Password
              <span className="relative mt-1 block">
                <Lock size={16} className="absolute left-3 top-3 text-slate-400" />
                <input className="input" style={{ paddingLeft: 40, paddingRight: 40 }} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
                <button type="button" className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            </>}
            <button className="btn w-full py-2.5" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
          </form>
          <p className="mt-6 text-center text-xs text-slate-400">Authorised staff only. {brand.name}.</p>
        </div>
      </main>
    </div>
  );
}
