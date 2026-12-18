import { useEffect, useState } from 'react';
import { api, can, errorText, getBranchId, naira } from '../api';
import { Modal, Field, Table } from '../ui';

/** Monthly sales target and commission per employee. Commission is on net sales (refunds taken off). */
export default function Targets() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [data, setData] = useState({ rows: [] });
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const [employees, setEmployees] = useState([]);
  const load = () => api.get('/staff-performance', { params: { month } }).then((r) => setData(r.data)).catch((e) => setError(errorText(e)));
  useEffect(() => { load(); }, [month]);
  useEffect(() => { if (can('targets.manage')) api.get('/users').then((r) => setEmployees(r.data.users || [])).catch(() => {}); }, []);

  const save = async (e) => {
    e.preventDefault();
    try { setError(''); await api.put('/staff-targets', { ...edit, month }); setEdit(null); load(); } catch (err) { setError(errorText(err)); }
  };
  const pay = (r) => <b>{naira(r.total_pay)}</b>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Sales targets and commission</h1>
        <div className="flex gap-2">
          <input className="input w-auto" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          {can('targets.manage') && <button className="btn" onClick={() => setEdit({ user_id: '', target_amount: '', commission_rate: data.default_commission_rate || 0, bonus_amount: 0 })}>Set a target</button>}
          <button className="btn-ghost print:hidden" onClick={() => window.print()}>Print</button>
        </div>
      </div>
      <p className="text-sm text-slate-500">Net sales = sales made in the month minus anything refunded on them. Commission is a percentage of net sales; the bonus is paid when the target is reached.</p>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <Table rows={data.rows} empty="No sales or targets for this month." cols={[
        ['Employee', (r) => r.employee], ['Branch', (r) => r.branch], ['Sales', (r) => r.sales], ['Net sales', (r) => naira(r.net_sales)], ['Discounts given', (r) => naira(r.discounts_given)],
        ['Target', (r) => (r.target ? naira(r.target) : '-')], ['Reached', (r) => (r.achieved_pct == null ? '-' : <span className={r.target_reached ? 'text-emerald-700' : ''}>{r.achieved_pct}%</span>)],
        ['Commission', (r) => `${naira(r.commission)} (${r.commission_rate}%)`], ['Bonus', (r) => naira(r.bonus)], ['To pay', pay],
      ]} />
      {edit && (
        <Modal title={`Target for ${month}`} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-3">
            <label className="block text-sm">Employee<select className="input mt-1" required value={edit.user_id} onChange={(e) => setEdit({ ...edit, user_id: Number(e.target.value) })}><option value="">Choose…</option>{employees.filter((u) => u.role !== 'owner' && (u.branch_ids || []).includes(getBranchId())).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            <Field label="Sales target (naira)" type="number" min="0" required value={edit.target_amount} onChange={(e) => setEdit({ ...edit, target_amount: e.target.value })} />
            <Field label="Commission (% of net sales)" type="number" min="0" max="100" step="0.01" value={edit.commission_rate} onChange={(e) => setEdit({ ...edit, commission_rate: e.target.value })} />
            <Field label="Bonus when target is reached (naira)" type="number" min="0" value={edit.bonus_amount} onChange={(e) => setEdit({ ...edit, bonus_amount: e.target.value })} />
            <p className="text-xs text-slate-500">The employee must be assigned to the branch you are working in.</p>
            <button className="btn w-full">Save</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
