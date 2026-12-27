/**
 * game/<patch>/*.json 의 형태 (= core 가 2단계에서 읽어 갈 계약).
 * 원본 txt 에 최대한 충실하게 두고, 해석(속성→스탯 해석, 붙을 수 있는 옵션 계산 등)은 core 에서 한다.
 * 순수 타입만 둔다 (런타임 의존 없음).
 */

/** core 의 LocalizedText 와 같은 모양 */
export interface LocalizedString {
  ko: string;
  en: string;
}

/** game/<patch>/meta.json */
export interface DatasetMeta {
  /** 데이터 형식 버전 — 게임 데이터 구조를 바꾸면 올린다 */
  schemaVersion: 1;
  patch: string;
  sources: { excel: string[]; strings: string[] };
  counts: Record<string, number>;
  warnings: string[];
}

/** game/<patch>/item-types.json — ItemTypes.txt */
export interface ItemTypeRecord {
  code: string;
  /** ItemType 열 (영문 설명). 게임 문자열 테이블에 대응 키가 없다 */
  name: string;
  /** Equiv1, Equiv2 */
  parents: string[];
  /** 자기 자신 제외, 가까운 순서의 모든 상위 타입 (사이클/미지 코드는 경고 후 무시) */
  ancestors: string[];
  /** BodyLoc1, BodyLoc2 (head, tors, rarm, larm, neck, rrin, lrin, belt, feet, glov …) */
  bodyLocs: string[];
  /** Magic=1: 항상 매직 이상으로만 나옴 (주얼, 참 등) */
  alwaysMagic: boolean;
  /** Rare: 레어로 나올 수 있는지 */
  canBeRare: boolean;
  /** Normal=1: 항상 노멀 */
  alwaysNormal: boolean;
  beltable: boolean;
  throwable: boolean;
  /** MaxSockets1~3 / MaxSocketsLevelThreshold1~2 */
  maxSockets: [number, number, number];
  maxSocketsLevelThreshold: [number, number];
  /** StaffMods: 이 타입이 받는 클래스 스킬 자동 옵션의 클래스 */
  staffMods?: string;
  /** Class: 클래스 전용 아이템 타입 */
  classCode?: string;
  storePage?: string;
  /** Rarity: 자동 드롭 표(armo60 등)에서 이 종류의 베이스가 뽑히는 비중 */
  rarity: number;
  /** TreasureClass=1: 레벨 3 단위의 자동 드롭 표(weap3, weap6 …)가 있음 */
  treasureClass?: true;
}

export type BaseCategory = 'weapon' | 'armor' | 'misc';
export type BaseTier = 'normal' | 'exceptional' | 'elite';

/** game/<patch>/bases.json — Weapons/Armor/Misc.txt 통합 */
export interface ItemBaseRecord {
  code: string;
  category: BaseCategory;
  /** namestr (문자열 키) */
  nameKey: string;
  name: LocalizedString;
  type: string;
  type2?: string;
  /** qlvl */
  level: number;
  levelReq: number;
  /** "magic lvl" — 접사 레벨(alvl) 계산에 쓰임 */
  magicLevel: number;
  /** gemsockets */
  maxSockets: number;
  /** auto prefix — 오토 모드 그룹 (AutoMagic.txt 의 group) */
  autoPrefix?: number;
  reqStr: number;
  reqDex: number;
  spawnable: boolean;
  /** 0=클래식, 100=확장 */
  version: number;
  /** normcode/ubercode/ultracode 기준 등급 (없으면 생략) */
  tier?: BaseTier;
  normCode?: string;
  uberCode?: string;
  ultraCode?: string;
  durability?: number;
  /** nodurability=1 → 내구도 없음 (에테 불가 판단에 쓰임) */
  noDurability: boolean;
  quest: boolean;
  /** InvTrans — 인벤토리 그림에서 색이 바뀌는 범위의 분류. 0(안 바뀜)이면 생략 */
  invTrans?: number;
  weapon?: {
    minDam: number;
    maxDam: number;
    twoHandMinDam?: number;
    twoHandMaxDam?: number;
    minMisDam?: number;
    maxMisDam?: number;
    twoHanded: boolean;
    oneOrTwoHanded: boolean;
    speed: number;
    rangeAdder: number;
    strBonus: number;
    dexBonus: number;
  };
  armor?: {
    minAc: number;
    maxAc: number;
    block: number;
    speed: number;
  };
}

