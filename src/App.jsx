import { Navigate, Route, Routes } from 'react-router-dom';
import { can, getUser } from './api';
import Layout from './Layout.jsx';
import { SystemStatus } from './health.jsx';
import { UpdatePrompt } from './update.jsx';
import { ErrorBoundary } from './ui.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Pos from './pages/Pos.jsx';
import Products from './pages/Products.jsx';
import Sales from './pages/Sales.jsx';
import Suppliers from './pages/Suppliers.jsx';
import Banks from './pages/Banks.jsx';
import Purchases from './pages/Purchases.jsx';
import Categories from './pages/Categories.jsx';
import Expenses from './pages/Expenses.jsx';
import Reports from './pages/Reports.jsx';
import Employees from './pages/Employees.jsx';
import Branches from './pages/Branches.jsx';
import Customers from './pages/Customers.jsx';
import Shift from './pages/Shift.jsx';
import Finance from './pages/Finance.jsx';
import Promotions from './pages/Promotions.jsx';
import Transfers from './pages/Transfers.jsx';
import AuditLog from './pages/AuditLog.jsx';
import StockCount from './pages/StockCount.jsx';
import Payments from './pages/Payments.jsx';
import PriceRequests from './pages/PriceRequests.jsx';
import Reorder from './pages/Reorder.jsx';
import Targets from './pages/Targets.jsx';
import Security from './pages/Security.jsx';
import Backups from './pages/Backups.jsx';
import Settings from './pages/Settings.jsx';

// A screen is shown only if the user's role has the permission. This only improves usability:
// the server checks the same permission, and the same branch, on every request.
const Guard = ({ permission, children }) => {
  const user = getUser();
  // A new tab or window (for example a pasted link) must sign in again. Offline it is let through,
  // so a till that is reopened without internet can still sell.
  const signedInHere = sessionStorage.getItem('signed_in') === String(user?.id);
  if (!user || !localStorage.getItem('token') || (!signedInHere && navigator.onLine)) return <Navigate to="/login" replace />;
  if (permission && !can(permission)) return <Navigate to="/pos" replace />;
  return children;
};
// Decided when the page is shown, not when the app first loads (before sign-in nobody has any permission).
const Home = () => (can('dashboard.view') ? <Dashboard /> : <Navigate to="/pos" replace />);
const only = (permission, page) => <Guard permission={permission}>{page}</Guard>;

export default function App() {
  return (
    <>
      <SystemStatus />
      <UpdatePrompt />
      <ErrorBoundary>
        <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Guard><Layout /></Guard>}>
        <Route index element={<Home />} />
        <Route path="pos" element={only('sales.create', <Pos />)} />
        <Route path="sales" element={only('sales.view', <Sales />)} />
        <Route path="products" element={only('products.manage', <Products />)} />
        <Route path="categories" element={only('products.manage', <Categories />)} />
        <Route path="suppliers" element={only('suppliers.manage', <Suppliers />)} />
        <Route path="banks" element={only('banks.manage', <Banks />)} />
        <Route path="purchases" element={only('purchases.manage', <Purchases />)} />
        <Route path="expenses" element={only('expenses.manage', <Expenses />)} />
        <Route path="reports" element={only('reports.view', <Reports />)} />
        <Route path="customers" element={only('customers.manage', <Customers />)} />
        <Route path="shift" element={only('shift.manage', <Shift />)} />
        <Route path="finance" element={only('finance.view', <Finance />)} />
        <Route path="promotions" element={only('discount.apply', <Promotions />)} />
        <Route path="transfers" element={only('transfer.request', <Transfers />)} />
        <Route path="branches" element={only('branches.manage', <Branches />)} />
        <Route path="employees" element={only('users.manage', <Employees />)} />
        <Route path="stock-counts" element={only('stock.count', <StockCount />)} />
        <Route path="payments" element={only('payments.reconcile', <Payments />)} />
        <Route path="price-requests" element={only('products.manage', <PriceRequests />)} />
        <Route path="reorder" element={only('purchases.manage', <Reorder />)} />
        <Route path="targets" element={only('targets.view', <Targets />)} />
        <Route path="security" element={<Security />} />
        <Route path="backups" element={only('system.manage', <Backups />)} />
        <Route path="audit" element={only('audit.view', <AuditLog />)} />
        <Route path="settings" element={only('settings.manage', <Settings />)} />
      </Route>
        </Routes>
      </ErrorBoundary>
    </>
  );
}
