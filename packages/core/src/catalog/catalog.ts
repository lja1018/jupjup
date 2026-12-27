import type {
  AffixRecord,
  Dataset,
  ItemBaseRecord,
  ItemSkillRecord,
  ItemTypeRecord,
  PropertyGroupRecord,
  PropertyRecord,
  SkillRecord,
  StatRecord,
} from '@jupjup/data';
import type { LocalizedText } from '../i18n/text';
import type { Slot } from '../model/item';

/** 카탈로그가 필요로 하는 게임 데이터 (packages/data/game) (meta 는 선택) */
export type CatalogData = Omit<Dataset, 'meta' | 'skills' | 'itemSkills' | 'skillTabs' | 'uniques' | 'sets' | 'runewords' | 'runes' | 'crafts' | 'sunderCharms' | 'gamble' | 'itemImages' | 'drops'> & {
  uniques?: Dataset['uniques'];
  sets?: Dataset['sets'];
  runewords?: Dataset['runewords'];
  runes?: Dataset['runes'];
  meta?: Dataset['meta'];
  skills?: SkillRecord[];
  itemSkills?: ItemSkillRecord[];
  skillTabs?: Dataset['skillTabs'];
  crafts?: Dataset['crafts'];
  sunderCharms?: Dataset['sunderCharms'];
  gamble?: Dataset['gamble'];
  itemImages?: Dataset['itemImages'];
  drops?: Dataset['drops'];
};

/** 클래스 트리 스킬은 classCode 가 있고, 아이템 옵션 전용 스킬은 없다 */
export type SkillInfo = ItemSkillRecord & Partial<Pick<SkillRecord, 'classCode'>>;

/**
 * 게임 데이터 조회용 색인. 순수 TS — 데이터는 호출자가 게임 데이터 JSON 을 읽어서 넘긴다.
 */
export interface Catalog {
  readonly data: CatalogData;
  readonly patch: string | undefined;
  itemType(code: string): ItemTypeRecord | undefined;
  base(code: string): ItemBaseRecord | undefined;
  affix(id: string): AffixRecord | undefined;
  stat(name: string): StatRecord | undefined;
  property(code: string): PropertyRecord | undefined;
  propertyGroup(code: string): PropertyGroupRecord | undefined;
  /** 클래스 스킬 + 아이템 옵션 전용 스킬 */
  skill(id: number): SkillInfo | undefined;
  /** 내부 이름으로 찾기 (세트·유니크·룬워드 옵션의 param, 대소문자 무시) */
  skillByName(name: string): SkillInfo | undefined;
  /** 클래스의 트리 스킬 전체 (ID 순) */
  classSkills(classCode: string): SkillRecord[];
  /** 문자열 키 → {ko, en} */
  text(key: string): LocalizedText | undefined;
  /** 자기 자신 + 모든 상위 타입 (없는 코드면 빈 배열) */
  typeChain(code: string): string[];
  /** 베이스의 type/type2 와 그 상위 타입 전체 */
  baseTypes(base: ItemBaseRecord): Set<string>;
  /** 타입 집합이 가리키는 장착 부위 */
  slotOf(types: Iterable<string>): Slot | undefined;
}

/** 상위 타입 코드 → 부위. 위에서부터 먼저 맞는 것 (주얼/참이 misc 보다 먼저) */
const SLOT_BY_TYPE: [string, Slot][] = [
  ['jewl', 'jewel'],
  ['char', 'charm'],
  ['ring', 'ring'],
  ['amul', 'amulet'],
  ['helm', 'head'],
  ['tors', 'torso'],
  ['shld', 'shield'],
  ['glov', 'gloves'],
  ['belt', 'belt'],
  ['boot', 'feet'],
  ['weap', 'weapon'],
];

function indexBy<T, K extends keyof T>(items: T[], key: K): Map<T[K], T> {
  const m = new Map<T[K], T>();
  for (const it of items) m.set(it[key], it);
  return m;
}

export function createCatalog(data: CatalogData): Catalog {
  const types = indexBy(data.itemTypes, 'code');
  const bases = indexBy(data.bases, 'code');
  const affixes = indexBy(data.affixes, 'id');
  const stats = indexBy(data.stats, 'stat');
  const properties = indexBy(data.properties, 'code');
  const groups = indexBy(data.propertyGroups ?? [], 'code');
  const allSkills: SkillInfo[] = [...(data.itemSkills ?? []), ...(data.skills ?? [])];
  const skills = indexBy(allSkills, 'id');
  const skillNames = new Map(allSkills.map((s) => [s.skill.toLowerCase(), s]));

  const typeChain = (code: string): string[] => {
    const t = types.get(code);
    return t ? [code, ...t.ancestors] : [];
  };

  return {
    data,
    patch: data.meta?.patch,
    itemType: (c) => types.get(c),
    base: (c) => bases.get(c),
    affix: (id) => affixes.get(id),
    stat: (s) => stats.get(s),
    property: (c) => properties.get(c),
    propertyGroup: (c) => groups.get(c),
    skill: (id) => skills.get(id),
    skillByName: (name) => skillNames.get(name.toLowerCase()),
    classSkills: (cls) => (data.skills ?? []).filter((s) => s.classCode === cls).sort((a, b) => a.id - b.id),
    text: (k) => data.strings[k],
    typeChain,
    baseTypes(base) {
      const out = new Set<string>();
      for (const c of [base.type, base.type2]) {
        if (c) for (const t of typeChain(c)) out.add(t);
      }
      return out;
    },
    slotOf(input) {
      const set = new Set(input);
      return SLOT_BY_TYPE.find(([code]) => set.has(code))?.[1];
    },
  };
}
