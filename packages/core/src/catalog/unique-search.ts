import type { UniqueItemRecord } from '@jupjup/data';
import { matchesQuery } from '../i18n/search';
import { TERMS } from '../rules/terms';
import type { Catalog } from './catalog';
import { squash } from '../i18n/text';
import { TYPE_ALIASES, TYPE_LABELS_KO, typeLabel } from './type-labels';

/** 세트·유니크 이름 검색 별칭: 은어(terms.json uniques / sets) */
export function uniqueAliases(u: UniqueItemRecord): string[] {
  return [...(TERMS.uniques[u.key] ?? []), ...(u.setKey ? (TERMS.sets[u.setKey] ?? []) : [])];
}

/** 세트를 부르는 이름: 정식 이름 + "…의" 앞부분 ("트래그울의 화신" → "트래그울") + 은어 */
function setNames(u: UniqueItemRecord): string[] {
  if (!u.setKey || !u.setName) return [];
  const owner = /^(.+?)의\s/.exec(u.setName.ko)?.[1];
  return [u.setName.ko, u.setName.en, ...(owner ? [owner] : []), ...(TERMS.sets[u.setKey] ?? [])].filter(Boolean);
}

/** "세트 이름 + 부위" ("트랑방패", "트랑울 장갑") → 그 세트의 그 부위. 부위는 종류 이름·별칭과 정확히 같아야 한다 */
function searchSetPart(catalog: Catalog, all: UniqueItemRecord[], q: string): UniqueItemRecord[] {
  return all.filter((u) => {
    const base = u.setKey ? catalog.base(u.baseCode) : undefined;
    if (!base) return false;
    const types = catalog.baseTypes(base);
    return setNames(u).some((n) => {
      const name = squash(n);
      if (!q.startsWith(name) || q.length === name.length) return false;
      const part = q.slice(name.length);
      return Object.keys(TYPE_LABELS_KO).some((code) => {
        const label = typeLabel(catalog, code);
        return types.has(code) && [label.ko, label.en, ...(TYPE_ALIASES[code] ?? [])].some((x) => squash(x) === part);
      });
    });
  });
}

/**
 * 세트·유니크 아이템을 이름·세트 이름·은어로 찾기 ("마수", "메피장", "트랑장", "트랑" → 세트 전체, "트랑방패" → 그 부위).
 * 정확히 같은 이름/은어가 있으면 그것만, 없으면 세트 + 부위, 그래도 없으면 두 글자 이상 부분 일치.
 */
export function searchUniques(catalog: Catalog, query: string, kinds?: ('set' | 'unique')[], opts: { exactOnly?: boolean } = {}): UniqueItemRecord[] {
  const q = squash(query);
  if (!q) return [];
  const all = (catalog.data.uniques ?? []).filter((u) => u.spawnable && (!kinds || kinds.includes(u.kind)));
  const names = (u: UniqueItemRecord) => [u.name.ko, u.name.en, ...(u.setName ? [u.setName.ko, u.setName.en] : []), ...uniqueAliases(u)];
  const named = all.filter((u) => names(u).some((n) => squash(n) === q));
  const exact = named.length ? named : searchSetPart(catalog, all, q);
  const found = exact.length
    ? exact
    : !opts.exactOnly && q.length >= 2
      ? all.filter((u) => matchesQuery(u.name, query, [...(u.setName ? [u.setName.ko, u.setName.en] : []), ...uniqueAliases(u)]))
      : [];
  // 같은 이름 여러 행 (무지개 단면 등) 은 하나만
  const seen = new Set<string>();
  return found.filter((u) => !seen.has(`${u.kind}:${u.key}`) && !!seen.add(`${u.kind}:${u.key}`));
}
