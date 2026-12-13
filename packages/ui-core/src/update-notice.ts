import type { InstallResult, ReleaseInfo } from '@jupjup/core';

/** 지금 쓰는 앱·게임 데이터 버전. 개발 빌드의 버전은 마지막으로 릴리스한 번호라서 (버전은 릴리스할 때만 올린다) '개발 중'을 붙여 구분한다 */
export const versionText = (appVersion: string, patch: string | undefined, development: boolean) => [`버전 ${appVersion}${development ? ' (개발 중)' : ''}`, ...(patch ? [`데이터 ${patch}`] : [])].join(' · ');

/** 업데이트 진행 상태 (플러그인이 들고 있다) */
export type UpdatePhase =
  | { kind: 'available' }
  /** ratio = 받은 비율 0~1 (모르면 없음) */
  | { kind: 'installing'; ratio?: number }
  | { kind: 'installed'; result: InstallResult }
  | { kind: 'failed'; reason: string };

export type UpdateActionId =
  | 'install'
  /** 이 버전은 다시 알리지 않음 */
  | 'skip'
  /** 이번에만 닫기 (다음에 열면 다시 알림). 알림이 저절로 사라지는 플러그인은 그리지 않아도 된다 */
  | 'later';

export interface UpdateNotice {
  tone: 'info' | 'progress' | 'success' | 'error';
  title: string;
  message?: string;
  /** 0~1 */
  progress?: number;
  actions: { id: UpdateActionId; label: string }[];
}

/** 받은 폴더를 사용자가 직접 골라야 하는 플러그인(Raycast)이 선택 창을 열기 전에 보여 주는 안내 */
export function pickFolderGuide(os: 'macos' | 'windows'): { title: string; message: string; confirm: string } {
  return {
    title: '받은 폴더를 선택하세요',
    message: `폴더 경로를 복사해 두었습니다. 선택 창에서 ${os === 'macos' ? '⌘⇧G 를 누르고 붙여넣은 뒤 Enter' : '주소 줄에 붙여넣고 Enter'} → 그 폴더를 선택하면 지금 확장이 새 버전으로 바뀝니다.`,
    confirm: '선택 창 열기',
  };
}

const SKIP = { id: 'skip', label: '이 버전 건너뛰기' } as const;
const LATER = { id: 'later', label: '나중에' } as const;

/** 새 버전 알림. 설치는 사용자가 '업데이트'를 눌러야 시작한다 */
export function updateNotice(release: ReleaseInfo, currentVersion: string, phase: UpdatePhase): UpdateNotice {
  switch (phase.kind) {
    case 'available':
      return { tone: 'info', title: `새 버전 ${release.version}`, message: `지금 버전 ${currentVersion}`, actions: [{ id: 'install', label: '업데이트' }, SKIP, LATER] };
    case 'installing': {
      const { ratio } = phase;
      return {
        tone: 'progress',
        title: `${release.version} 받는 중`,
        ...(ratio === undefined ? {} : { message: `${Math.round(ratio * 100)}%`, progress: ratio }),
        actions: [],
      };
    }
    case 'installed':
      return phase.result === 'restarting'
        ? { tone: 'success', title: `${release.version} 설치 중`, message: '끝나면 앱이 다시 열립니다', actions: [] }
        : { tone: 'success', title: `${release.version} 받음 — 폴더를 선택하면 설치됩니다`, message: '폴더 경로를 복사해 두었습니다', actions: [] };
    case 'failed':
      return { tone: 'error', title: '업데이트 실패', message: phase.reason, actions: [{ id: 'install', label: '다시 시도' }, SKIP, LATER] };
  }
}
