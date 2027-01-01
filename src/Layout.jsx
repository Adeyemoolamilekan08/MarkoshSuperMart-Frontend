import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Landmark, ChevronDown, BarChart3, Banknote, ArrowLeftRight, Building2, LayoutDashboard, LogOut, Menu, Package, Receipt, RefreshCw, Settings, ShoppingCart, Tags, Truck, Users, Wifi, WifiOff, X, ClipboardList, TrendingUp, UserRound, Wallet, ScrollText, ClipboardCheck, CreditCard, Tag, ShoppingBasket, Target, DatabaseBackup, ShieldCheck } from 'lucide-react';
import { api, can, getBranch, getBranchId, getUser } from './api';
import { db } from './db';
import { ensureCacheOwner, refreshProducts, syncPending, useOnline, queuedFor } from './sync';
import { brand } from './brand';
import { DialogHost, confirmBox } from './ui';
import { InstallButton } from './install';

// Each screen is listed with the permission that unlocks it (not a role name). Groups only organise the sidebar.
const top = { to: '/', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view' };
const groups = [
  { name: 'Sales', icon: ShoppingCart, items: [
    { to: '/pos', label: 'Point of Sale', icon: ShoppingCart, perm: 'sales.create' },
    { to: '/sales', label: 'Sales', icon: Receipt, perm: 'sales.view' },
    { to: '/customers', label: 'Customers', icon: UserRound, perm: 'customers.manage' },
    { to: '/shift', label: 'Cash shift', icon: Wallet, perm: 'shift.manage' },
    { to: '/promotions', label: 'Promotions', icon: Tags, perm: 'discount.apply' },
    { to: '/payments', label: 'Transfer and card payments', icon: CreditCard, perm: 'payments.reconcile' },
  ] },
  { name: 'Inventory', icon: Package, items: [
    { to: '/products', label: 'Products', icon: Package, perm: 'products.manage' },
    { to: '/categories', label: 'Categories', icon: Tags, perm: 'products.manage' },
    { to: '/transfers', label: 'Stock transfers', icon: ArrowLeftRight, perm: 'transfer.request' },
    { to: '/stock-counts', label: 'Stock counts', icon: ClipboardCheck, perm: 'stock.count' },
    { to: '/price-requests', label: 'Price requests', icon: Tag, perm: 'products.manage' },
    { to: '/reorder', label: 'Reorder suggestions', icon: ShoppingBasket, perm: 'purchases.manage' },
  ] },
  { name: 'Purchasing', icon: Truck, items: [
    { to: '/suppliers', label: 'Suppliers', icon: Truck, perm: 'suppliers.manage' },
    { to: '/purchases', label: 'Purchases', icon: ClipboardList, perm: 'purchases.manage' },
  ] },
  { name: 'Finance and reports', icon: TrendingUp, items: [
    { to: '/expenses', label: 'Expenses', icon: Banknote, perm: 'expenses.manage' },
    { to: '/finance', label: 'Profit and loss', icon: TrendingUp, perm: 'finance.view' },
    { to: '/reports', label: 'Reports', icon: BarChart3, perm: 'reports.view' },
    { to: '/targets', label: 'Targets and commission', icon: Target, perm: 'targets.view' },
  ] },
  { name: 'Administration', icon: Building2, items: [
    { to: '/banks', label: 'Bank accounts', icon: Landmark, perm: 'banks.manage' },
    { to: '/branches', label: 'Branches', icon: Building2, perm: 'branches.manage' },
    { to: '/employees', label: 'Employees', icon: Users, perm: 'users.manage' },
    { to: '/audit', label: 'Audit log', icon: ScrollText, perm: 'audit.view' },
    { to: '/backups', label: 'Backups', icon: DatabaseBackup, perm: 'system.manage' },
    { to: '/settings', label: 'Settings', icon: Settings, perm: 'settings.manage' },
  ] },
];
const security = { to: '/security', label: 'My security', icon: ShieldCheck, perm: null };
const nav = [top, ...groups.flatMap((g) => g.items), security];

// Pages that make sense across all branches at once (owner only). Everything else needs one branch chosen.
const allBranchPages = ['/', '/finance', '/reports', '/branches', '/employees', '/audit', '/settings', '/backups', '/security'];

export default function Layout() {
  const user = getUser();
  const navigate = useNavigate();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState(null);
  // Send waiting sales, then pull the latest products, prices and bank accounts, and say when it finished.
  const syncNow = async () => {
    setSyncing(true);
    try { await syncPending(); await refreshProducts(); setLastSync(new Date()); } catch { /* the label keeps showing what is still waiting */ } finally { setSyncing(false); }
  };
  const shopName = JSON.parse(localStorage.getItem('settings') || '{}').store_name || brand.name;
  const location = useLocation();
  const branch = getBranch();
  const branchId = getBranchId();
  const needsBranch = branchId === null && !allBranchPages.includes(location.pathname);
  const pending = useLiveQuery(() => queuedFor(user?.id), [user?.id], 0);
  const attention = useLiveQuery(() => db.sales.where('status').anyOf('rejected', 'attention').filter((s) => s.user_id === user?.id).count(), [user?.id], 0);
  const [skew, setSkew] = useState(Number(localStorage.getItem('clock_skew') || 0));
  useEffect(() => { const h = () => setSkew(Number(localStorage.getItem('clock_skew') || 0)); window.addEventListener('clock-checked', h); return () => window.removeEventListener('clock-checked', h); }, []);

  useEffect(() => { syncPending(); }, [online]);

  useEffect(() => { ensureCacheOwner(); }, [branchId]);

  const switchBranch = (value) => {
    localStorage.setItem('branch_id', value);
    window.location.assign(location.pathname); // reload so no screen keeps data from the previous branch
  };

  const logout = async () => {
    const queued = await db.sales.where('status').anyOf('pending', 'rejected', 'attention').count();
    if (queued && !await confirmBox(`${queued} sale(s) have not synced yet or need attention. They will stay on this device and send when you sign in again with the same account. Log out anyway?`)) return;
    try { await api.post('/logout'); } catch { /* offline logout still clears the device */ }
    await db.products.clear(); // the product cache never outlives the session that loaded it
    sessionStorage.clear();
    localStorage.clear();      // queued sales stay in IndexedDB, labelled with their own user and branch
    navigate('/login');
  };

  const allowed = (n) => !n.perm || can(n.perm);
  const visibleGroups = groups.map((g) => ({ ...g, items: g.items.filter(allowed) })).filter((g) => g.items.length > 0);
  const activeGroup = visibleGroups.find((g) => g.items.some((i) => location.pathname === i.to || location.pathname.startsWith(`${i.to}/`)))?.name;
  // Groups the person opened or closed by hand; the group holding the current page is always open.
  const [manual, setManual] = useState(() => { try { return JSON.parse(localStorage.getItem('nav_open') || '{}'); } catch { return {}; } });
  // A group is open if the person opened it, or if it holds the current page and was not closed by hand. Any group can be closed.
  const isOpen = (name) => manual[name] ?? name === activeGroup;
  useEffect(() => {
    // Going to a page inside a closed group opens that group again.
    if (activeGroup && manual[activeGroup] === false) setManual((m) => { const { [activeGroup]: _drop, ...rest } = m; return rest; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroup]);
  const toggle = (name) => {
    const next = { ...manual, [name]: !isOpen(name) };
    setManual(next);
    try { localStorage.setItem('nav_open', JSON.stringify(next)); } catch { /* storage is optional */ }
  };

  const linkTo = ({ to, label, icon: Icon }) => (
    <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)} className="nav-link">
      <Icon size={17} className="shrink-0 self-start mt-0.5" strokeWidth={1.75} /> <span className="leading-snug">{label}</span>
    </NavLink>
  );

  const sidebar = (
    <nav className="flex-1 space-y-0.5 overflow-y-auto pr-1" aria-label="Main">
      {allowed(top) && linkTo(top)}
      {visibleGroups.map((g) => {
        const Icon = g.icon;
        const expanded = isOpen(g.name);
        return (
          <div key={g.name} className="pt-1">
            <button type="button" className="nav-group-btn" aria-expanded={expanded} aria-controls={`grp-${g.name}`} onClick={() => toggle(g.name)}>
              <Icon size={17} className="shrink-0 text-teal-300" strokeWidth={1.75} />
              <span className="flex-1 text-left">{g.name}</span>
              <ChevronDown size={15} className={`text-teal-300/80 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
            </button>
            <div id={`grp-${g.name}`} className="nav-collapse" data-open={expanded}>
              <div><div className="ml-[18px] space-y-0.5 border-l border-white/15 py-1 pl-2">{g.items.map((i) => linkTo(i))}</div></div>
            </div>
          </div>
        );
      })}
      <div className="pt-1">{linkTo(security)}</div>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-30 flex w-64 transform flex-col bg-teal-900 px-3 py-4 transition-transform duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0 ${open ? 'translate-x-0 shadow-xl' : '-translate-x-full'}`}>
        <div className="mb-4 flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-white/15 text-white ring-1 ring-white/20"><ShoppingCart size={16} /></div>
            <div className="leading-tight"><p className="text-sm font-semibold text-white">{shopName}</p><p className="text-xs text-teal-200/80">Store system</p></div>
          </div>
          <button className="rounded-md p-1 text-teal-100 hover:bg-white/10 md:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X size={20} /></button>
        </div>
        {sidebar}
        <div className="mt-3 flex items-center gap-2.5 border-t border-white/10 px-1 pt-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-semibold text-white">{user.name?.[0]?.toUpperCase()}</div>
          <div className="min-w-0 leading-tight"><p className="truncate text-sm font-medium text-white">{user.name}</p><p className="truncate text-xs text-teal-200/80">{user.role_label || user.role}{branch ? ` · ${branch.name}` : user.all_branches ? ' · All branches' : ''}</p></div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-slate-900/30 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-white/90 px-4 py-2.5 backdrop-blur sm:gap-3 sm:px-6">
          <button className="rounded-md p-1 text-slate-600 hover:bg-slate-100 md:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={22} /></button>
          <p className="flex-1 truncate text-sm font-semibold md:hidden">{shopName}</p><div className="hidden flex-1 md:block" />
          {(user.branches.length > 1 || user.all_branches) ? (
            <select className="input w-auto max-w-[9rem] py-1.5 sm:max-w-none" value={branchId ?? ''} onChange={(e) => switchBranch(e.target.value)} title="Branch">
              {user.all_branches && <option value="">All branches</option>}
              {user.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          ) : <span className="rounded-md bg-brand-soft px-2.5 py-1 text-xs font-medium text-teal-800">{branch?.name}</span>}
          <span className={`flex items-center gap-1.5 text-xs font-medium ${online ? 'text-teal-700' : 'text-amber-700'}`}>
            {online ? <Wifi size={16} /> : <WifiOff size={16} />} <span className="hidden sm:inline">{online ? 'Online' : 'Offline'}</span>
          </span>
          <button className="btn-ghost py-1.5" onClick={syncNow} disabled={!online || syncing} title="Send waiting sales and refresh products, prices and bank accounts">
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} /> <span className="hidden sm:inline">{syncing ? 'Syncing...' : pending > 0 ? `Sync (${pending} pending)` : lastSync ? `Synced ${lastSync.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Synced'}</span>{pending > 0 && <span className="sm:hidden">{pending}</span>}{attention > 0 && <span className="ml-1 rounded bg-red-100 px-1 text-xs text-red-700">{attention} need attention</span>}
          </button>
          <InstallButton />
          <button className="btn-ghost py-1.5" onClick={logout} aria-label="Log out" title="Log out"><LogOut size={14} /></button>
        </header>
        <DialogHost />
        <main className="flex-1 p-4 sm:p-6">
          {Math.abs(skew) > 300 && <p className="notice notice-bad mb-4">This device's clock is about {Math.round(Math.abs(skew) / 60)} minutes {skew > 0 ? 'ahead of' : 'behind'} the server. Fix the date and time: offline sales are placed in the shift and day by the device clock.</p>}
          {needsBranch
            ? <p className="notice notice-warn">Choose a branch from the selector at the top to use this page. It works inside one branch at a time.</p>
            : <Outlet />}
        </main>
      </div>
    </div>
  );
}
