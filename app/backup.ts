import { useState } from 'react';
import { rememberBackup } from '@/lib/backups';
import { count } from '@/lib/format';
import { exportBackup } from '@/lib/store';
import { useApp } from './state';

export function useBackup() {
  const { say } = useApp(), [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const backup = await exportBackup(), link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
      link.download = `keepsake-${backup.exportedAt.slice(0, 19).replace(/:/g, '-')}Z.json`;
      document.body.appendChild(link);
      try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 60000); }
      rememberBackup(); say(`Backup of ${count(backup.items.length + backup.projects.length, 'thing')} saved to Downloads`);
    } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  }
  return { busy, save };
}
