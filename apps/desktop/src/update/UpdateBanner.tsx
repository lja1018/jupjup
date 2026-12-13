import { checkForUpdate, skipUpdate, type ReleaseInfo, type UpdateHost } from '@jupjup/core';
import { updateNotice, type UpdateActionId, type UpdatePhase } from '@jupjup/ui-core';
import { useEffect, useState } from 'react';
import { createUpdateHost } from './host';

/** 새 버전 알림 줄 (있을 때만). 확인에 실패하면 아무것도 보이지 않는다 */
export function UpdateBanner() {
  const [update, setUpdate] = useState<{ host: UpdateHost; release: ReleaseInfo } | null>(null);
  const [phase, setPhase] = useState<UpdatePhase>({ kind: 'available' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const host = await createUpdateHost();
      const release = host && (await checkForUpdate(host));
      if (release && !cancelled) setUpdate({ host, release });
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!update) return null;
  const { host, release } = update;

  const run = async (id: UpdateActionId) => {
    if (id !== 'install') {
      setUpdate(null);
      if (id === 'skip') await skipUpdate(host, release).catch(() => {});
      return;
    }
    setPhase({ kind: 'installing' });
    try {
      const result = await host.install(release, (ratio) => setPhase({ kind: 'installing', ratio }));
      setPhase({ kind: 'installed', result });
    } catch (e) {
      setPhase({ kind: 'failed', reason: e instanceof Error ? e.message : String(e) });
    }
  };

  const notice = updateNotice(release, host.currentVersion, phase);
  return (
    <div className={`update-banner ${notice.tone}`} role="status">
      <b>{notice.title}</b>
      {notice.message && <span className="muted">{notice.message}</span>}
      {notice.tone === 'progress' && <progress value={notice.progress} />}
      <span className="spacer" />
      {notice.actions.map((a) => (
        <button key={a.id} className={a.id === 'install' ? 'primary' : ''} onClick={() => run(a.id)}>
          {a.label}
        </button>
      ))}
    </div>
  );
}
