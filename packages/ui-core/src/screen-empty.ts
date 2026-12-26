import {
  appraise,
  notesFor,
  parseKeywords,
  QUALITY_KEYWORDS,
  splitCraftFamily,
  stripPunctuation,
  subtypesWithRules,
  suggestQueries,
  termMeaning,
  type AppraiseSearch,
  type ItemQuality,
  type QuickResult,
} from '@jupjup/core';
import { combinedEmpty } from './combined-empty';
import type { DefenseLines } from './defense-lines';
import { t } from './format';
import type { EmptyState } from './layout';
import { runewordMissEmpty } from './runeword-base-empty';
import type { ScreenContext } from './screen-context';
import { ITEM_NAME_MISSING, termEmpty } from './term-empty';

export const NO_OPTIONS = '쓸모있는 옵션 없음';
/** 규칙이 0개 = 아직 모름. 규칙이 성립하지 않거나(NO_OPTIONS) 사용 안 함으로 확정된 것(TypeNote.unused)과 다르다. 안내 문장 없이 작은 표시만 (사용자 2026-12-20) */
export const UNREGISTERED = '기준 없음';

/** 등급만 썼을 때 예로 들 아이템 (그 등급에 성립하는 규칙이 있는 것) */
const EXAMPLE_ITEM: Record<ItemQuality, string> = { magic: '모너크', rare: '반지', crafted: '장갑', normal: '모너크', superior: '모너크', set: '장갑', unique: '장갑' };

/** 등급·에테 단어만 있고 아이템 이름이 없는 검색어("매직", "에테")의 안내. 그런 검색어가 아니면 undefined */
function itemNameMissing(query: string): EmptyState | undefined {
  const { quality, ethereal, text } = parseKeywords(stripPunctuation(query));
  if (text || (!quality && !ethereal)) return undefined;
  const example = quality ? `${QUALITY_KEYWORDS[quality][0]} ${EXAMPLE_ITEM[quality]}` : '에테 콜로서스 블레이드';
  return { title: ITEM_NAME_MISSING, description: `예: ${example}` };
}

/** 결과가 없을 때의 안내 */
export function createScreenEmpty({ catalog, rules, notes, mode, quick }: ScreenContext, query: string, { onlyBaseDefense }: DefenseLines) {
  /** 결과 묶음이 하나도 없는 이유 */
  function noResults({ crafts, runewords }: Pick<AppraiseSearch, 'crafts' | 'runewords'>): EmptyState {
    return crafts.missing
      ? { title: '조합법 없음', description: `"${query.trim()}" — ${splitCraftFamily(query).family ? '이 계열로' : '크래프트로'} 만들 수 없는 아이템입니다` }
      : quick.items.length === 0 && runewords.length === 0
        ? (itemNameMissing(query) ?? { ...(knownTerm() ?? { title: '찾는 아이템이 없습니다', description: `"${quick.query.text}"` }), ...suggestions() })
        : quick.runewordBase?.miss
          ? { ...runewordMissEmpty(catalog, quick.runewordBase.miss, mode), ...suggestions() }
          : quick.combined
            ? { ...combinedEmpty(quick.combined, quick, mode), ...suggestions() }
            : anyKnown()
              ? { title: NO_OPTIONS, description: ['이 아이템은 어떤 등급에서도 규칙에 걸리지 않습니다', ...onlyBaseDefense()].join(' · ') }
              : (inSubtypes(quick.items) ?? { title: quick.items.slice(0, 3).map((i) => t(i.label, mode)).join(' · '), description: [UNREGISTERED, ...onlyBaseDefense()].join(' · ') });
  }

  /** 옵션 은어면 "찾는 아이템이 없습니다" 대신 그 뜻 */
  function knownTerm(): EmptyState | undefined {
    const meaning = termMeaning(catalog, rules, query);
    return meaning && termEmpty(meaning, quick.query.quality, mode);
  }

  function suggestions(): Pick<EmptyState, 'suggestions'> {
    const found = suggestQueries(catalog, rules, query);
    return found.length ? { suggestions: found.map((q) => ({ id: 'search', label: `혹시: ${q}`, payload: q })) } : {};
  }

  /** 찾은 아이템 중 어떤 등급이든 규칙이 있거나 사용 안 함이 확정된 것이 있는지 */
  function anyKnown(): boolean {
    return quick.items.some((item) =>
      (Object.keys(QUALITY_KEYWORDS) as ItemQuality[]).some((quality) => {
        const res = appraise(catalog, rules, { ...(item.kind === 'base' ? { baseCode: item.code } : { typeCode: item.code }), quality });
        return res.rules.length > 0 || notesFor(notes, res.possible.types, quality).some((n) => n.unused);
      }),
    );
  }

  /** 그 종류에는 규칙이 없지만 하위 종류에는 있을 때 ("방어구") — 규칙이 없다고 하지 않고 검색할 이름을 알려 준다 */
  function inSubtypes(items: QuickResult['items'], quality?: ItemQuality): EmptyState | undefined {
    const found = items.flatMap((i) => (i.kind === 'type' ? subtypesWithRules(catalog, rules, i.code, quality && [quality]) : []));
    if (!found.length) return undefined;
    const names = [...new Set(found.map((i) => t(i.label, mode)))];
    return { title: '더 좁은 종류로 검색하세요', description: `규칙이 있는 종류: ${names.join(' · ')}` };
  }

  return { noResults, inSubtypes };
}
export type ScreenEmpty = ReturnType<typeof createScreenEmpty>;
