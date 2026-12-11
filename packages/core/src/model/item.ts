/** 아이템 등급 */
export type Quality =
  | 'normal'
  | 'superior'
  | 'magic'
  | 'rare'
  | 'crafted'
  | 'set'
  | 'unique'
  | 'runeword';

/** 장착 부위 */
export type Slot =
  | 'head'
  | 'torso'
  | 'weapon'
  | 'shield'
  | 'gloves'
  | 'belt'
  | 'feet'
  | 'amulet'
  | 'ring'
  | 'charm'
  | 'jewel';

// 게임 데이터 레코드(아이템 타입, 베이스, 접사, 스탯 …)는 @jupjup/data 의 게임 데이터 스키마를 그대로 쓴다.
// → catalog/catalog.ts 참고

/**
 * 실제로 관찰된 아이템 (향후 스크린샷 감정/수동 입력용).
 * 평가 엔진은 UI 가 아닌 이 데이터 구조를 입력으로 받는다.
 */
export interface ObservedItem {
  baseCode?: string;
  typeCode?: string;
  quality: Quality;
  itemLevel?: number;
  ethereal?: boolean;
  sockets?: number;
  mods: { stat: string; value: number; param?: string | number }[];
}
