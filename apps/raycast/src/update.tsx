import { Action, ActionPanel, Icon, showToast, Toast } from '@raycast/api';
import { checkForUpdate, skipUpdate, type ReleaseInfo } from '@jupjup/core';
import { updateNotice, type UpdateActionId, type UpdatePhase } from '@jupjup/ui-core';
import { useCallback, useEffect, useState } from 'react';
import { updateHost as host } from './update-host';

const STYLE = { info: Toast.Style.Success, progress: Toast.Style.Animated, success: Toast.Style.Success, error: Toast.Style.Failure } as const;

export interface UpdateProps {
  release: ReleaseInfo;
  run: (id: UpdateActionId) => void;
}

/** 새 버전이 있으면 알림(토스트)을 띄우고, 토스트가 사라진 뒤에도 쓸 수 있게 동작 패널용 값을 돌려준다 */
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

  useEffect(() => {
    if (!host) return;
    void checkForUpdate(host).then(async (found) => {
      if (!found) return;
      setRelease(found);
      await showToast(toastOptions(found, { kind: 'available' }));
    });
  }, []);

  return release && { release, run: (id) => void run(release, id) };
}

/** 모든 항목의 동작 패널 끝 (새 버전이 있을 때만) */
export function UpdateActions({ release, run }: UpdateProps) {
  const notice = updateNotice(release, host!.currentVersion, { kind: 'available' });
  return (
    <ActionPanel.Section title={notice.title}>
      {notice.actions
        .filter((a) => a.id !== 'later')
        .map((a) => (
          <Action key={a.id} title={a.label} icon={a.id === 'install' ? Icon.Download : Icon.XMarkCircle} onAction={() => run(a.id)} />
        ))}
    </ActionPanel.Section>
  );
}
