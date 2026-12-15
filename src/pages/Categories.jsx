import { useEffect, useState } from 'react';
import { api, errorText } from '../api';
import { Table } from '../ui';

export default function Categories() {
  const [rows, setRows] = useState([]);
  const [name, setName] = useState('');
  const load = () => api.get('/categories').then((r) => setRows(r.data));
  useEffect(() => { load(); }, []);
  const act = async (fn) => { try { await fn(); load(); } catch (e) { window.alert(errorText(e)); } };

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Categories</h1>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(() => api.post('/categories', { name })); setName(''); }}>
        <input className="input" placeholder="New category" value={name} onChange={(e) => setName(e.target.value)} required /><button className="btn">Add</button>
      </form>
      <Table rows={rows} cols={[
        ['Name', (c) => c.name],
        ['', (c) => (
          <div className="flex gap-1">
            <button className="btn-ghost" onClick={() => { const n = window.prompt('Rename category', c.name); if (n) act(() => api.put(`/categories/${c.id}`, { name: n })); }}>Rename</button>
            <button className="btn-ghost" onClick={() => window.confirm(`Delete ${c.name}?`) && act(() => api.delete(`/categories/${c.id}`))}>Delete</button>
          </div>
        )],
      ]} />
    </div>
  );
}
