import { Navigate, Route, Routes } from 'react-router-dom';
import { can, getUser } from './api';
import Layout from './Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Pos from './pages/Pos.jsx';
import Products from './pages/Products.jsx';
import Sales from './pages/Sales.jsx';
import Suppliers from './pages/Suppliers.jsx';
import Purchases from './pages/Purchases.jsx';
import Categories from './pages/Categories.jsx';
import Expenses from './pages/Expenses.jsx';
import Reports from './pages/Reports.jsx';
import Employees from './pages/Employees.jsx';
import Branches from './pages/Branches.jsx';
import Transfers from './pages/Transfers.jsx';
import Settings from './pages/Settings.jsx';

// A screen is shown only if the user's role has the permission. This only improves usability:
// the server checks the same permission, and the same branch, on every request.
const Guard = ({ permission, children }) => {
  const user = getUser();
  if (!user || !localStorage.getItem('token')) return <Navigate to="/login" replace />;
  if (permission && !can(permission)) return <Navigate to="/pos" replace />;
  return children;
};
const only = (permission, page) => <Guard permission={permission}>{page}</Guard>;

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Guard><Layout /></Guard>}>
        <Route index element={can('dashboard.view') ? <Dashboard /> : <Navigate to="/pos" replace />} />
        <Route path="pos" element={only('sales.create', <Pos />)} />
        <Route path="sales" element={only('sales.view', <Sales />)} />
        <Route path="products" element={only('products.manage', <Products />)} />
        <Route path="categories" element={only('products.manage', <Categories />)} />
        <Route path="suppliers" element={only('suppliers.manage', <Suppliers />)} />
        <Route path="purchases" element={only('purchases.manage', <Purchases />)} />
        <Route path="expenses" element={only('expenses.manage', <Expenses />)} />
        <Route path="reports" element={only('reports.view', <Reports />)} />
        <Route path="transfers" element={only('transfer.request', <Transfers />)} />
        <Route path="branches" element={only('branches.manage', <Branches />)} />
        <Route path="employees" element={only('users.manage', <Employees />)} />
        <Route path="settings" element={only('settings.manage', <Settings />)} />
      </Route>
    </Routes>
  );
}
