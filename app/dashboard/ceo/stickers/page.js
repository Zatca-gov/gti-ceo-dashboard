// CEO — Sticker stock. GTI does not keep a separate sticker inventory:
// the stock is the sticker numbers on the real records. This page shows
// how many are issued, which are missing, and which numbers are used twice.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isExpired } from '../../../../lib/dashboard/store';

function statusOf(rec) {
  return isExpired(rec) ? 'Expired' : 'Valid';
}

export default function CeoStickers() {
  const [records, setRecords] = useState(null);

  useEffect(() => {
    loadRecords().then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
  }, []);

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Sticker stock</h1>
        <p className="ceo-note">Loading sticker numbers…</p>
      </div>
    );
  }

  const bySticker = {};
  records.forEach((r) => {
    const s = (r.stickerNo || '').trim();
    if (s) {
      if (!bySticker[s]) bySticker[s] = [];
      bySticker[s].push(r);
    }
  });
  const issued = Object.keys(bySticker).length;
  const withSticker = Object.values(bySticker).reduce((a, list) => a + list.length, 0);
  const missing = records.filter((r) => !(r.stickerNo || '').trim());
  const duplicates = Object.entries(bySticker).filter(([, list]) => list.length > 1);
  const duplicateRecords = duplicates.reduce((a, [, list]) => a + list.length, 0);
  const rows = Object.entries(bySticker)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .flatMap(([sticker, list]) => list.map((r) => ({ sticker, rec: r, dup: list.length > 1 })));

  return (
    <div className="ceo-page">
      <h1>Sticker stock</h1>
      <p className="ceo-note">Sticker numbers come from the records themselves — there is no separate stock list in GTI.</p>

      <div className="ceo-cards">
        <div className="ceo-card hero"><span>Sticker numbers issued</span><b>{issued}</b><span>different numbers</span></div>
        <div className="ceo-card"><span>On records</span><b>{withSticker}</b><span>records have a number</span></div>
        <div className="ceo-card"><span>Missing</span><b>{missing.length}</b><span>records without a number</span></div>
        <div className="ceo-card"><span>Duplicates</span><b>{duplicateRecords}</b><span>records sharing a number</span></div>
      </div>

      {duplicates.length > 0 && (
        <div className="ceo-panel">
          <h2>Duplicated sticker numbers — needs fixing</h2>
          <p className="ceo-note">Each sticker number should belong to one card only.</p>
          <table className="ceo-table">
            <thead><tr><th>Sticker no.</th><th>Used by</th></tr></thead>
            <tbody>
              {duplicates.map(([sticker, list]) => (
                <tr key={sticker}>
                  <td>{sticker}</td>
                  <td>{list.map((r) => r.name).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="ceo-panel">
        <h2>All sticker numbers</h2>
        {rows.length === 0 && <p className="ceo-note">No sticker numbers yet.</p>}
        {rows.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Sticker no.</th><th>Name</th><th>Trade</th><th>City</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map(({ sticker, rec, dup }) => (
                <tr key={rec.id}>
                  <td>{sticker}{dup && <span className="ceo-badge">Duplicate</span>}</td>
                  <td><Link href={'/dashboard/records/' + rec.id}>{rec.name}</Link></td>
                  <td>{rec.trade}</td>
                  <td>{rec.city || '—'}</td>
                  <td>{statusOf(rec)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {missing.length > 0 && (
        <div className="ceo-panel">
          <h2>Records missing a sticker number</h2>
          <table className="ceo-table">
            <thead><tr><th>Name</th><th>Trade</th><th>City</th></tr></thead>
            <tbody>
              {missing.map((r) => (
                <tr key={r.id}>
                  <td><Link href={'/dashboard/records/' + r.id}>{r.name}</Link></td>
                  <td>{r.trade}</td>
                  <td>{r.city || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
