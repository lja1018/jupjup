import { squash } from '../i18n/text';
import { FCR } from '../rules/fcr';
import { CLASS_NAMES } from '../rules/stat-labels';
import type { Catalog } from './catalog';
import { isNamedItem, parseKeywords, pickItems, QUALITY_KEYWORDS } from './quick';
import { typeLabel } from './type-labels';

/**
 * 직업 이름 + 아이템 ("팔라 방패", "소서 오브", "팔라방패") → 원래 검색이 알아듣는 이름으로 바꾼 검색어.
 * 직업을 부르는 이름은 광패(fcr.json)의 줄임말과 정식 이름을 그대로 쓴다.
 * 다른 검색으로 아무것도 못 찾은 검색어에만 쓴다 — searchAppraise() 가 부른다 ("네크 아뮬" 은 용도에 직업이 적힌 규칙이 나온다)
 */

/** 직업 순번(CLASS_NAMES 의 키) → 게임 데이터의 직업 코드 (classCode·staffMods) */
const CLASS_CODES = ['ama', 'sor', 'nec', 'pal', 'bar', 'dru', 'ass', 'war'];

/** 직업 이름 → 직업 코드. 긴 이름 먼저 ("팔라딘방패" 를 "팔라" 로 떼지 않게) */
const CLASS_WORDS: [string, string][] = FCR.classes
  .flatMap(({ class: n, short }) => [short, CLASS_NAMES[n]!.ko, CLASS_NAMES[n]!.en].map((name): [string, string] => [squash(name), CLASS_CODES[n]!]))
  .sort((a, b) => b[0].length - a[0].length);

/**
 * 이 직업의 아이템을 찾는 이름. 이 직업과 상관없는 아이템("소서 반지")이면 undefined
 * - 그 직업 전용이거나 그 직업 기술이 붙는 종류("오브", "원드")와 그 베이스 → 쓴 이름 그대로
 * - 공용 종류 바로 아래에 전용 종류가 있으면 → 전용 종류 ("방패" → 팔라딘 방패)
 */
function classItemName(catalog: Catalog, name: string, cls: string): string | undefined {
  const items = pickItems(catalog, name, Infinity).filter((i) => isNamedItem(i, name));
  const ofClass = (codes: Iterable<string>) => [...codes].some((c) => catalog.itemType(c)?.classCode === cls);
  const own = items.some((i) =>
    i.kind === 'type'
      ? ofClass(catalog.typeChain(i.code)) || catalog.itemType(i.code)?.staffMods === cls
      : ofClass(catalog.baseTypes(catalog.base(i.code)!)) || catalog.itemType(i.typeCode!)?.staffMods === cls,
  );
  if (own) return name;
  for (const { code } of items.filter((i) => i.kind === 'type')) {
    const narrow = catalog.data.itemTypes.find((t) => t.classCode === cls && t.parents.includes(code) && catalog.data.bases.some((b) => b.spawnable && b.type === t.code));
    const label = narrow && typeLabel(catalog, narrow.code);
    if (label?.ko) return label.ko;
  }
  return undefined;
}

/** 직업 이름을 떼거나 전용 종류로 바꾼 검색어 ("매직 팔라 방패 4솟" → 매직 팔라딘 방패 4솟). 바꿀 것이 없으면 undefined */
export function expandClassItem(catalog: Catalog, input: string): string | undefined {
  const { quality, ethereal, text } = parseKeywords(input);
  const words = text.split(/\s+/).filter(Boolean);
  for (const [at, word] of words.entries()) {
    const [name, cls] = CLASS_WORDS.find(([n]) => squash(word).startsWith(n)) ?? [];
    if (!name || !cls) continue;
    const glued = squash(word).slice(name.length);
    const rest = [...words.slice(0, at), ...(glued ? [glued] : []), ...words.slice(at + 1)];
    // 아이템 이름은 이어진 낱말. 긴 이름 먼저
    for (let len = rest.length; len >= 1; len--) {
      for (let start = 0; start + len <= rest.length; start++) {
        const item = classItemName(catalog, rest.slice(start, start + len).join(' '), cls);
        if (item) return [...(quality ? [QUALITY_KEYWORDS[quality][0]] : []), ...(ethereal ? ['에테'] : []), ...rest.slice(0, start), item, ...rest.slice(start + len)].join(' ');
      }
    }
  }
  return undefined;
}
