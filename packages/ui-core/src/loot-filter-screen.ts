import { buildLootFilter, formatLootFilter, mergeLootFilter, parseLootFilter, type Catalog, type Rule } from '@jupjup/core';
import type { Row } from './layout';

/**
 * 전리품 필터 내보내기 화면. 플러그인은 쓰던 필터 글자를 받는 방법(입력창·클립보드)과 복사만 맡는다.
 */
export interface LootFilterScreen {
  /** 게임에 붙여넣을 글자 */
  payload: string;
  /** 숨기는 장비: 필터 규칙마다 한 줄 (value = 베이스 수, full = 베이스 이름) */
  hidden: Row[];
  /** 쓰던 필터에서 이어 쓰는 규칙 이름 (골드·물약 …) */
  kept: string[];
  /**
   * 쓰던 필터 입력 상태. none = 없음, invalid = 필터가 아닌 글자, merged = 합침.
   * none·invalid 면 payload 에는 장비 규칙만 들어 있다
   */
  existing: 'none' | 'invalid' | 'merged';
}

/** 내보내기·가져오기 안내 (모든 플러그인 공통 문구) */
export const LOOT_FILTER_TEXT = {
  title: '전리품 필터',
  summary: '내 규칙으로 값어치 있는 옵션이 나올 수 없는 베이스·등급을 숨긴다. 세트·유니크, 반지·목걸이·부적·주얼은 거르지 않는다.',
  limit: '옵션 수치·소켓 수·에테 여부는 필터로 거를 수 없어서, 규칙이 하나라도 성립할 수 있는 베이스는 그 등급을 모두 보여 준다.',
  keep: '게임에서 쓰던 필터를 복사해 오면 골드·물약·보석 같은 장비 외 규칙을 이어 쓴다. 장비 규칙은 줍줍 규칙으로 바뀐다.',
  invalid: '전리품 필터 글자가 아니라서 합치지 않았다.',
  howTo: '게임: ESC → 전리품 필터 → 클립보드에서 가져오기',
  copy: '필터 복사',
  copied: '필터를 복사했습니다',
} as const;

export function lootFilterScreen(catalog: Catalog, input: { rules: Rule[]; existingText?: string }): LootFilterScreen {
  const generated = buildLootFilter(catalog, input.rules);
  const text = input.existingText?.trim() ?? '';
  const existing = text ? parseLootFilter(text) : undefined;
  const filter = existing ? mergeLootFilter(catalog, existing, generated) : generated;
  return {
    payload: formatLootFilter(filter),
    hidden: generated.rules.map((r) => {
      const codes = r.equipmentItemCode;
      return codes
        ? { text: r.name, value: `${codes.length}종`, full: codes.map((c) => catalog.base(c)?.name.ko ?? c).join(', ') }
        : { text: r.name, value: '전부' };
    }),
    kept: filter.rules.slice(0, filter.rules.length - generated.rules.length).map((r) => r.name),
    existing: existing ? 'merged' : text ? 'invalid' : 'none',
  };
}
