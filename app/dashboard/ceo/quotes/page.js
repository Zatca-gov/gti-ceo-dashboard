// CEO — Quotes. GTI keeps no quotes in this dashboard: a real empty
// state, no invented figures.
'use client';
import CeoBillingEmpty from '../../../../components/dashboard/CeoBillingEmpty';

export default function CeoQuotes() {
  return <CeoBillingEmpty title="Quotes" what="Quotes" dashHref="/dashboard/ceo" />;
}