/** 접사의 한 옵션 (Properties 코드 기준. 스탯 해석은 core 에서) */
export interface AffixModRecord {
  /** Properties.txt code (예: res-all, dmg%, skilltab) 또는 PropertyGroups.txt code */
  property: string;
  /** property 가 PropertyGroups 의 묶음 코드면 true (후보 중 무작위 선택) */
  propertyGroup?: true;
  param?: string;
  min: number;
  max: number;
}

/** game/<patch>/affixes.json — MagicPrefix/MagicSuffix.txt + AutoMagic.txt(오토 모드) */
export interface AffixRecord {
  /** `p<행번호>` / `s<행번호>` / `a<행번호>` — 원본 이름은 중복되므로 행 번호로 식별 */
  id: string;
  /** auto = 오토 모드 (베이스의 auto prefix 그룹에서 하나, 접두·접미 개수와 별개) */
  /** superior = QualityItems.txt 상급 품질 옵션 (접두/접미와 별개, 하나) */
  kind: 'prefix' | 'suffix' | 'auto' | 'superior';
  /** Name (item-nameaffixes 문자열 키) */
  nameKey: string;
  name: LocalizedString;
  version: number;
  spawnable: boolean;
  /** 레어/크래프트에도 붙는지 */
  rare: boolean;
  level: number;
  maxLevel?: number;
  levelReq: number;
  classSpecific?: string;
  classCode?: string;
  classLevelReq?: number;
  /** transformcolor — 이 접사가 붙으면 아이템 그래픽 색이 바뀜 (예: dred, dblu, blac). 룩용 판정 */
  transformColor?: string;
  frequency: number;
  group: number;
  mods: AffixModRecord[];
  /** itype1~N */
  includeTypes: string[];
  /** etype1~N */
  excludeTypes: string[];
}

/** game/<patch>/properties.json — Properties.txt */
export interface PropertyRecord {
  code: string;
  stats: { func: number; stat?: string; set?: number; val?: number }[];
}

/**
 * game/<patch>/property-groups.json — PropertyGroups.txt (워록 확장 이후 추가된 파일).
 * 접사/유니크의 옵션 코드가 이 묶음을 가리키면 후보 속성 중에서 골라 붙는다.
 */
export interface PropertyGroupRecord {
  code: string;
  id: number;
  /** PickMode (원본 값 그대로. 의미 해석은 core 에서) */
  pickMode: number;
  options: {
    property: string;
    paramMin?: number;
    paramMax?: number;
    min: number;
    max: number;
    chance: number;
  }[];
}

/** game/<patch>/stats.json — ItemStatCost.txt */
export interface StatRecord {
  stat: string;
  id: number;
  signed: boolean;
  saveBits?: number;
  saveAdd?: number;
  saveParamBits?: number;
  valShift?: number;
  encode?: number;
  /** 연산 종류. 2~5 = 레벨 비례 (opBase 스탯 값만큼 곱함) */
  op?: number;
  /** 레벨 비례 스탯의 나눗수 = 2^opParam (예: 3 → 값 ÷ 8, 1 → 값 ÷ 2) */
  opParam?: number;
  opBase?: string;
  descPriority?: number;
  descFunc?: number;
  descVal?: number;
  /** descstrpos/descstrneg/descstr2 — item-modifiers 템플릿 (예: "%+d to Strength") */
  desc?: {
    posKey?: string;
    negKey?: string;
    str2Key?: string;
    pos?: LocalizedString;
    neg?: LocalizedString;
    str2?: LocalizedString;
  };
  /** 같은 그룹 스탯이 모두 같을 때 묶어서 표시 (예: 모든 저항) */
  group?: {
    id: number;
    func?: number;
    val?: number;
    posKey?: string;
    negKey?: string;
    str2Key?: string;
    pos?: LocalizedString;
    neg?: LocalizedString;
    str2?: LocalizedString;
  };
}

/** game/<patch>/skills.json — Skills.txt + SkillDesc.txt (클래스 스킬만) */
export interface SkillRecord {
  /** 스킬 ID (item_singleskill 등의 param) */
  id: number;
  /** Skills.txt 의 skill 이름 (영문 내부명) */
  skill: string;
  name: LocalizedString;
  /** charclass (ama, sor, nec, pal, bar, dru, ass, war) */
  classCode: string;
  /** 스킬 트리 페이지 (SkillDesc SkillPage, 1~3) */
  tree: number;
  /** item_addskill_tab 의 param = 클래스 순번 × 3 + (tree − 1) */
  tabParam: number;
  reqLevel: number;
}

