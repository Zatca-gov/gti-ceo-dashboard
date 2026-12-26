'use client';
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { getRecord, updateRecord, isEquipment } from '../../../../../lib/dashboard/store';
import EntryForm from '../../../../../components/dashboard/EntryForm';
import EquipmentEntryForm from '../../../../../components/dashboard/EquipmentEntryForm';

export default function EditRecord() {
  const params = useParams();
  const router = useRouter();
  const [rec, setRec] = useState(undefined);
  useEffect(() => { getRecord(params.id).then(setRec); }, [params.id]);
  if (rec === undefined) return <div><h1>Loading…</h1><p>Looking up this record.</p></div>;
  if (!rec) return <div><h1>Not found</h1><p>No saved record with this ID in the system.</p><Link href="/dashboard/cards">Back to Cards</Link></div>;
  const onSubmit = (form) => updateRecord(rec.id, form).then(() => router.push('/dashboard/records/' + rec.id));
  return (
    <div>
      {isEquipment(rec) ? (
        <EquipmentEntryForm initial={rec} typeId={rec.certificateTypeId} editing submitLabel="Save changes" onSubmit={onSubmit} />
      ) : (
        <EntryForm initial={rec} submitLabel="Save changes" onSubmit={onSubmit} />
      )}
      <p style={{ marginTop: 16 }}><Link href={'/dashboard/records/' + rec.id}>Cancel — back to record</Link></p>
    </div>
  );
}
