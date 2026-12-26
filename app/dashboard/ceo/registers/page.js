// CEO — Registers. GTI's registers are the record lists themselves:
// all records, cards, welder cards, certificates, expired — plus one
// register per city. Every count is real.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isExpired, isWelder, hasCertificate } from '../../../../lib/dashboard/store';

const CITIES = ['Jeddah', 'Riyadh', 'Neom', 'Jizan', 'RedSea', 'Dammam'];

export default function CeoRegisters() {
  const [records, setRecords] = useState(null);

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
  }, []);

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Registers</h1>
        <p className="ceo-note">Loading registers…</p>
      </div>
    );
  }

  const total = records.length;
  const normCity = (c) => (c || '').trim().toLowerCase().replace(/\s+/g, '');
  const cityCount = (name) => records.filter((r) => normCity(r.city) === normCity(name)).length;

  const registers = [
    { href: '/dashboard/records', label: 'All records register', note: 'Every card and certificate, newest first.', n: total },
    { href: '/dashboard/cards', label: 'Cards register', note: 'All cards issued.', n: total },
    { href: '/dashboard/welder-cards', label: 'Welder cards register', note: 'Welder cards only.', n: records.filter(isWelder).length },
    { href: '/dashboard/certificates', label: 'Certificates register', note: 'Records with a certificate file uploaded.', n: records.filter(hasCertificate).length },
    { href: '/dashboard/expired', label: 'Expired inspections register', note: 'Cards past their expiry date.', n: records.filter(isExpired).length },
  ];

  return (
    <div className="ceo-page">
      <h1>Registers</h1>
      <p className="ceo-note">GTI’s registers are the record lists — {total} records in total. Open any register to see its rows.</p>

      <div className="ceo-panel">
        <h2>Main registers</h2>
        <div className="ceo-link-list">
          {registers.map((r) => (
            <Link key={r.href} className="ceo-link-row" href={r.href}>
              <b>{r.label} <span className="ceo-count">{r.n}</span></b><span>{r.note}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="ceo-panel">
        <h2>City registers</h2>
        <div className="ceo-link-list">
          {CITIES.map((city) => (
            <Link key={city} className="ceo-link-row" href={'/dashboard/cities/' + city.toLowerCase()}>
              <b>{city} <span className="ceo-count">{cityCount(city)}</span></b><span>Cards registered in {city}.</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
