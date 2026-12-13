import { TERMS } from './terms';

/**
 * 화면 표시용 짧은 이름 (거래 은어). 정확한 명칭은 툴팁으로.
 * 데이터는 terms.json 의 display·combos (사용자 은어 중 한 스탯을 가리키는 것).
 */
export const SHORT_LABELS: Record<string, string> = TERMS.display;

/** 같은 접사 하나에 붙는 묶음의 은어 (조건 수치가 모두 같을 때 "올레 15") */
export const SHORT_COMBOS: { stats: string[]; label: string; sameValue?: boolean }[] = TERMS.combos;

export type Element = 'fire' | 'light' | 'cold' | 'poison' | 'all' | 'life' | 'mana';

/** 속성 옵션 (저항·원소 피해) → 속성. 뱃지 색용 */
const LIFE = ['maxhp', 'lifedrainmindam', 'item_maxhp_percent', 'item_hp_perlevel', 'hpregen', 'item_healafterkill', 'item_healafterdemonkill'];
const MANA = ['maxmana', 'manadrainmindam', 'item_maxmana_percent', 'item_mana_perlevel', 'manarecoverybonus', 'item_manaafterkill'];

export function statElement(stat: string): Element | undefined {
  if (LIFE.includes(stat)) return 'life';
  if (MANA.includes(stat)) return 'mana';
  if (/^(max)?fire|^fire/.test(stat) || stat.includes('fire')) return 'fire';
  if (stat.includes('light')) return 'light';
  if (stat.includes('cold')) return 'cold';
  if (stat.includes('poison') && stat !== 'item_poisonlengthresist') return 'poison';
  return undefined;
}
