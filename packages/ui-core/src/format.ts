import type { Catalog } from '@jupjup/core';
import { createConditionFormatter } from './format-condition';
import { createStatFormatter } from './format-stats';
import { BASE_TIER_LABEL } from './labels';
import { createRuleLines } from './rule-lines';
import { createRunewordView } from './runeword-view';
import { createTooltip } from './tooltip';
import { createUniqueOptions } from './unique-options';

export * from './labels';
export * from './condition-line';
export type { RunewordBase, RunewordView } from './runeword-view';

/**
 * 화면 표시용 문구 (데스크톱·Raycast 공용). 카탈로그가 필요한 함수는 createFormatter 로 묶는다.
 * 문구를 만드는 코드는 역할별 파일에 있고 여기서는 이어 붙이기만 한다.
 */
export function createFormatter(catalog: Catalog) {
  const tooltip = createTooltip(catalog);
  /** 검색한 아이템의 베이스 등급. 종류면 속한 베이스가 모두 같은 등급일 때만 */
  function baseTier(item: { kind: 'base' | 'type'; code: string }): string | undefined {
    const tiers =
      item.kind === 'base'
        ? [catalog.base(item.code)?.tier]
        : catalog.data.bases.filter((b) => b.spawnable && catalog.typeChain(b.type).includes(item.code)).map((b) => b.tier);
    const set = new Set(tiers);
    const only = set.size === 1 ? [...set][0] : undefined;
    return only ? BASE_TIER_LABEL[only as keyof typeof BASE_TIER_LABEL] : undefined;
  }

  const stats = createStatFormatter(catalog, tooltip);
  const conditions = createConditionFormatter(catalog, tooltip, stats);
  const lines = createRuleLines(catalog, tooltip, conditions);
  const uniques = createUniqueOptions(catalog, tooltip, stats);
  const runewordView = createRunewordView(catalog, tooltip, lines);

  const { modNames, statNames, formatStat, formatStats, formatMods } = stats;
  const { formatCondition, formatSockets, formatEthereal, formatDefense } = conditions;
  return { modNames, statNames, formatStat, formatStats, formatMods, formatCondition, formatSockets, formatEthereal, formatDefense, baseTier, runewordView, ...lines, ...uniques };
}
export type Formatter = ReturnType<typeof createFormatter>;
