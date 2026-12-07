'use client';
import { useRouter } from 'next/navigation';
import { addRecord } from '../../../../lib/dashboard/store';
import WelderEntryForm from '../../../../components/dashboard/WelderEntryForm';

export default function NewWelderEntry() {
  const router = useRouter();
  return (
    <div>
      <h1>New Welder Entry</h1>
      <p className="lead">Enter the welder&rsquo;s data once and save it. The Welder Card and the Certificate are both generated from this saved information.</p>
      <WelderEntryForm
        submitLabel="Save — create Welder Card & Certificate"
        onSubmit={(form) => addRecord(form).then((rec) => router.push('/dashboard/records/' + rec.id + '?new=1'))}
      />
    </div>
  );
}
