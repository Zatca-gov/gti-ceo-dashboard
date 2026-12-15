'use client';
import { useRouter } from 'next/navigation';
import { addRecord } from '../../../../lib/dashboard/store';
import WelderEntryForm from '../../../../components/dashboard/WelderEntryForm';

export default function NewWelderEntry() {
  const router = useRouter();
  return (
    <div>
      <WelderEntryForm
        submitLabel="Generate certificate"
        onSubmit={(form) => addRecord(form).then((rec) => router.push('/dashboard/records/' + rec.id + '?new=1'))}
      />
    </div>
  );
}
