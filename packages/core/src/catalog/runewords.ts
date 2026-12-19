import type { ItemBaseRecord, RunewordRecord } from '@jupjup/data';
import { expandRules } from '../rules/expand';
import { squash, type LocalizedText } from '../i18n/text';
import { matchesQuery } from '../i18n/search';
import type { Rule } from '../rules/rule';
import { TERMS } from '../rules/terms';
import type { Catalog } from './catalog';
import { maxSocketsFor } from './satisfy';
import { typeLabel } from './type-labels';

/** 룬워드 검색 별칭: 은어(terms.json runewords) + 단어 첫 글자 줄임말 ("명예의 굴레" → "명굴") */
export function runewordAliases(rw: RunewordRecord): string[] {
  const words = rw.name.ko.trim().split(/\s+/);
  return [...(TERMS.runewords[rw.name.en] ?? []), ...(words.length >= 2 ? [words.map((w) => w[0]).join('')] : [])];
}

/** 검색어가 룬워드 이름(한글·영문)이나 약어와 정확히 같은지. 일부만 맞은 룬워드("오브" → 핸드 오브 저스티스)와 구분한다 */
export function isRunewordName(rw: RunewordRecord, query: string): boolean {
  const q = squash(query);
  return [rw.name.ko, rw.name.en, ...runewordAliases(rw)].some((n) => squash(n) === q);
}

/** 검색어가 룬워드 정식 이름의 앞부분인지 (두 글자부터: "수수" → 수수께끼) */
export function startsRunewordName(rw: RunewordRecord, query: string): boolean {
  const q = squash(query);
  return q.length >= 2 && [rw.name.ko, rw.name.en].some((n) => squash(n).startsWith(q));
}

/** 룬워드를 그 베이스에 만들 수 없는 이유: 종류가 안 맞음 / 소켓이 모자람 */
export type RunewordMisfit = { kind: 'type' } | { kind: 'sockets'; max: number };

/** 이 베이스에 만들 수 없으면 그 이유, 만들 수 있으면 undefined */
export function runewordMisfit(catalog: Catalog, rw: RunewordRecord, base: ItemBaseRecord): RunewordMisfit | undefined {
  const types = catalog.baseTypes(base);
  if (!rw.itypes.some((t) => types.has(t)) || rw.etypes.some((t) => types.has(t))) return { kind: 'type' };
  const max = maxSocketsFor(catalog, { baseCode: base.code, quality: 'normal' });
  return max >= rw.runes.length ? undefined : { kind: 'sockets', max };
}

/** 룬워드 이름·은어로 찾기. 정확히 같은 이름/은어가 있으면 그것만 */
export function searchRunewords(catalog: Catalog, query: string): RunewordRecord[] {
  const q = query.trim();
  if (!q) return [];
  const all = catalog.data.runewords ?? [];
  const exact = all.filter((r) => isRunewordName(r, q));
  if (exact.length) return exact;
  // 부분 일치는 두 글자 이상일 때만 (한 글자로 수십 개 뜨지 않게)
  return squash(q).length >= 2 ? all.filter((r) => matchesQuery(r.name, q, runewordAliases(r))) : [];
}

/** 룬 코드 → 이름 ("r26" → 벡스) */
export function runeName(catalog: Catalog, code: string): LocalizedText {
  const t = catalog.text(code) ?? catalog.base(code)?.name ?? { ko: code, en: code };
  return { ko: t.ko.replace(/\s*룬$/, ''), en: t.en.replace(/\s*Rune$/, '') };
}

/** 추가 패치 표기 ("110" → "1.10", "D2R Ladder 3" → "D2R 래더 시즌 3") */
export function runewordPatch(rw: RunewordRecord): string | undefined {
  const p = rw.patchRelease;
  if (!p) return undefined;
  return p
    .split(/,\s*/)
    .map((x) =>
      /^1\d\d$/.test(x)
        ? `${x[0]}.${x.slice(1)}`
        : x === 'Previously Ladder Only'
          ? '예전 래더 전용'
          : x.replace(/^D2R Ladder (\d+)$/, 'D2R 래더 시즌 $1'),
    )
    .join(' · ');
}

/** 들어갈 수 있는 종류 ("무기", "검·도끼") / 제외 종류 */
export function runewordTypes(catalog: Catalog, rw: RunewordRecord): { allowed: LocalizedText[]; excluded: LocalizedText[] } {
  const label = (c: string) => {
    const l = typeLabel(catalog, c);
    return { ko: l.ko || l.en, en: l.en };
  };
  return { allowed: rw.itypes.map(label), excluded: rw.etypes.map(label) };
}

const usePatterns = new WeakMap<RunewordRecord, RegExp>();

/** 규칙 용도(use)에 룬워드 이름·은어가 단어로 들어갔는지 보는 정규식 ("슬픔 · 고뇌", "착란 재료") */
export function runewordUsePattern(rw: RunewordRecord): RegExp {
  let re = usePatterns.get(rw);
  if (!re) {
    const names = [rw.name.ko, ...runewordAliases(rw)].filter((n) => n.length >= 2 || n === rw.name.ko);
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    usePatterns.set(rw, (re = new RegExp(`(^|[\\s·/])(${names.map(esc).join('|')})(?=$|[\\s·/])`)));
  }
  return re;
}

/** 이 룬워드의 뼈대 규칙: 규칙 용도(use)에 룬워드 이름·은어가 있는 것 */
export function runewordBaseRules(rw: RunewordRecord, rules: Rule[]): Rule[] {
  const re = runewordUsePattern(rw);
  return expandRules(rules).filter((r) => r.use && re.test(r.use));
}
