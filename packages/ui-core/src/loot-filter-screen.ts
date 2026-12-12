import {
  baseAliases,
  buildLootFilter,
  displayText,
  formatLootFilter,
  isOverridden,
  isShown,
  LOOT_FILTER_GROUPS,
  matchesQuery,
  mergeLootFilter,
  parseLootFilter,
  TYPE_ALIASES,
  typeLabel,
  type Catalog,
  type DisplayMode,
  type LootFilterBase,
  type LootFilterGroupId,
  type LootFilterOverrides,
} from '@jupjup/core';

/**
 * 전리품 필터 내보내기 화면: 규칙으로 정한 기본값을 보여 주고, 베이스마다 제외·추가를 골라 복사한다.
 * 고른 것을 보관하는 곳(localStorage·Raycast LocalStorage)과 쓰던 필터를 받는 방법(입력창·클립보드)은 플러그인이 맡는다.
 */
export interface LootFilterItem {
  base: LootFilterBase;
  name: string;
  /** 보임(true)·숨김(false) — 고른 것까지 반영 */
  shown: boolean;
  /** 기본값과 다르게 고름 */
  changed: boolean;
  /** 기본값의 이유: 규칙 용도 ("극딮 뚜껑") 또는 "규칙 없음" */
  reason: string;
}

export interface LootFilterSection {
  /** 아이템 종류 (투구·검 …) */
  title: string;
  items: LootFilterItem[];
}

export interface LootFilterScreen {
  /** 게임에 붙여넣을 글자 (검색어와 무관하게 전체) */
  payload: string;
  /** 고른 등급 묶음에서 검색어에 맞는 베이스 */
  sections: LootFilterSection[];
  /** 기본값과 다르게 고른 것 (모든 등급) */
  changes: { group: LootFilterGroupId; text: string; item: LootFilterItem }[];
  /** 쓰던 필터에서 이어 쓰는 규칙 이름 (골드·물약 …) */
  kept: string[];
  /**
   * 쓰던 필터 입력 상태. none = 없음, invalid = 필터가 아닌 글자, merged = 합침.
   * none·invalid 면 payload 에는 장비 규칙만 들어 있다
   */
  existing: 'none' | 'invalid' | 'merged';
}

export interface LootFilterScreenInput {
  /** lootFilterBases() 결과 (규칙이 바뀔 때만 다시 계산) */
  bases: LootFilterBase[];
  overrides: LootFilterOverrides;
  group: LootFilterGroupId;
  query?: string;
  existingText?: string;
  mode: DisplayMode;
}

/** 안내 문구 (모든 플러그인 공통) */
export const LOOT_FILTER_TEXT = {
  title: '전리품 필터',
  summary: '내 규칙으로 값어치 있는 옵션이 나올 수 있는 베이스만 보이는 것이 기본값이다. 베이스마다 숨기거나 보이게 바꿀 수 있다.',
  limit: '세트·유니크, 반지·목걸이·부적·주얼은 거르지 않는다. 옵션 수치·소켓 수·에테 여부로는 거를 수 없다.',
  keep: '게임에서 쓰던 필터를 복사해 오면 골드·물약·보석 같은 장비 외 규칙을 이어 쓴다. 장비 규칙은 여기서 만든 것으로 바뀐다.',
  invalid: '전리품 필터 글자가 아니라서 합치지 않았다.',
  howTo: '게임: ESC → 전리품 필터 → 클립보드에서 가져오기',
  search: '코로나, 투구, 극딮 …',
  copy: '필터 복사',
  copied: '필터를 복사했습니다',
  shown: '보임',
  hidden: '숨김',
  changed: '바꿈',
  showAll: '모두 보이기',
  hideAll: '모두 숨기기',
  reset: '모두 기본값으로',
} as const;

export function lootFilterScreen(catalog: Catalog, input: LootFilterScreenInput): LootFilterScreen {
  const { bases, overrides, group, mode } = input;
  const generated = buildLootFilter(catalog, bases, overrides);
  const text = input.existingText?.trim() ?? '';
  const existing = text ? parseLootFilter(text) : undefined;
  const filter = existing ? mergeLootFilter(catalog, existing, generated) : generated;

  const item = (base: LootFilterBase, g: LootFilterGroupId): LootFilterItem => {
    const uses = [...new Set(base.rules[g].flatMap((r) => (r.use ? [r.use] : [])))];
    return {
      base,
      name: displayText(catalog.base(base.code)!.name, mode),
      shown: isShown(base, g, overrides),
      changed: isOverridden(base, g, overrides),
      reason: uses.join(', ') || (base.rules[g].length ? `규칙 ${base.rules[g].length}개` : '규칙 없음'),
    };
  };

  const query = input.query?.trim() ?? '';
  const sections = new Map<string, LootFilterItem[]>();
  for (const base of bases) {
    const record = catalog.base(base.code)!;
    const label = typeLabel(catalog, record.type);
    const it = item(base, group);
    const hit =
      matchesQuery(record.name, query, baseAliases(record.code, record.name)) ||
      matchesQuery(label, query, TYPE_ALIASES[record.type]) ||
      (it.reason !== '규칙 없음' && matchesQuery({ ko: it.reason, en: '' }, query));
    if (!hit) continue;
    const title = displayText(label, mode === 'en' ? 'en' : 'ko');
    sections.set(title, [...(sections.get(title) ?? []), it]);
  }

  return {
    payload: formatLootFilter(filter),
    sections: [...sections].map(([title, items]) => ({ title, items })),
    changes: LOOT_FILTER_GROUPS.flatMap((g) =>
      bases
        .filter((b) => isOverridden(b, g.id, overrides))
        .map((b) => {
          const it = item(b, g.id);
          return { group: g.id, text: `${g.label} ${it.name} ${it.shown ? LOOT_FILTER_TEXT.shown : LOOT_FILTER_TEXT.hidden}`, item: it };
        }),
    ),
    kept: filter.rules.slice(0, filter.rules.length - generated.rules.length).map((r) => r.name),
    existing: existing ? 'merged' : text ? 'invalid' : 'none',
  };
}
