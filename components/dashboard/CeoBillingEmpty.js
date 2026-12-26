// Shared empty state for the CEO billing pages (Quotes, Invoices,
// Payments). GTI keeps no billing data in this dashboard, so these pages
// show a real zero and say so plainly — never an invented amount.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords } from '../../lib/dashboard/store';

export default function CeoBillingEmpty({ title, what, dashHref }) {
  const [total, setTotal] = useState(null);

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setTotal((recs || []).length)).catch(() => setTotal(0));
  }, []);

  return (
    <div className="ceo-page">
      <h1>{title}</h1>
      <p className="ceo-note">Gulf Technical Inspection · CEO dashboard</p>
      <div className="ceo-panel">
        <div className="ceo-empty"><b>0</b><span>{what} recorded</span></div>
        <p className="ceo-note">
          GTI does not keep {what.toLowerCase()} in this dashboard, and none have been recorded here.
          This is a real empty state — a zero count, not an estimate and not a hidden figure.
        </p>
        <p className="ceo-note">
          {total === null
            ? 'Loading…'
            : `For scale: ${total} card${total === 1 ? '' : 's'} in total in this dashboard — none of them has any ${what.toLowerCase()} data attached here.`}
        </p>
        <p className="ceo-note">
          If GTI starts keeping {what.toLowerCase()}, they will be recorded here and the counts on
          this page will come from those real records. Until then there is nothing to bill, chase or pay.
        </p>
        <p className="ceo-note"><Link href={dashHref}>← Back to CEO Dashboard</Link></p>
      </div>
    </div>
  );
}
