import { useEffect, useState } from 'react';
import { api, errorText } from '../api';
import { Table } from '../ui';

const when = (s) => new Date(s).toLocaleString();

/** Who did what, where and when. Read-only. */
export default function AuditLog() {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [last, setLast] = useState(1);
  const [filter, setFilter] = useState({ action: '', from: '', to: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/audit-logs', { params: { ...filter, page } })
      .then((r) => { setRows(r.data.data); setLast(r.data.last_page); setError(''); })
      .catch((e) => setError(errorText(e)));
  }, [filter, page]);

  const set = (k) => (e) => { setPage(1); setFilter({ ...filter, [k]: e.target.value }); };

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Audit log</h1>
      <div className="flex flex-wrap gap-2">
        <input className="input w-auto" placeholder="Action starts with (e.g. sale, expense)" value={filter.action} onChange={set('action')} />
        <input className="input w-auto" type="date" value={filter.from} onChange={set('from')} />
        <input className="input w-auto" type="date" value={filter.to} onChange={set('to')} />
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <Table rows={rows} empty="No entries." cols={[
        ['When', (r) => when(r.created_at)], ['Branch', (r) => r.branch?.code ?? 'All'], ['User', (r) => r.user?.name ?? '-'],
        ['Action', (r) => r.action], ['Detail', (r) => (typeof r.detail === 'string' ? r.detail : JSON.stringify(r.detail ?? ''))],
      ]} />
      <div className="flex items-center gap-2 text-sm">
        <button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page} of {last}</span>
        <button className="btn-ghost" disabled={page >= last} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}
