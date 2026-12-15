'use client';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { addRecord } from '../../../lib/dashboard/store';
import EntryForm from '../../../components/dashboard/EntryForm';

function NewEntryInner() {
  const router = useRouter();
  const trade = useSearchParams().get('trade') || '';
  return (
    <div>
      <h1>New Entry</h1>
      <p className="lead">Enter the person&rsquo;s data once and save it. The Card and the Certificate are both generated from this saved information.</p>
      <EntryForm
        initial={{ name: '', iqama: '', employeeNo: 'NA', company: '', trade, certNo: '', stickerNo: '', referenceId: '', issueDate: '', expiryDate: '', examiner: 'Mehtab Ur Rahman', city: 'Dammam' }}
        submitLabel="Save — create Card & Certificate"
        onSubmit={(form) => addRecord(form).then((rec) => router.push('/dashboard/records/' + rec.id + '?new=1'))}
      />
    </div>
  );
}

export default function NewEntry() {
  return (
    <Suspense fallback={<p className="lead">Loading…</p>}>
      <NewEntryInner />
    </Suspense>
  );
}
