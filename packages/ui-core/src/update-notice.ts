import type { InstallResult, ReleaseInfo, UpdateCheckResult } from '@jupjup/core';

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

/**
 * 받은 폴더를 사용자가 직접 골라야 하는 플러그인(Raycast)이 선택 창을 열기 전에 보여 주는 안내.
 * 복사해 두는 경로는 folderName 의 상위 폴더 — 골라야 할 폴더의 경로를 붙여넣으면 그 안으로 들어가 버려서 고를 수 없다
 */
export function pickFolderGuide(os: 'macos' | 'windows', folderName: string): { title: string; message: string; confirm: string } {
  return {
    title: `${folderName} 폴더를 선택하세요`,
    message: `받은 위치를 복사해 두었습니다. 선택 창에서 ${os === 'macos' ? '⌘⇧G 를 누르고 붙여넣은 뒤 Enter' : '주소 줄에 붙여넣고 Enter'} → 안에 보이는 ${folderName} 폴더를 선택하면 지금 확장이 새 버전으로 바뀝니다.`,
    confirm: '선택 창 열기',
  };
}

const SKIP = { id: 'skip', label: '이 버전 건너뛰기' } as const;
const LATER = { id: 'later', label: '나중에' } as const;

/** '업데이트 확인' 버튼 */
export const UPDATE_CHECK_TEXT = { label: '업데이트 확인', checking: '업데이트 확인 중' } as const;

/** 직접 누른 확인에서 설치할 새 버전이 없을 때의 알림 (있으면 updateNotice) */
export function updateCheckNotice(result: Exclude<UpdateCheckResult, { kind: 'available' }>, currentVersion: string): UpdateNotice {
  const actions: UpdateNotice['actions'] = [{ id: 'later', label: '닫기' }];
  switch (result.kind) {
    case 'latest':
      return { tone: 'success', title: '최신 버전입니다', message: `지금 버전 ${currentVersion}`, actions };
    case 'preparing':
      return { tone: 'info', title: `새 버전 ${result.release.version} 준비 중`, message: '설치 파일이 아직 올라오지 않았습니다. 잠시 뒤 다시 확인해 주세요', actions };
    case 'failed':
      return { tone: 'error', title: '업데이트를 확인하지 못했습니다', message: '인터넷 연결을 확인하고 다시 눌러 주세요', actions };
  }
}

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
        : { tone: 'success', title: `${release.version} 받음 — ${release.version} 폴더를 선택하면 설치됩니다`, message: '받은 위치를 복사해 두었습니다', actions: [] };
    case 'failed':
      return { tone: 'error', title: '업데이트 실패', message: phase.reason, actions: [{ id: 'install', label: '다시 시도' }, SKIP, LATER] };
  }
}
