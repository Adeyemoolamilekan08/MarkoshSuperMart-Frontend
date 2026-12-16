import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, Banknote, ArrowLeftRight, Building2, LayoutDashboard, LogOut, Menu, Package, Receipt, RefreshCw, Settings, ShoppingCart, Tags, Truck, Users, Wifi, WifiOff, X, ClipboardList } from 'lucide-react';
import { api, can, getBranch, getBranchId, getUser } from './api';
import { db } from './db';
import { ensureCacheOwner, syncPending, useOnline } from './sync';
import { brand } from './brand';

// Each screen is listed with the permission that unlocks it (not a role name).
const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view' },
  { to: '/pos', label: 'Point of Sale', icon: ShoppingCart, perm: 'sales.create' },
  { to: '/products', label: 'Products', icon: Package, perm: 'products.manage' },
  { to: '/transfers', label: 'Stock transfers', icon: ArrowLeftRight, perm: 'transfer.request' },
  { to: '/sales', label: 'Sales', icon: Receipt, perm: 'sales.view' },
  { to: '/categories', label: 'Categories', icon: Tags, perm: 'products.manage' },
  { to: '/suppliers', label: 'Suppliers', icon: Truck, perm: 'suppliers.manage' },
  { to: '/purchases', label: 'Purchases', icon: ClipboardList, perm: 'purchases.manage' },
  { to: '/expenses', label: 'Expenses', icon: Banknote, perm: 'expenses.manage' },
  { to: '/reports', label: 'Reports', icon: BarChart3, perm: 'reports.view' },
  { to: '/branches', label: 'Branches', icon: Building2, perm: 'branches.manage' },
  { to: '/employees', label: 'Employees', icon: Users, perm: 'users.manage' },
  { to: '/settings', label: 'Settings', icon: Settings, perm: 'settings.manage' },
];

// Pages that make sense across all branches at once (owner only). Everything else needs one branch chosen.
const allBranchPages = ['/', '/reports', '/branches', '/employees', '/settings'];

export default function Layout() {
  const user = getUser();
  const navigate = useNavigate();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const shopName = JSON.parse(localStorage.getItem('settings') || '{}').store_name || brand.name;
  const location = useLocation();
  const branch = getBranch();
  const branchId = getBranchId();
  const needsBranch = branchId === null && !allBranchPages.includes(location.pathname);
  const pending = useLiveQuery(() => db.sales.where('status').anyOf('pending', 'failed').count(), [], 0);

  useEffect(() => { syncPending(); }, [online]);

  useEffect(() => { ensureCacheOwner(); }, [branchId]);

  const switchBranch = (value) => {
    localStorage.setItem('branch_id', value);
    window.location.assign(location.pathname); // reload so no screen keeps data from the previous branch
  };

  const logout = async () => {
    const queued = await db.sales.where('status').anyOf('pending', 'failed').count();
    if (queued && !window.confirm(`${queued} sale(s) have not synced yet. They will stay on this device and send when you sign in again with the same account. Log out anyway?`)) return;
    try { await api.post('/logout'); } catch { /* offline logout still clears the device */ }
    await db.products.clear(); // the product cache never outlives the session that loaded it
    localStorage.clear();      // queued sales stay in IndexedDB, labelled with their own user and branch
    navigate('/login');
  };

  const links = nav.filter((n) => can(n.perm)).map(({ to, label, icon: Icon }) => (
    <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
      className={({ isActive }) => `flex items-center gap-3 rounded-md px-3 py-2 text-sm ${isActive ? 'bg-teal-50 font-medium text-teal-800' : 'text-slate-600 hover:bg-slate-100'}`}>
      <Icon size={18} /> {label}
    </NavLink>
  ));

  return (
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-30 w-60 transform border-r border-slate-200 bg-white p-4 transition-transform flex flex-col md:static md:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white"><ShoppingCart size={18} /></div>
            <div className="leading-tight"><p className="text-sm font-semibold text-teal-900">{shopName}</p><p className="text-[11px] text-slate-400">Store system</p></div>
          </div>
          <button className="md:hidden" onClick={() => setOpen(false)}><X size={20} /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto">{links}</nav>
        <div className="mt-4 flex items-center gap-2.5 border-t border-slate-100 pt-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800">{user.name?.[0]?.toUpperCase()}</div>
          <div className="min-w-0 leading-tight"><p className="truncate text-sm font-medium">{user.name}</p><p className="text-xs text-slate-400">{user.role_label || user.role}{branch ? ` · ${branch.name}` : user.all_branches ? ' · All branches' : ''}</p></div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-black/30 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <button className="md:hidden" onClick={() => setOpen(true)}><Menu size={22} /></button>
          <p className="flex-1 truncate text-sm font-medium text-slate-700 md:hidden">{shopName}</p><div className="hidden flex-1 md:block" />
          {(user.branches.length > 1 || user.all_branches) ? (
            <select className="input w-auto py-1 text-sm" value={branchId ?? ''} onChange={(e) => switchBranch(e.target.value)} title="Branch">
              {user.all_branches && <option value="">All branches</option>}
              {user.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          ) : <span className="rounded bg-teal-50 px-2 py-1 text-xs font-medium text-teal-800">{branch?.name}</span>}
          <span className={`flex items-center gap-1 text-xs font-medium ${online ? 'text-teal-700' : 'text-amber-700'}`}>
            {online ? <Wifi size={16} /> : <WifiOff size={16} />} {online ? 'Online' : 'Offline'}
          </span>
          <button className="btn-ghost" onClick={syncPending} disabled={!online}>
            <RefreshCw size={14} /> {pending > 0 ? `Sync (${pending} pending)` : 'Synced'}
          </button>
                    <button className="btn-ghost" onClick={logout}><LogOut size={14} /></button>
        </header>
        <main className="flex-1 p-4">
          {needsBranch
            ? <p className="rounded bg-amber-50 p-4 text-sm text-amber-800">Choose a branch from the selector at the top to use this page. It works inside one branch at a time.</p>
            : <Outlet />}
        </main>
      </div>
    </div>
  );
}
