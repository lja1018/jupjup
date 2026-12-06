import type { Quality, Slot } from '../model/item';

export type Tier = 'S' | 'A' | 'B';

/** 규칙이 적용되는 대상 */
export interface RuleTarget {
  slots?: Slot[];
  /** ItemTypes 코드 (상위 타입 지정 시 하위 타입 모두 포함) */
  types?: string[];
  qualities?: Quality[];
}

/** 원하는 옵션 조건 하나 */
export interface ModCondition {
  stat: string;
  min?: number;
  max?: number;
  param?: string | number;
}

/** "팔릴만한 옵션" 규칙 */
export interface Rule {
  id: string;
  target: RuleTarget;
  /** 모두 만족해야 하는 조건 */
  wanted: ModCondition[];
  tier: Tier;
  note?: string;
  /** 규칙이 기준으로 삼은 패치 (예: '2.6') */
  patch?: string;
}

/**
 * 규칙 저장소. 실행 환경별로 구현을 주입한다.
 * - desktop(dev): Vite dev server 를 통한 파일 저장
 * - desktop(Tauri): Tauri fs
 * - raycast: Node fs
 * - web: IndexedDB + 가져오기/내보내기
 */
export interface RuleStore {
  load(): Promise<Rule[]>;
  save(rules: Rule[]): Promise<void>;
}
