import { z } from 'zod';

/**
 * D2R 게임 내장 전리품 필터의 JSON 형식 (게임의 전리품 필터 화면에서 클립보드로 내보내고 가져오는 글자).
 * 공식 문서는 없다. 근거 = 사용자가 게임에서 직접 내보낸 필터 (2026-12-12) — TODO.md "전리품 필터 내보내기".
 * 소켓 수·아이템 레벨·강조 조건은 이 형식에 없다.
 */

/** 장비 등급. lowQuality = 하급, hiQuality = 상급 */
export type FilterRarity = 'lowQuality' | 'normal' | 'hiQuality' | 'magic' | 'rare' | 'set' | 'unique';

export interface LootFilterRule {
  name: string;
  enabled: boolean;
  ruleType: 'show' | 'hide';
  /** 게임 화면의 희귀도 항목 "무형/홈있음" (에테리얼이거나 소켓이 있는 회색 이름 아이템). 이것만 체크해서는 아무것도 숨겨지지 않고 함께 체크한 희귀도에 붙는다 (사용자 확인 2026-12-12). 무형·홈을 따로 고를 수 없다 */
  filterEtherealSocketed: boolean;
  equipmentRarity?: string[];
  /** 베이스 등급 (normal/exceptional/elite) */
  equipmentQuality?: string[];
  /** 장비 종류 묶음 (게임 고유 코드: daggs, armor, glove …) */
  equipmentCategory?: string[];
  /** 장비 베이스 코드 (bases.json 의 code 와 같음) */
  equipmentItemCode?: string[];
  itemCategory?: string[];
  itemCode?: string[];
  /** 이 값보다 적은 골드 */
  goldFilterValue?: number;
}

export interface LootFilter {
  name: string;
  rules: LootFilterRule[];
}

const codes = z.array(z.string()).optional();

// 모르는 키는 지우지 않는다 (패치로 조건이 늘어도 사용자의 규칙이 그대로 남게)
const LootFilterSchema = z
  .object({
    name: z.string(),
    rules: z.array(
      z
        .object({
          name: z.string(),
          enabled: z.boolean(),
          ruleType: z.enum(['show', 'hide']),
          filterEtherealSocketed: z.boolean(),
          equipmentRarity: codes,
          equipmentQuality: codes,
          equipmentCategory: codes,
          equipmentItemCode: codes,
          itemCategory: codes,
          itemCode: codes,
          goldFilterValue: z.number().optional(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

/** 게임에서 복사한 글자 → 필터. 필터가 아니면 undefined */
export function parseLootFilter(text: string): LootFilter | undefined {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return undefined;
  }
  const r = LootFilterSchema.safeParse(json);
  return r.success ? (r.data as LootFilter) : undefined;
}

/** 필터 → 게임에 붙여넣을 글자 (게임이 내보내는 것과 같은 4칸 들여쓰기) */
export function formatLootFilter(filter: LootFilter): string {
  return JSON.stringify(filter, null, 4);
}
