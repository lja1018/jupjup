import { describe, expect, it } from 'vitest';
import { pickFolderGuide, updateCheckNotice, updateNotice, versionText, type UpdatePhase } from './update-notice';

const notice = (phase: UpdatePhase) => updateNotice({ version: '0.2.0', assets: [] }, '0.1.0', phase);

describe('업데이트 알림', () => {
  it('앱 버전과 게임 데이터 버전을 같이 보인다', () => {
    expect(versionText('1.0.0', '3.4.95032', false)).toBe('버전 1.0.0 · 데이터 3.4.95032');
    expect(versionText('1.0.0', '3.4.95032', true)).toBe('버전 1.0.0 (개발 중) · 데이터 3.4.95032');
  });

  it('새 버전이면 업데이트·건너뛰기·나중에', () => {
    const n = notice({ kind: 'available' });
    expect(n.title).toBe('새 버전 0.2.0');
    expect(n.message).toBe('지금 버전 0.1.0');
    expect(n.actions.map((a) => a.id)).toEqual(['install', 'skip', 'later']);
  });

  it('받는 동안에는 누를 것이 없고, 비율을 알 때만 진행률을 보인다', () => {
    expect(notice({ kind: 'installing' })).toEqual({ tone: 'progress', title: '0.2.0 받는 중', actions: [] });
    expect(notice({ kind: 'installing', ratio: 0.426 })).toMatchObject({ message: '43%', progress: 0.426 });
  });

  it('끝나면 다시 열리는지, 사용자가 확인해야 하는지 알려 준다', () => {
    expect(notice({ kind: 'installed', result: 'restarting' }).message).toContain('다시 열립니다');
    expect(notice({ kind: 'installed', result: 'needs-user-confirm' }).title).toContain('0.2.0 폴더를 선택');
  });

  it('폴더를 고르는 안내에 선택할 폴더 이름이 나온다', () => {
    for (const os of ['macos', 'windows'] as const) {
      const guide = pickFolderGuide(os, '0.2.0');
      expect(guide.title).toContain('0.2.0 폴더');
      expect(guide.message).toContain('안에 보이는 0.2.0 폴더를 선택');
    }
  });

  it('실패하면 이유와 함께 다시 시도할 수 있다', () => {
    expect(notice({ kind: 'failed', reason: '연결 끊김' })).toMatchObject({ tone: 'error', message: '연결 끊김', actions: [{ id: 'install', label: '다시 시도' }, { id: 'skip' }, { id: 'later' }] });
  });
});

describe('직접 누른 확인의 결과', () => {
  it('새 버전이 없어도 결과를 알려 주고, 닫기만 있다', () => {
    const results: Parameters<typeof updateCheckNotice>[0][] = [{ kind: 'latest' }, { kind: 'preparing', release: { version: '0.2.0', assets: [] } }, { kind: 'failed' }];
    const notices = results.map((r) => updateCheckNotice(r, '0.1.0'));
    expect(notices.map((n) => n.title)).toEqual(['최신 버전입니다', '새 버전 0.2.0 준비 중', '업데이트를 확인하지 못했습니다']);
    for (const n of notices) expect(n.actions).toEqual([{ id: 'later', label: '닫기' }]);
  });
});