/**
 * game/<patch>/item-skills.json — 아이템 옵션이 가리키지만 클래스 트리에는 없는 스킬 (마을 차원문, 착란 변신 …).
 * 클래스 스킬 목록(스태프 모드·규칙 편집기)과 섞이지 않게 skills.json 과 나눈다.
 */
export interface ItemSkillRecord {
  id: number;
  skill: string;
  name: LocalizedString;
}

/** game/<patch>/skill-tabs.json — item_addskill_tab param → 트리 이름 */
export interface SkillTabRecord {
  param: number;
  classCode: string;
  tree: number;
  /** StrSklTabItemN (item-modifiers) */
  nameKey: string;
  /** 값 자리(%+d) 를 뺀 이름 (예: 악마 기술 / Demon Skills) */
  name: LocalizedString;
}

/** game/<patch>/strings.json — 키 → {ko, en}. 원문(색상 코드, 서식 템플릿) 그대로 */
export type StringsRecord = Record<string, LocalizedString>;

/** game/<patch>/uniques.json — UniqueItems.txt + SetItems.txt (고정 옵션 아이템) */
export interface UniqueItemRecord {
  /** u<행> / s<행> */
  id: string;
  kind: 'unique' | 'set';
  /** index 열 (영문 이름 = 문자열 키). 같은 이름이 여러 행일 수 있음 (예: 무지개 단면) */
  key: string;
  name: LocalizedString;
  baseCode: string;
  /** lvl (드랍 qlvl) */
  level: number;
  levelReq: number;
  /** spawnable=1 이고 disabled 아님 */
  spawnable: boolean;
  /** rarity: 같은 베이스의 유니크(세트) 중 이것이 뽑히는 비중 */
  rarity: number;
  /** DropConditionCalc: 헬에서만 떨어짐 */
  hellOnly?: true;
  /** invtransform — 인벤토리 그림에 입히는 색 (colors.txt 코드: cgrn, lblu …) */
  invColor?: string;
  /** 고정 옵션 (min~max 굴림). 세트 부분/전체 보너스 제외 */
  mods: AffixModRecord[];
  /** 세트 아이템: 세트 이름 */
  setKey?: string;
  setName?: LocalizedString;
  /**
   * 세트 아이템 부분 보너스 (SetItems aprop{n}a/b): 같은 세트 items 개 착용 시 붙는 옵션.
   * 여기에 방어 % 가 있으면 방어력은 베이스 최대 + 1 고정 (사용자 확인 2026-12-11, 예: 불멸왕의 영혼집 601 + 400 = 1001)
   */
  setBonus?: { items: number; /** 개수가 아니라 이 아이템(key)을 함께 착용했을 때 (add func 1 — 시버브의 방패뿐) */ with?: string; mods: AffixModRecord[] }[];
  firstLadderSeason?: number;
  lastLadderSeason?: number;
}

/** game/<patch>/sets.json — Sets.txt (세트 전체 보너스) */
export interface SetRecord {
  /** index 열 = UniqueItemRecord.setKey */
  key: string;
  /** 같은 세트를 items 개 착용하면 붙는 옵션 (PCode{n}a/b) */
  partial: { items: number; mods: AffixModRecord[] }[];
  /** 전부 착용하면 붙는 옵션 (FCode1~8) */
  full: AffixModRecord[];
}

/** game/<patch>/runewords.json — Runes.txt (완성된 룬워드만) */
export interface RunewordRecord {
  /** Name 열 (Runeword11) = 문자열 키 */
  key: string;
  name: LocalizedString;
  /** 룬 순서 (misc 코드 r01…) — 소켓 수 = 길이 */
  runes: string[];
  /** 들어갈 수 있는 아이템 종류 / 제외 종류 */
  itypes: string[];
  etypes: string[];
  mods: AffixModRecord[];
  /** *Patch Release (예: 110, "Previously Ladder Only") */
  patchRelease?: string;
  firstLadderSeason?: number;
  lastLadderSeason?: number;
}

/** game/<patch>/runes.json — Gems.txt 중 룬. 룬워드 mods 에는 룬 자체 옵션이 빠져 있어 따로 더해야 한다 */
export interface RuneRecord {
  /** misc 코드 (r01…) */
  code: string;
  /** weaponMod — 무기에 박았을 때 */
  weaponMods: AffixModRecord[];
  /** helmMod — 투구·갑옷에 박았을 때 */
  armorMods: AffixModRecord[];
  /** shieldMod — 방패에 박았을 때 */
  shieldMods: AffixModRecord[];
}

