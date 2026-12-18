import type { DisplayMode, QuickResult } from '@jupjup/core';
import { QUALITY_LABEL, t } from './format';
import type { EmptyState } from './layout';

/** 조건 + 아이템으로 알아들었지만 맞는 규칙이 없을 때 ("레어 쌍패 모너크"). 아이템을 못 찾은 것도, 아이템에 규칙이 없는 것도 아님 */
export function combinedEmpty(quick: QuickResult, mode: DisplayMode): EmptyState | undefined {
  if (!quick.combined || quick.groups.length) return undefined;
  const items = [...new Set(quick.items.map((i) => t(i.label, mode)))].join(' · ');
  const quality = quick.query.quality ? `${t(QUALITY_LABEL[quick.query.quality]!, mode)} ` : '';
  return {
    title: '조건에 맞는 규칙 없음',
    description: `${quality}${items} — 등록된 규칙 중 이 조건에 맞는 것이 없습니다: ${quick.combined.conditions.join(' + ')}`,
  };
}
