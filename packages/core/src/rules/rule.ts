import type { CraftFamily, Quality, Slot } from '../model/item';

export type Tier = 'S' | 'A' | 'B';

/** 규칙이 적용되는 대상 */
export interface RuleTarget {
  slots?: Slot[];
  /** ItemTypes 코드 (상위 타입 지정 시 하위 타입 모두 포함) */
  types?: string[];
  qualities?: Quality[];
  /** 크래프트 종류 (이 중 하나). 없으면 어느 종류든. 크래프트 등급에만 적용되고 다른 등급에는 영향 없음 */
  crafts?: CraftFamily[];
  /** 한손 무기만 (양손 무기·바바리안 한손 가능 양손검 제외). 베이스의 twoHanded 로 판정 */
  oneHanded?: true;
  /** 양손 무기만 (바바리안 한손 가능 양손검 포함). 베이스의 twoHanded 로 판정 — oneHanded 와 함께 쓰지 않음 */
  twoHanded?: true;
  /** 제외할 종류 (하위 포함, 예: 투척 무기 thro) */
  excludeTypes?: string[];
  /** 에테리얼 아이템 (접사가 아닌 드랍 속성). 내구도 없는 베이스는 불가 */
  ethereal?: true;
  /** 특정 베이스만 (베이스 코드, 예: pab 세이크리드 타아지) */
  bases?: string[];
  /** 베이스 등급만 (노멀/익셉셔널/엘리트) */
  baseTiers?: ('normal' | 'exceptional' | 'elite')[];
  /** 세트/유니크: 특정 아이템만 (uniques.json 의 key = 영문 이름, 예: "Trang-Oul's Claws") */
  items?: string[];
}

/** 원하는 옵션 조건 하나 */
export interface ModCondition {
  stat: string;
  min?: number;
  max?: number;
  param?: string | number;
  /** 아이템 색을 바꾸는 접사(transformcolor)로 붙어야 인정 — 룩용. 색 이름은 적지 않는다 (접사 데이터에서 구해 표시) */
  colored?: true;
  /** 으뜸(퍼펙트) 수치 — 판정에는 쓰지 않고 표시만. 판단은 사용자 (min 은 "붙기만 하면") */
  best?: number;
  /** param 미지정일 때 제외할 param (예: "추가 스킬" = 이미 요구한 스킬 말고 아무 스킬) */
  excludeParams?: (string | number)[];
  /** 합계 조건: 이 스탯들의 합이 min 이상 (예: 레지합 = 화·번·냉·독 저항 합 80+). stat 은 대표(표시용) */
  sumStats?: string[];
  /** 합계 가중치 (sumStats 순서, 기본 1). 예: 전투링 = 힘 1 + 민첩 1 + 피 1/3 + 어레 1/5 + 민뎀 1.5 */
  sumWeights?: number[];
  /** 합계 조건에서 최소 몇 줄(서로 다른 스탯)이 붙어야 하는지. 예: 레지 2줄 */
  sumMinCount?: number;
  /** 스킬 발동 옵션의 최소 확률 % (예: 체라 = 연쇄 번개 8%). 레벨은 min/max */
  chance?: number;
}

/** "팔릴만한 옵션" 규칙 */
export interface Rule {
  id: string;
  target: RuleTarget;
  /** 모두 만족해야 하는 조건 */
  wanted: ModCondition[];
  /** 소켓 수 조건 (접사가 아니라 베이스 속성이라 wanted 와 분리). orNone = 소켓 없음(노솟)도 됨 — 예: 노솟 또는 4~5솟 */
  sockets?: { min?: number; max?: number; orNone?: true };
  /** 세트/유니크 방어력 조건. upgraded = 큐브 업그레이드(엘리트) 후 기준. 에테는 target.ethereal */
  defense?: { min: number; upgraded?: true };
  tier: Tier;
  /** 용도·별칭 (예: "본넥", "패캐마흡링", 룬워드 "슬픔") — 화면 제목 옆에 표시 */
  use?: string;
  /** 거래에서 특히 인기 있는 조합 — 화면에 ★ */
  popular?: true;
  /** 조건 외 참고 사항 (조건 재서술·티어 등 내부 메모는 쓰지 않음) */
  note?: string;
  /** 규칙이 기준으로 삼은 패치 (예: '2.6') */
  patch?: string;
  /**
   * 추가 옵션 묶음 (순위별). 필수(wanted·sockets)에 묶음의 옵션 하나가 더 붙은 경우를 각각 하나의 조합으로 본다.
   * 조합을 하나하나 규칙으로 쓰지 않기 위한 것 — 판정 때 expandRules() 가 펼친다.
   */
  extras?: RuleExtraGroup[];
  /** 추가 옵션 묶음의 순서가 선호 순위 — 카드의 같은 칸 안에서 묶음 사이를 띄운다 (사용자 2026-12-28) */
  ranked?: true;
  /** 필수만으로는 값어치 없음 — extras 중 하나가 더 붙어야 함 */
  extrasOnly?: true;
  /** 저장만 하고 어디에도 쓰지 않음 (감정·검색·전리품 필터에서 없는 규칙으로 본다). 형태·의미 검증은 똑같이 한다 */
  hidden?: true;
}

/** 추가 옵션 하나: 조건 하나(축약) 또는 여러 조건·소켓을 함께 */
export type RuleExtra = ModCondition | RuleExtraOption;

export interface RuleExtraOption {
  /** 필수에 더할 조건들 (모두) */
  wanted?: ModCondition[];
  /** 필수의 소켓 조건 대신 */
  sockets?: Rule['sockets'];
  /** 묶음 값 대신 (없으면 묶음 → 규칙 순) */
  tier?: Tier;
  use?: string;
  note?: string;
  popular?: true;
}

export interface RuleExtraGroup {
  /** 이 묶음 옵션이 붙었을 때의 등급 (예: 1순위 S) */
  tier: Tier;
  /** 이 중 하나 */
  any: RuleExtra[];
  /** 묶음 공통 용도·참고 (없으면 규칙 값) */
  use?: string;
  note?: string;
  popular?: true;
}

/**
 * 규칙 저장소. 실행 환경별로 구현을 주입한다.
 * - 개발 환경: 저장소의 packages/rules 를 읽고 쓴다 (desktop = Vite 개발 서버, raycast = Node fs)
 * - 릴리스: 빌드 당시 규칙을 번들한 읽기 전용 (rules/bundle.ts)
 * - web: IndexedDB + 가져오기/내보내기
 */
export interface RuleStore {
  load(): Promise<Rule[]>;
  /** 없으면 읽기 전용 */
  save?(rules: Rule[]): Promise<void>;
}