/** 큐브 재료 한 칸 (예: "fhl,mag,upg" → code fhl, qualifiers [mag, upg]) */
export interface CubeInputRecord {
  /** 베이스 코드 또는 아이템 종류 코드 */
  code: string;
  /** mag=매직, upg=익셉셔널·엘리트 단계도 허용 … (원본 그대로) */
  qualifiers: string[];
  quantity: number;
}

export interface CraftModRecord extends AffixModRecord {
  /** 붙을 확률 %. 없으면 항상 */
  chance?: number;
}

/** game/<patch>/crafts.json — CubeMain.txt 중 결과가 크래프트(crf)인 레시피 */
export interface CraftRecipeRecord {
  /** c<행번호> */
  id: string;
  /** 원본 설명 (영문 참고용) */
  description: string;
  /** 첫 재료 = 크래프트할 아이템 */
  inputs: CubeInputRecord[];
  /** 결과 ilvl 고정값 (lvl). 있으면 levelRatio 무시 */
  level?: number;
  /** 결과 ilvl = 캐릭터 레벨 × character% + 재료 ilvl × item% (plvl / ilvl) */
  levelRatio: { character: number; item: number };
  /** 고정 옵션 */
  mods: CraftModRecord[];
  firstLadderSeason?: number;
  lastLadderSeason?: number;
}

/** game/<patch>/sunder-charms.json — CubeMain.txt 중 파괴참 조합법 (잠복하는 … → 새로워진 …) */
export interface SunderCharmRecord {
  /** c<행번호> */
  id: string;
  /** 첫 재료 = 잠복하는 파괴참 (UniqueItemRecord.key) */
  input: string;
  /** 결과 = 새로워진 파괴참 (UniqueItemRecord.key) */
  output: string;
  /** 나머지 재료의 베이스 코드 (룬, 보석, 세계석 조각) */
  materials: string[];
}

/** DifficultyLevels.txt 의 Gamble* 열 (원본 값) */
export interface GambleOdds {
  difficulty: string;
  /** 10만분율 */
  rare: number;
  set: number;
  unique: number;
  /** 익셉셔널/엘리트 승급: (ilvl − qlvl) × 값 + 1, 1만분율 */
  uber: number;
  ultra: number;
}

/** game/<patch>/gamble.json — Gamble.txt + DifficultyLevels.txt */
export interface GambleRecord {
  baseCodes: string[];
  odds: GambleOdds[];
}

/**
 * game/<patch>/item-images.json — hd/items/*.json (아이템 → 그림). 그림 파일은 packages/data/images/<id>.png.
 * 카드에 쓰는 것만: 무기·방어구·목걸이·반지·부적·주얼과 세트·유니크. 파일이 없어도 앱은 글자만으로 동작해야 한다
 */
export interface ItemImagesRecord {
  /** 그림 id → 인벤토리 칸 수 */
  images: Record<string, { w: number; h: number }>;
  /**
   * 주울 때마다 모습이 무작위인 것(반지·목걸이·부적·주얼): 대표 id → 실제 모습들의 그림 id.
   * 대표 id 는 bases·uniques 에만 나오고 그림 파일은 없다
   */
  variants: Record<string, string[]>;
  /** 베이스 코드 → 그림 id */
  bases: Record<string, string>;
  /** UniqueItemRecord.id → 그림 id (전용 그림이 없으면 베이스 그림) */
  uniques: Record<string, string>;
  /** 색 입히기 값. 색을 입힌 그림은 저장하지 않고 앱이 보여 줄 때 입힌다 (core catalog/image-tint.ts) */
  coloring: ItemColoringRecord;
}

/** [가운데, 폭] 씩: 이 안의 색만 바꾼다 */
export interface ColorRangeRecord {
  hue: [number, number];
  saturation: [number, number];
  value: [number, number];
}

export interface ColorTransformRecord {
  /** 색상은 더하고, 채도·명도는 (1 + 값) 배 */
  hsv: [number, number, number];
  /** 곱할 색 r·g·b 와 섞는 정도 */
  tint: [number, number, number, number];
}

