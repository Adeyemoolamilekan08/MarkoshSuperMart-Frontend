import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { api, errorText } from '../api';
import { Table } from '../ui';

const types = { sales: 'Sales by day', payments: 'Payment methods', employees: 'Employee performance', products: 'Best and slow-moving products', stock: 'Stock movement', purchases: 'Purchase history' };
const iso = (d) => d.toISOString().slice(0, 10);

export default function Reports() {
  const [type, setType] = useState('sales');
  const [from, setFrom] = useState(iso(new Date(Date.now() - 29 * 864e5)));
  const [to, setTo] = useState(iso(new Date()));
  const [rows, setRows] = useState([]);
  const params = { from, to };

  useEffect(() => { api.get(`/reports/${type}`, { params }).then((r) => setRows(r.data)).catch((e) => window.alert(errorText(e))); }, [type, from, to]);

  const csv = async () => {
    const { data } = await api.get(`/reports/${type}`, { params: { ...params, format: 'csv' }, responseType: 'blob' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(data), download: `${type}-report.csv` });
    a.click();
  };
  const cols = rows[0] ? Object.keys(rows[0]).map((k) => [k.replace(/_/g, ' '), (r) => r[k]]) : [['No data', () => '']];

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Reports</h1>
      <div className="flex flex-wrap gap-2">
        <select className="input w-auto" value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input className="input w-auto" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input className="input w-auto" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <button className="btn-ghost" onClick={csv}><Download size={14} /> CSV</button>
        <button className="btn-ghost" onClick={() => window.print()}><Printer size={14} /> Print</button>
      </div>
      <div className="print-area"><h2 className="mb-2 hidden font-semibold print:block">{types[type]}: {from} to {to}</h2><Table rows={rows} cols={cols} empty="No data for this period." /></div>
    </div>
  );
}
