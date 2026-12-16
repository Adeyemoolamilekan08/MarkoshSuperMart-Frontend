import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { api, errorText } from '../api';
import { Modal } from '../ui';

const sample = [
  'sku,name,category,cost_price,selling_price,quantity,min_stock,unit',
  'BEV-010,Coca-Cola 50cl,Beverages,200,300,48,10,pcs',
  'GRO-010,Spaghetti 500g,Groceries,450,600,30,10,pack',
].join('\n') + '\n';

export default function ImportProducts({ onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const template = () => {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([sample], { type: 'text/csv' })), download: 'products-template.csv' });
    link.click();
  };

  const upload = async () => {
    if (!file) return;
    setBusy(true); setError(''); setResult(null);
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post('/products/import', body);
      setResult(data);
      onDone();
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <Modal title="Import products from CSV" onClose={onClose}>
      <p className="text-sm text-slate-600">Make your list in Excel or Google Sheets and save it as <b>CSV</b>. Required columns: sku, name, cost_price, selling_price. Optional: category, quantity, min_stock, unit. Products whose SKU already exists are skipped, not changed.</p>
      <button className="btn-ghost" onClick={template}><Download size={14} /> Download template</button>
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
      <button className="btn w-full" onClick={upload} disabled={!file || busy}><Upload size={16} /> {busy ? 'Importing...' : 'Import products'}</button>
    </Modal>
  );
}
