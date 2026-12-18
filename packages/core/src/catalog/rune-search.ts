import type { RuneRecord, RunewordRecord } from '@jupjup/data';
import { squash, type LocalizedText } from '../i18n/text';
import { toChoseong } from '../i18n/search';
import type { Catalog } from './catalog';
import { runeName } from './runewords';

/**
 * 룬으로 찾기: 룬 이름(한글·영문·초성)·코드("벡스", "jah", "ㅂㅅ", "r26") → 그 룬과, 그 룬이 들어가는 룬워드.
 * 이름은 게임의 정식 이름만 쓰고 전체가 같아야 한다 — 룬 이름이 짧아서 일부만 맞추면 아무 데나 걸린다.
 */
export interface RuneSearchResult {
  /** 검색어의 낱말마다 맞는 룬. 초성은 여러 룬에 맞을 수 있다 ("ㅇㅇ" → 이오·우움·오움) */
  words: RuneRecord[][];
  /** 낱말의 룬이 모두 들어가는 룬워드 (데이터 순). 같은 룬을 두 번 쓰면 두 개 들어가는 것만 */
  runewords: RunewordRecord[];
  /**
   * 룬을 찾은 것인지 분명하지 않은 검색어: 한글 한 글자("자" — 자이언트 …를 치는 중일 수 있음)나 초성.
   * "룬" 을 붙이거나("자 룬") 여러 룬을 쓰면 분명한 것으로 본다 (초성은 여전히 아님)
   */
  ambiguous: boolean;
}

const CHOSEONG = /^[ㄱ-ㅎ]+$/;

/** 낱말 하나에 맞는 룬 (정식 이름·코드 전체 일치, 자음만 쓰면 초성) */
function runesNamed(catalog: Catalog, word: string): RuneRecord[] {
  const same = (n: LocalizedText, code: string) =>
    CHOSEONG.test(word) ? toChoseong(squash(n.ko)) === word : [n.ko, n.en, code].some((x) => squash(x) === word);
  return (catalog.data.runes ?? []).filter((r) => same(runeName(catalog, r.code), r.code));
}

/** 룬 목록에서 낱말마다 서로 다른 자리의 룬을 하나씩 고를 수 있는지 */
function usesAll(runes: string[], words: Set<string>[]): boolean {
  const [first, ...rest] = words;
  return !first || runes.some((r, i) => first.has(r) && usesAll(runes.filter((_, j) => j !== i), rest));
}

/** 검색어의 모든 낱말이 룬일 때만 결과가 있다 ("벡스 오움", "자+베르"). 아니면 undefined */
export function searchRunes(catalog: Catalog, query: string): RuneSearchResult | undefined {
  let saidRune = false;
  const texts: string[] = [];
  for (const token of query.split(/[\s+,·/]+/).filter(Boolean)) {
    // "벡스 룬" · "벡스룬" · "Vex Rune" 의 '룬' 은 떼어 낸다
    const word = squash(token).replace(/(룬|rune)$/, '');
    if (word !== squash(token)) saidRune = true;
    if (word) texts.push(word);
  }
  if (!texts.length) return undefined;
  // 자음 하나는 너무 많은 것에 맞는다 — 룬이라고 썼거나 다른 룬과 함께 쓴 때만
  if (!saidRune && texts.every((x) => /^[ㄱ-ㅎ]$/.test(x))) return undefined;

  const words: RuneRecord[][] = [];
  for (const text of texts) {
    const runes = runesNamed(catalog, text);
    if (!runes.length) return undefined;
    words.push(runes);
  }
  const sets = words.map((rs) => new Set(rs.map((r) => r.code)));
  const runewords = (catalog.data.runewords ?? []).filter((rw) => usesAll(rw.runes, sets));
  const choseong = texts.some((x) => CHOSEONG.test(x));
  // 초성 여러 개가 우연히 룬 이름과 같을 뿐 만들 수 있는 룬워드가 없으면 룬을 찾은 것이 아니다
  if (choseong && !runewords.length) return undefined;
  return { words, runewords, ambiguous: choseong || (!saidRune && texts.length === 1 && /^[가-힣]$/.test(texts[0]!)) };
}
