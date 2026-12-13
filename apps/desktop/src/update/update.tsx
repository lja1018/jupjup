import { checkForUpdate, checkForUpdateNow, skipUpdate, type ReleaseInfo, type UpdateHost } from '@jupjup/core';
import { UPDATE_CHECK_TEXT, updateCheckNotice, updateNotice, type UpdateActionId, type UpdateNotice } from '@jupjup/ui-core';
import { useEffect, useState } from 'react';
import { createUpdateHost } from './host';

interface UpdateProps {
  /** 지금 보일 알림 (없으면 줄 자체가 없음) */
  notice: UpdateNotice | null;
  run(id: UpdateActionId): void;
  /** 직접 확인. 업데이트할 수 없는 빌드면 없음 */
  check?: () => void;
  checking: boolean;
}

/** 앱을 열 때 새 버전을 확인한다 (실패하면 아무것도 보이지 않음). 직접 누른 확인은 결과를 항상 보인다 */
export function useUpdate(): UpdateProps {
  const [host, setHost] = useState<UpdateHost | null>(null);
  const [release, setRelease] = useState<ReleaseInfo | null>(null);
  const [notice, setNotice] = useState<UpdateNotice | null>(null);
  const [checking, setChecking] = useState(false);

  const offer = (h: UpdateHost, found: ReleaseInfo) => {
    setRelease(found);
    setNotice(updateNotice(found, h.currentVersion, { kind: 'available' }));
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const h = await createUpdateHost();
      if (!h || cancelled) return;
      setHost(h);
      const found = await checkForUpdate(h);
      if (found && !cancelled) offer(h, found);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const run = async (id: UpdateActionId) => {
    if (id !== 'install') {
      setNotice(null);
      if (id === 'skip' && host && release) await skipUpdate(host, release).catch(() => {});
      return;
    }
    if (!host || !release) return;
    const show = (phase: Parameters<typeof updateNotice>[2]) => setNotice(updateNotice(release, host.currentVersion, phase));
    show({ kind: 'installing' });
    try {
      const result = await host.install(release, (ratio) => show({ kind: 'installing', ratio }));
      show({ kind: 'installed', result });
    } catch (e) {
      show({ kind: 'failed', reason: e instanceof Error ? e.message : String(e) });
    }
  };

  const check = async () => {
    if (!host) return;
    setChecking(true);
    const result = await checkForUpdateNow(host);
    setChecking(false);
    if (result.kind === 'available') offer(host, result.release);
    else setNotice(updateCheckNotice(result, host.currentVersion));
  };

  // 받는 중에는 다시 확인하지 않는다 (진행 표시가 덮이지 않게)
  return { notice, run, checking: checking || notice?.tone === 'progress', ...(host ? { check } : {}) };
}

/** 버전 옆 '업데이트 확인' */
export function UpdateCheckButton({ check, checking }: UpdateProps) {
  if (!check) return null;
  return (
    <button type="button" disabled={checking} onClick={check}>
      {UPDATE_CHECK_TEXT.label}
    </button>
  );
}

/** 새 버전·확인 결과 알림 줄 (있을 때만) */
export function UpdateBanner({ notice, run }: UpdateProps) {
  if (!notice) return null;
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
