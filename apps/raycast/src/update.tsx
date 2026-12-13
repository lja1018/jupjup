import { Action, Icon, showToast, Toast } from '@raycast/api';
import { checkForUpdate, checkForUpdateNow, skipUpdate, type ReleaseInfo } from '@jupjup/core';
import { UPDATE_CHECK_TEXT, updateCheckNotice, updateNotice, type UpdateActionId, type UpdatePhase } from '@jupjup/ui-core';
import { useCallback, useEffect, useState } from 'react';
import { updateHost as host } from './update-host';

const STYLE = { info: Toast.Style.Success, progress: Toast.Style.Animated, success: Toast.Style.Success, error: Toast.Style.Failure } as const;

export interface UpdateProps {
  /** 설치할 새 버전 (없으면 '업데이트 확인'만) */
  release?: ReleaseInfo;
  run: (id: UpdateActionId) => void;
  check: () => void;
}

/** 새 버전이 있으면 알림(토스트)을 띄우고, 토스트가 사라진 뒤에도 쓸 수 있게 동작 패널용 값을 돌려준다. 개발 빌드면 undefined */
export function useUpdate(): UpdateProps | undefined {
  const [release, setRelease] = useState<ReleaseInfo>();

  const run = useCallback(async (target: ReleaseInfo, id: UpdateActionId) => {
    if (!host || id === 'later') return;
    if (id === 'skip') {
      setRelease(undefined);
      await skipUpdate(host, target);
      return;
    }
    const toast = await showToast(toastOptions(target, { kind: 'installing' }));
    const show = (phase: UpdatePhase) => Object.assign(toast, toastOptions(target, phase));
    try {
      let shown = 0;
      const result = await host.install(target, (ratio) => {
        // 토스트 갱신이 몰리지 않게 5% 마다
        if (ratio - shown < 0.05) return;
        shown = ratio;
        show({ kind: 'installing', ratio });
      });
      show({ kind: 'installed', result });
    } catch (e) {
      show({ kind: 'failed', reason: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  function toastOptions(target: ReleaseInfo, phase: UpdatePhase): Toast.Options {
    const notice = updateNotice(target, host!.currentVersion, phase);
    const action = (id: UpdateActionId): Toast.ActionOptions | undefined => {
      const found = notice.actions.find((a) => a.id === id);
      return found && { title: found.label, onAction: (toast) => void toast.hide().then(() => run(target, id)) };
    };
    return { style: STYLE[notice.tone], title: notice.title, message: notice.message, primaryAction: action('install'), secondaryAction: action('skip') };
  }

  async function offer(found: ReleaseInfo) {
    setRelease(found);
    await showToast(toastOptions(found, { kind: 'available' }));
  }

  useEffect(() => {
    if (host) void checkForUpdate(host).then((found) => found && offer(found));
  }, []);

  /** 직접 누른 확인 — 새 버전이 없거나 실패해도 결과를 알린다 */
  async function check() {
    if (!host) return;
    await showToast({ style: Toast.Style.Animated, title: UPDATE_CHECK_TEXT.checking });
    const result = await checkForUpdateNow(host);
    if (result.kind === 'available') return offer(result.release);
    const notice = updateCheckNotice(result, host.currentVersion);
    await showToast({ style: STYLE[notice.tone], title: notice.title, message: notice.message });
  }

  return host ? { release, run: (id) => void (release && run(release, id)), check: () => void check() } : undefined;
}

/** 모든 항목의 동작 패널 끝, 버전 묶음 안: 새 버전이 있으면 업데이트·건너뛰기, 그리고 항상 '업데이트 확인' */
export function UpdateActions({ release, run, check }: UpdateProps) {
  const actions = release ? updateNotice(release, host!.currentVersion, { kind: 'available' }).actions.filter((a) => a.id !== 'later') : [];
  return (
    <>
      {actions.map((a) => (
        <Action key={a.id} title={a.id === 'install' ? `${release!.version} ${a.label}` : a.label} icon={a.id === 'install' ? Icon.Download : Icon.XMarkCircle} onAction={() => run(a.id)} />
      ))}
      <Action title={UPDATE_CHECK_TEXT.label} icon={Icon.ArrowClockwise} onAction={check} />
    </>
  );
}
