import { Navigate, Route, Routes } from 'react-router-dom';
import { getUser } from './api';
import Layout from './Layout.jsx';
import { SystemStatus } from './health.jsx';
import { UpdatePrompt } from './update.jsx';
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
import Settings from './pages/Settings.jsx';

const staff = ['owner', 'manager'];
const Guard = ({ roles, children }) => {
  const user = getUser();
  if (!user || !localStorage.getItem('token')) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/pos" replace />;
  return children;
};
const only = (roles, page) => <Guard roles={roles}>{page}</Guard>;

export default function App() {
  const user = getUser();
  return (
    <>
    <SystemStatus />
    <UpdatePrompt />
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Guard><Layout /></Guard>}>
        <Route index element={user?.role === 'cashier' ? <Navigate to="/pos" replace /> : only(staff, <Dashboard />)} />
        <Route path="pos" element={<Pos />} />
        <Route path="sales" element={<Sales />} />
        <Route path="products" element={only(staff, <Products />)} />
        <Route path="categories" element={only(staff, <Categories />)} />
        <Route path="suppliers" element={only(staff, <Suppliers />)} />
        <Route path="purchases" element={only(staff, <Purchases />)} />
        <Route path="expenses" element={only(staff, <Expenses />)} />
        <Route path="reports" element={only(staff, <Reports />)} />
        <Route path="employees" element={only(['owner'], <Employees />)} />
        <Route path="settings" element={only(['owner'], <Settings />)} />
      </Route>
    </Routes>
    </>
  );
}
