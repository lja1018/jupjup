import type { DisplayMode, ItemQuality, TermMeaning } from '@jupjup/core';
import { QUALITY_LABEL, t } from './format';
import type { EmptyState } from './layout';

/** 아이템 이름 없이는 찾을 수 없는 검색어의 안내 제목 */
export const ITEM_NAME_MISSING = '아이템 이름도 함께 입력하세요';

/** 옵션 은어로 알아들었지만 결과가 없을 때 그 뜻 ("뎀감 = 받는 물리 피해 감소 · 피해 감소") */
export function termEmpty({ term, meanings, example, unused }: TermMeaning, quality: ItemQuality | undefined, mode: DisplayMode): EmptyState {
  const meaning = `${term} = ${meanings.map((m) => m.map((x) => t(x, mode)).join(' + ')).join(' · ')}`;
  if (example) return { title: ITEM_NAME_MISSING, description: `${meaning} — 예: ${example}` };
  const where = quality ? `${t(QUALITY_LABEL[quality]!, mode)} 등급에 ` : '';
  return { title: unused ? `${where}이 옵션을 쓰는 기준 없음` : '찾는 아이템이 없습니다', description: meaning };
}
