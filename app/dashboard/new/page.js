'use client';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { addRecord } from '../../../lib/dashboard/store';
import { typeById } from '../../../lib/dashboard/certificate-types';
import EntryForm from '../../../components/dashboard/EntryForm';
import EquipmentEntryForm from '../../../components/dashboard/EquipmentEntryForm';

function NewEntryInner() {
  const router = useRouter();
  const params = useSearchParams();
  const trade = params.get('trade') || '';
  const type = typeById(params.get('type') || '');
  if (type && type.kind === 'equipment') {
    return (
      <div>
        <EquipmentEntryForm
          typeId={type.id}
          submitLabel="Generate Certificate"
          onSubmit={async (payload) => {
            const list = Array.isArray(payload) ? payload : [payload];
            let first = null;
            for (const item of list) {
              const rec = await addRecord(item);
              if (!first) first = rec;
            }
            router.push('/dashboard/records/' + first.id + '?new=1&view=certificate');
          }}
        />
      </div>
    );
  }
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
