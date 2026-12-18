import { runewordTypes, type Catalog, type DisplayMode, type LocalizedText, type RunewordMiss } from '@jupjup/core';
import { QUALITY_LABEL, t } from './format';
import type { EmptyState } from './layout';

/** 룬워드 + 베이스로 알아들었지만 만들 수 없는 조합일 때 그 이유 ("수수 모너크") */
export function runewordMissEmpty(catalog: Catalog, { runeword, item, reason }: RunewordMiss, mode: DisplayMode): EmptyState {
  const names = (xs: LocalizedText[]) => xs.map((x) => t(x, mode)).join('·');
  const why = (): string => {
    if (reason.kind === 'quality') return `룬워드는 ${names([QUALITY_LABEL.normal!, QUALITY_LABEL.superior!])} 아이템에만 만들 수 있습니다`;
    if (reason.kind === 'sockets') return `${runeword.runes.length}소켓이 필요한데 최대 ${reason.max}소켓입니다`;
    const { allowed, excluded } = runewordTypes(catalog, runeword);
    return `이 룬워드가 들어가는 종류: ${names(allowed)}${excluded.length ? ` (${names(excluded)} 제외)` : ''}`;
  };
  return { title: '만들 수 없는 룬워드', description: `${t(runeword.name, mode)} + ${t(item.label, mode)} — ${why()}` };
}

/** 만들 수는 있지만 그 베이스에 이 룬워드로 적어 둔 규칙이 없을 때 ("인내 콜블") */
export const NO_RUNEWORD_RULE: Pick<EmptyState, 'title' | 'description'> = {
  title: '이 룬워드로 등록된 규칙 없음',
  description: '만들 수는 있지만, 이 아이템에 이 룬워드 용도로 등록된 규칙이 없습니다.',
};
