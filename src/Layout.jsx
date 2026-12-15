import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, Banknote, LayoutDashboard, LogOut, Menu, Package, Receipt, RefreshCw, Settings, ShoppingCart, Tags, Truck, Users, Wifi, WifiOff, X, ClipboardList } from 'lucide-react';
import { api, getUser } from './api';
import { db } from './db';
import { syncPending, useOnline } from './sync';
import { brand } from './brand';
import { InstallButton } from './install';

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['owner', 'manager'] },
  { to: '/pos', label: 'Point of Sale', icon: ShoppingCart, roles: ['owner', 'manager', 'cashier'] },
  { to: '/products', label: 'Products', icon: Package, roles: ['owner', 'manager'] },
  { to: '/sales', label: 'Sales', icon: Receipt, roles: ['owner', 'manager', 'cashier'] },
  { to: '/categories', label: 'Categories', icon: Tags, roles: ['owner', 'manager'] },
  { to: '/suppliers', label: 'Suppliers', icon: Truck, roles: ['owner', 'manager'] },
  { to: '/purchases', label: 'Purchases', icon: ClipboardList, roles: ['owner', 'manager'] },
  { to: '/expenses', label: 'Expenses', icon: Banknote, roles: ['owner', 'manager'] },
  { to: '/reports', label: 'Reports', icon: BarChart3, roles: ['owner', 'manager'] },
  { to: '/employees', label: 'Employees', icon: Users, roles: ['owner'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['owner'] },
];

export default function Layout() {
  const user = getUser();
  const navigate = useNavigate();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const shopName = JSON.parse(localStorage.getItem('settings') || '{}').store_name || brand.name;
  const pending = useLiveQuery(() => db.sales.where('status').anyOf('pending', 'failed').count(), [], 0);

  useEffect(() => { syncPending(); }, [online]);

  const logout = async () => {
    try { await api.post('/logout'); } catch { /* offline logout still clears the device */ }
    localStorage.clear();
    navigate('/login');
  };

  const links = nav.filter((n) => n.roles.includes(user.role)).map(({ to, label, icon: Icon }) => (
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
          <div className="min-w-0 leading-tight"><p className="truncate text-sm font-medium">{user.name}</p><p className="text-xs capitalize text-slate-400">{user.role}</p></div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-black/30 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <button className="md:hidden" onClick={() => setOpen(true)}><Menu size={22} /></button>
          <p className="flex-1 truncate text-sm font-medium text-slate-700 md:hidden">{shopName}</p><div className="hidden flex-1 md:block" />
          <span className={`flex items-center gap-1 text-xs font-medium ${online ? 'text-teal-700' : 'text-amber-700'}`}>
            {online ? <Wifi size={16} /> : <WifiOff size={16} />} {online ? 'Online' : 'Offline'}
          </span>
          <button className="btn-ghost" onClick={syncPending} disabled={!online}>
            <RefreshCw size={14} /> {pending > 0 ? `Sync (${pending} pending)` : 'Synced'}
          </button>
          <InstallButton />
          <button className="btn-ghost" onClick={logout}><LogOut size={14} /></button>
        </header>
        <main className="flex-1 p-4"><Outlet /></main>
      </div>
    </div>
  );
}
