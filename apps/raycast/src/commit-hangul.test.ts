import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * 실제 훅을 Raycast 입력칸의 규칙(앱 코드에서 확인, 2026-12-18)대로 움직이는 가짜 입력칸에 물려 본다.
 * - 입력칸 값이 바뀔 때마다 횟수를 센다. 알림은 throttle 로 250ms 뒤에 마지막 값만, 그때의 횟수와 함께 온다
 * - 확장이 쓴 값은 확장이 마지막으로 들은 횟수가 지금 횟수와 같을 때만 받아들인다
 */
const react = vi.hoisted(() => {
  const slots: { v?: unknown; deps?: unknown[]; cleanup?: (() => void) | void }[] = [];
  const api = { slots, at: 0, effects: [] as (() => void)[], dirty: false };
  const slot = (init: () => unknown) => (slots[api.at] ??= { v: init() }) && slots[api.at++]!;
  const changed = (s: { deps?: unknown[] }, deps: unknown[]) => !s.deps || deps.some((d, i) => d !== s.deps![i]);
  return Object.assign(api, {
    useState(init?: unknown) {
      const s = slot(() => init);
      return [s.v, (x: unknown) => { if (x !== s.v) { s.v = x; api.dirty = true; } }];
    },
    useRef: (init: unknown) => slot(() => ({ current: init })).v,
    useCallback(fn: unknown, deps: unknown[]) {
      const s = slot(() => fn);
      if (changed(s, deps)) { s.v = fn; s.deps = deps; }
      return s.v;
    },
    useEffect(fn: () => (() => void) | void, deps: unknown[]) {
      const s = slot(() => undefined);
      if (changed(s, deps)) { s.deps = deps; api.effects.push(() => { s.cleanup?.(); s.cleanup = fn(); }); }
    },
  });
});
vi.mock('react', () => react);

const platform = process.platform;
Object.defineProperty(process, 'platform', { value: 'darwin' });
const { useCommitHangul } = await import('./commit-hangul');
Object.defineProperty(process, 'platform', { value: platform });

function mount() {
  let text = '';
  const setText = (x: string) => { if (x !== text) { text = x; react.dirty = true; } };
  const input = { value: '', count: 0 };
  let heard = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hook!: ReturnType<typeof useCommitHangul>;
  let sent: string | undefined;
  const change = (value: string) => {
    if (value === input.value) return;
    input.value = value;
    input.count++;
    clearTimeout(timer);
    timer = setTimeout(() => {
      heard = input.count;
      hook.searchProps.onSearchTextChange(input.value);
      render(true);
    }, 250);
  };
  function render(force = false) {
    while (react.dirty || force) {
      force = react.dirty = false;
      react.at = 0;
      hook = useCommitHangul(text, setText, { ready: text !== '' });
      react.effects.splice(0).forEach((f) => f());
      const { searchText } = hook.searchProps as { searchText?: string };
      const key = `${searchText}|${heard}`;
      if (key !== sent && searchText !== undefined && heard === input.count) change(searchText);
      sent = key;
    }
  }
  render(true);
  const wait = (ms: number) => { for (let i = 0; i < ms; i += 10) { vi.advanceTimersByTime(10); render(); } };
  return { wait, type: change, input, pick: (x: string) => { hook.replaceText(x); render(); }, text: () => text, shown: () => input.value.replaceAll('​', '') };
}

beforeEach(() => { vi.useFakeTimers(); react.slots.length = 0; react.dirty = false; });
afterEach(() => vi.useRealTimers());

describe('useCommitHangul', () => {
  it('입력이 멈추면 조합을 끝내고 검색어는 그대로', () => {
    const f = mount();
    f.type('모나크');
    f.wait(3000);
    expect([f.text(), f.input.value]).toEqual(['모나크', '모나크']);
    expect(f.input.count).toBe(3); // 입력 + 안 보이는 글자 붙이기 + 떼기
  });

  it('제안을 언제 골라도 이전 검색어로 돌아가지 않는다', () => {
    const bad: number[] = [];
    for (let at = 260; at <= 2000; at += 10) {
      react.slots.length = 0;
      const f = mount();
      f.type('매직 모나크');
      f.wait(at);
      f.pick('매직 모너크');
      let reverted = false;
      for (let i = 0; i < 300; i++) { f.wait(10); reverted ||= f.text() !== '매직 모너크'; }
      if (reverted || f.input.value !== '매직 모너크') bad.push(at);
    }
    expect(bad).toEqual([]);
  });

  it('고른 직후 조합 중이던 글자가 확정되며 이전 검색어가 다시 들어와도 고른 것을 지킨다', () => {
    for (const late of [10, 100, 300, 500]) {
      react.slots.length = 0;
      const f = mount();
      f.type('매직 모나크');
      f.wait(300);
      f.pick('매직 모너크');
      f.wait(late);
      f.type('매직 모나크');
      f.wait(3000);
      expect([f.text(), f.input.value], String(late)).toEqual(['매직 모너크', '매직 모너크']);
    }
  });

  it('고른 뒤 이어서 치거나 지운 것은 그대로 받는다', () => {
    for (const next of ['매직 모너크 방', '매직 모너', '']) {
      for (const at of [300, 700, 1000, 1500]) {
        react.slots.length = 0;
        const f = mount();
        f.type('매직 모나크');
        f.wait(at);
        f.pick('매직 모너크');
        f.wait(600);
        f.type(next);
        f.wait(3000);
        expect([f.text(), f.shown()], `${at} ${next}`).toEqual([next, next]);
      }
    }
  });

  it('빈 검색창에서 고르면(최근 검색) 그대로 남고, 고르자마자 지워도 되살아나지 않는다', () => {
    for (const before of ['', '모']) {
      for (const at of [300, 500, 800, 1500]) {
        react.slots.length = 0;
        const f = mount();
        f.type(before);
        f.wait(1000);
        f.type('');
        f.wait(260);
        f.pick('매직 모너크');
        f.wait(at);
        expect([f.text(), f.shown()], `${before} ${at}`).toEqual(['매직 모너크', '매직 모너크']);
        f.type('');
        f.wait(3000);
        expect([f.text(), f.shown()], `${before} ${at} 지움`).toEqual(['', '']);
      }
    }
  });

  it('한참 뒤에 직접 이전 검색어를 다시 치면 그것으로 찾는다', () => {
    const f = mount();
    f.type('모나크');
    f.wait(1500);
    f.pick('모너크');
    f.wait(2000);
    f.type('모나크');
    f.wait(2000);
    expect([f.text(), f.input.value]).toEqual(['모나크', '모나크']);
  });
});
