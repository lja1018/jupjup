import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 한글 조합을 끝내 첫 클릭·엔터가 먹히지 않게 한다 (macOS).
 *
 * 마지막 글자가 조합 중이면 첫 클릭·엔터가 글자 확정에만 쓰이고 상세의 링크·태그나 동작에는 전달되지 않는다.
 * Raycast 는 조합 상태를 알려 주지 않지만, 확장이 검색어를 '지금과 다른 값'으로 바꾸면 입력칸에 다시 써서 조합이 끝난다
 * (같은 값은 무시). 그래서 입력이 멈추면 안 보이는 글자를 잠깐 붙였다가 뗀다.
 * 바꾸는 사이 사용자가 더 입력했으면 Raycast 가 이 변경을 무시한다 (입력 횟수를 비교함).
 */
const MARK = '​';
/** 입력이 멈췄다고 보는 시간. 검색어 알림 자체가 throttle 로 약 250ms 늦게 온다 */
const IDLE_MS = 400;
/** 검색어를 바꾼 뒤 이전 검색어의 늦은 알림을 무시하는 시간. throttle 250ms + 여유 */
const ECHO_MS = 1000;
const ENABLED = process.platform === 'darwin';

interface Options {
  /** 누를 결과(제안 포함)가 있을 때만 확정한다 — 없으면 아직 쓰는 중일 때가 많다 */
  ready: boolean;
}

/** List 의 searchText·onSearchTextChange 에 넣을 값(searchProps)과 검색어를 바꾸는 함수 */
export function useCommitHangul(text: string, setText: (x: string) => void, { ready }: Options) {
  /** 입력칸에 쓸 값. 평소에는 undefined (입력칸을 건드리지 않음) */
  const [field, setField] = useState<string>();
  /** 이미 확정한 검색어 — 되풀이하지 않게 */
  const committed = useRef<string>(undefined);

  /** 방금 통째로 바꾼 검색어 (제안 고르기) */
  const replaced = useRef<{ from: string; to: string; at: number }>(undefined);

  const onSearchTextChange = useCallback(
    (raw: string) => {
      const clean = raw.replaceAll(MARK, '');
      // 바꾸기 전에 일어난 변경(조합 확정)의 알림이 늦게 온 것. 받아들이면 이전 검색어로 돌아간다.
      // 그동안 쓴 값은 Raycast 가 거절했을 수 있어(입력 횟수가 다름) 다시 쓴다 — 이 알림으로 횟수가 맞춰져 이번에는 받아들인다
      const r = replaced.current;
      if (r && clean === r.from && Date.now() - r.at < ECHO_MS) {
        setField(r.to);
        return;
      }
      // 빈 입력칸에서 고른 것(최근 검색)은 늦게 확정될 글자가 없으니, 바꾼 검색어를 들은 뒤의 빈 값은 사용자가 지운 것
      if (r && !r.from && clean === r.to) replaced.current = undefined;
      // 붙인 글자가 끝에 그대로면 떼어 낸다. 뒤에 더 입력했으면 그 글자를 조합 중이므로 입력칸은 두고 검색에서만 뺀다
      setField(raw === clean + MARK ? clean : undefined);
      setText(clean);
    },
    [setText],
  );

  useEffect(() => {
    if (!ENABLED || !ready || committed.current === text || !/[가-힣]$/.test(text)) return;
    const id = setTimeout(() => {
      committed.current = text;
      setField(text + MARK);
    }, IDLE_MS);
    return () => clearTimeout(id);
  }, [text, ready]);

  // 다른 검색어로 바뀌면 다음에 같은 검색어를 다시 쳐도 확정한다
  useEffect(() => {
    if (committed.current !== text) committed.current = undefined;
  }, [text]);

  /** 검색어를 통째로 바꾼다 (제안 고르기). 입력칸에도 써야 하고, Raycast 가 알려 주면 위에서 다시 입력칸을 놓아준다 */
  const replaceText = useCallback(
    (next: string) => {
      replaced.current = { from: text, to: next, at: Date.now() };
      setField(next);
      setText(next);
    },
    [text, setText],
  );

  // 확정하는 사이 화면이 검색어를 바꿨으면(방어력: 다음 단계로 넘어가며 비움) 예전 값을 새 입력칸에 쓰지 않는다
  const current = field !== undefined && field.replaceAll(MARK, '') === text;
  return { searchProps: { onSearchTextChange, ...(current ? { searchText: field } : {}) }, replaceText };
}
