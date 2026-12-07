'use client';
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { getRecord, updateRecord } from '../../../../../lib/dashboard/store';
import EntryForm from '../../../../../components/dashboard/EntryForm';

export default function EditRecord() {
  const params = useParams();
  const router = useRouter();
  const [rec, setRec] = useState(undefined); // undefined = loading, null = not found
  useEffect(() => { getRecord(params.id).then(setRec); }, [params.id]);
  if (rec === undefined) return <div><h1>Loading…</h1><p>Looking up this record.</p></div>;
  if (!rec) return <div><h1>Not found</h1><p>No saved record with this ID in the system.</p><Link href="/dashboard/cards">Back to Cards</Link></div>;
  return (
    <div>
      <h1>Edit — {rec.name}</h1>
      <p className="lead">Change any field and save. The Card and the Certificate are regenerated from the updated information.</p>
      <EntryForm
        initial={rec}
        submitLabel="Save changes"
        onSubmit={(form) => updateRecord(rec.id, form).then(() => router.push('/dashboard/records/' + rec.id))}
      />
      <p style={{ marginTop: 16 }}><Link href={'/dashboard/records/' + rec.id}>Cancel — back to record</Link></p>
    </div>
  );
}
