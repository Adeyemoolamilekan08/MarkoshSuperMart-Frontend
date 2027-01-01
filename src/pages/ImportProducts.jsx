import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { api, errorText, getBranch, getUser } from '../api';
import { Modal } from '../ui';
import { records } from '../csv';

const PIECE = 150; // rows sent at a time, so a long list never runs into the server's time limit

const sample = [
  'sku,name,category,cost_price,selling_price,quantity,min_stock,unit',
  'BEV-010,Coca-Cola 50cl,Beverages,200,300,48,10,pcs',
  'GRO-010,Spaghetti 500g,Groceries,450,600,30,10,pack',
].join('\n') + '\n';

export default function ImportProducts({ onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const owner = !!getUser()?.all_branches;
  const branchName = getBranch()?.name ?? 'this branch';
  const [scope, setScope] = useState('branch'); // only the owner can choose; everyone else always imports for their own branch

  const template = () => {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([sample], { type: 'text/csv' })), download: 'products-template.csv' });
    link.click();
  };

  const upload = async () => {
    if (!file) return;
    setBusy(true); setError(''); setResult(null); setProgress(null);
    const rows = records(await file.text());
    const header = rows[0] ?? '';
    const data = rows.slice(1);
    const total = { created: 0, skipped: 0, errors: [] };
    const show = () => setResult({ ...total, errors: [...total.errors].sort((x, y) => x.row - y.row).slice(0, 300) });

    if (data.every((r) => r.trim() === '')) { setError('The file has no products in it. Download the template to see the format.'); setBusy(false); return; }
    for (let i = 0; i < data.length; i += PIECE) {
      const piece = data.slice(i, i + PIECE);
      if (piece.every((r) => r.trim() === '')) continue;
      setProgress({ done: i, total: data.length });
      const body = new FormData();
      body.append('file', new Blob([[header, ...piece].join('\n') + '\n'], { type: 'text/csv' }), 'products.csv');
      body.append('row_offset', String(i));
      body.append('scope', owner ? scope : 'branch');
      try {
        const { data: r } = await api.post('/products/import', body, { timeout: 120000 });
        total.created += r.created; total.skipped += r.skipped; total.errors.push(...r.errors);
      } catch (e) {
        show();
        if (i === 0 && e.response?.status === 422 && /column/i.test(e.response?.data?.message || '')) {
          show(); setError(errorText(e)); setBusy(false); setProgress(null); return;   // a heading problem, not a row problem
        }
        setError(`Stopped at row ${i + 2}: ${errorText(e)}${total.created ? ` ${total.created} product(s) were imported before it stopped.` : ''} Upload the same file again to carry on: products already imported are skipped.`);
        if (total.created) onDone();
        setBusy(false); setProgress(null);
        return;
      }
    }
    show();
    onDone();
    setBusy(false); setProgress(null);
  };

  return (
    <Modal title="Import products from CSV" onClose={onClose}>
      <p className="text-sm text-slate-600">Make your list in Excel or Google Sheets and save it as <b>CSV</b>. A long list is sent in small batches, so thousands of products are fine. Required columns: sku, name, cost_price, selling_price. Optional: category, quantity, min_stock, unit. Products whose SKU already exists are skipped, not changed.</p>
      <button className="btn-ghost" onClick={template}><Download size={14} /> Download template</button>
      {owner && (
        <fieldset className="space-y-1.5 rounded-lg border border-slate-200 p-3 text-sm">
          <legend className="px-1 text-xs font-medium text-slate-500">Who sells these products?</legend>
          <label className="flex items-start gap-2"><input type="radio" name="scope" className="mt-1" checked={scope === 'branch'} onChange={() => setScope('branch')} /><span><b>Only {branchName}</b>. Other branches will not see them at all.</span></label>
          <label className="flex items-start gap-2"><input type="radio" name="scope" className="mt-1" checked={scope === 'shared'} onChange={() => setScope('shared')} /><span><b>All branches</b>. Every branch lists them. The stock in this file goes to {branchName}.</span></label>
        </fieldset>
      )}
      <input className="input" type="file" accept=".csv,text/csv" onChange={(e) => { setFile(e.target.files[0]); setResult(null); }} />
      {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      {result && (
        <div className="space-y-2 text-sm">
          <p className="rounded-lg bg-teal-50 p-2 text-teal-800"><b>{result.created}</b> product(s) imported, <b>{result.skipped}</b> skipped.</p>
          {result.errors.length > 0 && (
            <div className="max-h-48 overflow-auto rounded-lg border border-slate-200">
              {result.errors.map((r, i) => <p key={i} className="border-b border-slate-100 px-2 py-1 text-xs"><b>Row {r.row}</b> {r.sku && `(${r.sku})`}: {r.message}</p>)}
            </div>
          )}
        </div>
      )}
      <button className="btn w-full" onClick={upload} disabled={!file || busy}><Upload size={16} /> {busy ? `Importing... ${Math.min(progress?.done ?? 0, progress?.total ?? 0)} of ${progress?.total ?? '...'} rows` : 'Import products'}</button>
    </Modal>
  );
}
