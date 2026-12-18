import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api, errorText } from '../api';
import { Table } from '../ui';

const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Database backups (owner). The server makes one every night at 2 am; this page shows them and lets you take one now or download a copy. */
export default function Backups() {
  const [data, setData] = useState({ status: {}, files: [] });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const load = () => api.get('/backups').then((r) => setData(r.data)).catch((e) => setError(errorText(e)));
  useEffect(() => { load(); }, []);

  const run = async () => {
    setBusy(true); setError(''); setMsg('');
    try { const { data: r } = await api.post('/backups/run'); setMsg(`Backup saved: ${r.file}`); load(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const download = async (f) => {
    const { data: blob } = await api.get(`/backups/${f.file}/download`, { responseType: 'blob' });
    Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: f.file }).click();
  };
  const s = data.status;
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Backups</h1>
      <div className={`card ${s.stale ? 'border-red-300 bg-red-50' : ''}`}>
        {s.last_backup_at ? <p>Last backup: <b>{new Date(s.last_backup_at).toLocaleString('en-NG')}</b>{s.stale && <span className="ml-2 text-red-700">(more than a day and a half ago)</span>}</p> : <p className="text-red-700">No backup has been made yet.</p>}
        {s.last_error && <p className="text-sm text-red-700">Last attempt failed: {s.last_error}</p>}
        <p className="mt-1 text-sm text-slate-500">The newest {s.keep} backups are kept on the server. A copy on the same server does not protect you if the server is lost, so download one regularly and keep it somewhere else.</p>
      </div>
      <button className="btn" disabled={busy} onClick={run}>{busy ? 'Backing up...' : 'Back up now'}</button>
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}
      <Table rows={data.files.map((f) => ({ ...f, id: f.file }))} empty="No backup files." cols={[
        ['File', (f) => f.file], ['Made', (f) => new Date(f.created_at).toLocaleString('en-NG')], ['Size', (f) => size(f.size)],
        ['', (f) => <button className="btn-ghost" onClick={() => download(f)}><Download size={14} /> Download</button>],
      ]} />
    </div>
  );
}
