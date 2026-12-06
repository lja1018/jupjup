import type { LocalizedText } from '../i18n/text';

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

/** ItemTypes.txt 의 한 행 (타입 계층) */
export interface ItemType {
  code: string;
  name: LocalizedText;
  /** 상위 타입 코드 (Equiv1/Equiv2) */
  parents: string[];
  slot?: Slot;
  /** 특정 클래스 전용 타입이면 클래스 코드 */
  classCode?: string;
}

/** Weapons/Armor/Misc.txt 의 아이템 베이스 */
export interface ItemBase {
  code: string;
  name: LocalizedText;
  typeCode: string;
  levelReq: number;
  /** 아이템 레벨(qlvl) */
  level: number;
  maxSockets: number;
}

/** 스탯 하나의 수치 범위 */
export interface Mod {
  /** ItemStatCost.txt 의 Stat 이름 (예: item_fasterattackrate) */
  stat: string;
  min: number;
  max: number;
  /** 스킬 ID 등 부가 파라미터 */
  param?: string | number;
}

/** MagicPrefix/MagicSuffix.txt 의 옵션 */
export interface Affix {
  id: string;
  kind: 'prefix' | 'suffix';
  name: LocalizedText;
  /** 같은 그룹 내 옵션은 중복 불가 */
  group: number;
  /** 옵션이 붙을 최소 아이템 레벨 */
  level: number;
  maxLevel?: number;
  /** 레어/크래프트에도 붙는지 */
  rare: boolean;
  allowedTypes: string[];
  excludedTypes: string[];
  mods: Mod[];
}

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
