import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { ListRow } from './List';
import { LOCALE } from '../i18n/lang';
import { tr } from '../i18n/tr';
import { dayKey } from '../lib/progress';
import { timeLabel } from '../lib/settings';
import { backupStatus, syncFresh, type BackupStatus } from '../lib/sync';
import { useEntries } from '../lib/useEntries';
import { tint } from '../theme';

function when(at: number): string {
  const d = new Date(at);
  const time = timeLabel(d.getHours(), d.getMinutes());
  return dayKey(d) === dayKey(new Date()) ? tr.account.today(time) : `${d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })} ${time}`;
}

/** Ayarlar > Hesap: fincan ve fotoğrafların hesaba gidip gitmediği. Dokununca şimdi yedekler. */
export function BackupRow() {
  const entries = useEntries(); // fincan eklenince/değişince yeniden okunur
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [phase, setPhase] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [failedAt, setFailedAt] = useState(0);
  const read = useCallback(() => {
    backupStatus().then((s) => s && setStatus(s), () => {});
  }, []);
  useEffect(() => {
    read();
    // Arka planda süren yedekleme bitince satır kendiliğinden güncellensin
    const t = setInterval(() => AppState.currentState === 'active' && read(), 5000);
    return () => clearInterval(t);
  }, [read, entries]);

  async function run() {
    if (phase === 'busy') return;
    setPhase('busy');
    const r = await syncFresh();
    setFailedAt(Date.now());
    setPhase(r === 'error' ? 'failed' : 'idle');
    read();
  }

  const waiting = status ? status.cups + status.photos : 0;
  const text =
    phase === 'busy'
      ? tr.account.backupBusy
      : phase === 'failed' && !((status?.lastAt ?? 0) > failedAt) // arka plandaki yedekleme sonra başardıysa uyarı kalkar
        ? tr.account.backupFailed
        : !status
          ? ' '
          : waiting
            ? tr.account.backupWaiting(status.cups, status.photos)
            : status.lastAt
              ? tr.account.backupDone(when(status.lastAt))
              : tr.account.backupDoneNoTime;
  return <ListRow icon="cloud-done-outline" tint={tint.sage} title={tr.account.backupTitle} subtitle={text} onPress={run} />;
}