/** data/global/ui/layouts/globaldatahd.json 의 SpriteColoringHelper (카드에 쓰는 그림의 것만) */
export interface ItemColoringRecord {
  /** InvTrans → 범위. 없는 분류는 게임이 색을 입히지 않는다 */
  ranges: Record<string, ColorRangeRecord>;
  /** 색 코드(colors.txt) → 변환 */
  colors: Record<string, ColorTransformRecord>;
  /** 그림 id → 그 그림만의 범위 */
  rangeOverrides: Record<string, ColorRangeRecord>;
  /** 그림 id → 색 코드 → 그 그림만의 변환 */
  colorOverrides: Record<string, Record<string, ColorTransformRecord>>;
}

/** 노멀·나이트메어·헬 */
export type PerDifficulty<T> = [T, T, T];

export interface DropMonsterRecord {
  /** MonStats Id (보스) 또는 SuperUniques 의 Superunique (영문 내부명, 화면에 쓰지 않는다) */
  id: string;
  kind: 'actBoss' | 'boss' | 'superUnique';
  name: LocalizedString;
  /** 1~5 */
  act: number;
  area: LocalizedString;
  /** 몬스터 레벨 = 떨어지는 아이템의 ilvl */
  levels: PerDifficulty<number>;
  /** 처음 뽑는 드롭 표 (몬스터 레벨에 따라 올라간 결과) */
  treasureClasses: PerDifficulty<string>;
  /** 첫 처치(퀘스트) 때의 표. 평소와 같거나 없으면 생략 */
  questTreasureClasses?: PerDifficulty<string>;
}

/** TreasureClassEx.txt 의 한 행 */
export interface TreasureClassRecord {
  /** 양수 = 이만큼 무작위로 뽑음, 음수 = 앞 칸부터 비중만큼 차례로 (합계 |picks| 개까지) */
  picks: number;
  noDrop: number;
  /** 등급 보정 (1024 = 항상). 하위 표에는 큰 값이 이어진다. 모두 0 이면 생략 */
  quality?: { unique: number; set: number; rare: number; magic: number };
  /** [다른 드롭 표 이름 | 베이스 코드 | 자동 드롭 표(armo60), 비중] */
  items: [code: string, weight: number][];
}

/** ItemRatio.txt 의 확장판 행. 등급 확률의 기준값 */
export interface ItemRatioRecord {
  /** 익셉셔널·엘리트 베이스용 */
  exceptional: boolean;
  /** 직업 전용 아이템용 */
  classSpecific: boolean;
  unique: RatioRecord;
  set: RatioRecord;
  rare: RatioRecord;
  magic: RatioRecord;
}
export interface RatioRecord {
  base: number;
  divisor: number;
  min: number;
}

/** game/<patch>/drops.json — 보스·슈퍼유니크의 드롭 표 (공포의 영역·전령 제외) */
export interface DropsRecord {
  monsters: DropMonsterRecord[];
  /** 위 몬스터에서 닿는 표만 */
  treasureClasses: Record<string, TreasureClassRecord>;
  itemRatio: ItemRatioRecord[];
}

export interface Dataset {
  meta: DatasetMeta;
  itemTypes: ItemTypeRecord[];
  bases: ItemBaseRecord[];
  affixes: AffixRecord[];
  properties: PropertyRecord[];
  propertyGroups: PropertyGroupRecord[];
  stats: StatRecord[];
  skills: SkillRecord[];
  itemSkills: ItemSkillRecord[];
  skillTabs: SkillTabRecord[];
  uniques: UniqueItemRecord[];
  sets: SetRecord[];
  runewords: RunewordRecord[];
  runes: RuneRecord[];
  crafts: CraftRecipeRecord[];
  sunderCharms: SunderCharmRecord[];
  gamble: GambleRecord;
  itemImages: ItemImagesRecord;
  drops: DropsRecord;
  strings: StringsRecord;
}

/** Dataset 필드 → game 파일 이름 */
export const DATASET_FILES = {
  meta: 'meta.json',
  itemTypes: 'item-types.json',
  bases: 'bases.json',
  affixes: 'affixes.json',
  properties: 'properties.json',
  propertyGroups: 'property-groups.json',
  stats: 'stats.json',
  skills: 'skills.json',
  itemSkills: 'item-skills.json',
  skillTabs: 'skill-tabs.json',
  uniques: 'uniques.json',
  sets: 'sets.json',
  runewords: 'runewords.json',
  runes: 'runes.json',
  crafts: 'crafts.json',
  sunderCharms: 'sunder-charms.json',
  gamble: 'gamble.json',
  itemImages: 'item-images.json',
  drops: 'drops.json',
  strings: 'strings.json',
} as const satisfies Record<keyof Dataset, string>;
