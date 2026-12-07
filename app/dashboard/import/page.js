'use client';
import { useState } from 'react';
import Link from 'next/link';
import { addRecord } from '../../../lib/dashboard/store';

const TEMPLATE = 'name,iqama,employeeNo,company,trade,certNo,stickerNo,referenceId,issueDate,expiryDate,examiner,city\nAdil Ahmad Janat Gul,2566366080,NA,Energy Planet Trading Company,Bulldozer Operator,IRC2633456,STK-2633456,IRC2633456,2026-12-01,2027-11-30,Mehtab Ur Rahman,Dammam';

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) return { rows: [], error: 'The file needs a header row and at least one data row.' };
  const headers = lines[0].split(',').map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const values = line.split(',').map((v) => v.trim());
    const row = {};
    headers.forEach((h, i) => { row[h] = values[i] || ''; });
    return row;
  });
  return { rows, error: null };
}

export default function ImportPage() {
  const [message, setMessage] = useState('');
  const [imported, setImported] = useState(0);

  function downloadTemplate() {
    const blob = new Blob([TEMPLATE], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gti-cards-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const text = await file.text();
    const { rows, error } = parseCsv(text);
    if (error) { setMessage(error); return; }
    let count = 0;
    let skipped = 0;
    for (const row of rows) {
      if (!row.name || !row.certNo) { skipped += 1; continue; }
      await addRecord({
        name: row.name, iqama: row.iqama || '', employeeNo: row.employeeNo || 'NA',
        company: row.company || '', trade: row.trade || '', certNo: row.certNo,
        stickerNo: row.stickerNo || '', referenceId: row.referenceId || row.certNo,
        issueDate: row.issueDate || '', expiryDate: row.expiryDate || '',
        examiner: row.examiner || 'Mehtab Ur Rahman', city: row.city || 'Dammam',
      });
      count += 1;
    }
    setImported(count);
    setMessage('Imported ' + count + ' card' + (count === 1 ? '' : 's') + (skipped ? ' — ' + skipped + ' row' + (skipped === 1 ? '' : 's') + ' skipped (missing name or certificate number).' : '.'));
  }

  return (
    <div>
      <h1>Import Cards data</h1>
      <p className="lead">Upload a CSV file to add many cards at once. Each row becomes one saved person — a Card and a Certificate are generated from it, just like a New Entry.</p>
      <div className="btn-row">
        <button className="btn ghost" type="button" onClick={downloadTemplate}>Download CSV template</button>
        <Link className="btn" href="/dashboard/cards">View Cards</Link>
      </div>
      <div className="panel" style={{ maxWidth: 760 }}>
        <h2>CSV format</h2>
        <p><code>name,iqama,employeeNo,company,trade,certNo,stickerNo,referenceId,issueDate,expiryDate,examiner,city</code></p>
        <p>Dates are YYYY-MM-DD. Name and certificate number are required in every row.</p>
        <label>Choose a CSV file
          <input type="file" accept=".csv,text/csv" onChange={onFile} style={{ display: 'block', marginTop: 8 }} />
        </label>
        {message && <p style={{ marginTop: 14 }}>{message}</p>}
        {imported > 0 && <p><Link href="/dashboard/cards">See the imported cards</Link></p>}
      </div>
    </div>
  );
}
