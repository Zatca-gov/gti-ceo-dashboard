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
      <EntryForm
        initial={{ name: '', iqama: '', employeeNo: 'NA', company: '', trade, certNo: '', stickerNo: '', referenceId: '', issueDate: '', expiryDate: '', examiner: 'Mehtab Ur Rahman', city: 'Dammam' }}
        submitLabel="Generate certificate"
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
