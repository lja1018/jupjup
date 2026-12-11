import type { UniqueItemRecord } from '@jupjup/data';
import { matchesQuery } from '../i18n/search';
import { TERMS } from '../rules/terms';
import type { Catalog } from './catalog';

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** 세트·유니크 이름 검색 별칭: 은어(terms.json uniques / sets) */
export function uniqueAliases(u: UniqueItemRecord): string[] {
  return [...(TERMS.uniques[u.key] ?? []), ...(u.setKey ? (TERMS.sets[u.setKey] ?? []) : [])];
}

/**
 * 세트·유니크 아이템을 이름·세트 이름·은어로 찾기 ("마수", "메피장", "트랑장", "트랑" → 세트 전체).
 * 정확히 같은 이름/은어가 있으면 그것만, 아니면 두 글자 이상 부분 일치.
 */
export function searchUniques(catalog: Catalog, query: string, kinds?: ('set' | 'unique')[], opts: { exactOnly?: boolean } = {}): UniqueItemRecord[] {
  const q = squash(query);
  if (!q) return [];
  const all = (catalog.data.uniques ?? []).filter((u) => u.spawnable && (!kinds || kinds.includes(u.kind)));
  const names = (u: UniqueItemRecord) => [u.name.ko, u.name.en, ...(u.setName ? [u.setName.ko, u.setName.en] : []), ...uniqueAliases(u)];
  const exact = all.filter((u) => names(u).some((n) => squash(n) === q));
  const found = exact.length
    ? exact
    : !opts.exactOnly && q.length >= 2
      ? all.filter((u) => matchesQuery(u.name, query, [...(u.setName ? [u.setName.ko, u.setName.en] : []), ...uniqueAliases(u)]))
      : [];
  // 같은 이름 여러 행 (무지개 단면 등) 은 하나만
  const seen = new Set<string>();
  return found.filter((u) => !seen.has(`${u.kind}:${u.key}`) && !!seen.add(`${u.kind}:${u.key}`));
}
