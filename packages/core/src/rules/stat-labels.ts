import type { SkillTabRecord } from '@jupjup/data';
import type { Catalog } from '../catalog/catalog';
import { flattenStats, resolveMod } from '../catalog/properties';
import type { LocalizedText } from '../i18n/text';
import { matchesQuery } from '../i18n/search';
import { glossaryMatches } from './glossary';

/**
 * 스탯 이름(한/영)과 검색용 별칭.
 * - 기본 이름은 게임의 옵션 문구 템플릿(item-modifiers)에서 값 자리(%d 등)를 빼서 만든다
 * - 자주 쓰는 스탯은 아래 STAT_ALIASES 로 짧은 한글 이름/약어를 덧붙인다 (사용자가 늘려 갈 수 있음)
 */

export interface StatAlias {
  /** 표시용 짧은 한글 이름 (없으면 템플릿에서 만든 이름). en 은 검색용 — 영어 표시는 공식 문구(officialStatName)만 쓴다 */
  label?: LocalizedText;
  /** 검색어 (약어, 커뮤니티 은어) */
  aliases: string[];
}

export const STAT_ALIASES: Record<string, StatAlias> = {
  item_fasterattackrate: { label: { ko: '공격 속도', en: 'Increased Attack Speed' }, aliases: ['공속', 'ias'] },
  item_fastercastrate: { label: { ko: '시전 속도', en: 'Faster Cast Rate' }, aliases: ['패캐', '캐속', 'fcr'] },
  item_fastergethitrate: { label: { ko: '타격 회복 속도', en: 'Faster Hit Recovery' }, aliases: ['패힛', 'fhr'] },
  item_fasterblockrate: { label: { ko: '막기 속도', en: 'Faster Block Rate' }, aliases: ['fbr'] },
  item_fastermovevelocity: { label: { ko: '달리기/걷기 속도', en: 'Faster Run/Walk' }, aliases: ['이속', 'frw'] },
  maxhp: { label: { ko: '생명력', en: 'Life' }, aliases: ['라이프', '피', 'life', 'hp'] },
  maxmana: { label: { ko: '마나', en: 'Mana' }, aliases: ['mana', 'mp'] },
  strength: { label: { ko: '힘', en: 'Strength' }, aliases: ['str'] },
  dexterity: { label: { ko: '민첩', en: 'Dexterity' }, aliases: ['덱스', 'dex'] },
  vitality: { label: { ko: '활력', en: 'Vitality' }, aliases: ['바이탈', 'vit'] },
  energy: { label: { ko: '에너지', en: 'Energy' }, aliases: ['ene'] },
  fireresist: { label: { ko: '화염 저항', en: 'Fire Resist' }, aliases: ['화저', 'fr'] },
  coldresist: { label: { ko: '냉기 저항', en: 'Cold Resist' }, aliases: ['냉저', 'cr'] },
  lightresist: { label: { ko: '번개 저항', en: 'Lightning Resist' }, aliases: ['번저', '라저', 'lr'] },
  poisonresist: { label: { ko: '독 저항', en: 'Poison Resist' }, aliases: ['독저', 'pr'] },
  item_maxdamage_percent: { label: { ko: '피해 증가 %', en: 'Enhanced Damage' }, aliases: ['ed', '증뎀', '공증'] },
  item_armor_percent: { label: { ko: '방어력 증가 %', en: 'Enhanced Defense' }, aliases: ['ed', '방증'] },
  maxdamage: { label: { ko: '최대 피해', en: 'Maximum Damage' }, aliases: ['맥뎀', '최대뎀', 'max dmg'] },
  mindamage: { label: { ko: '최소 피해', en: 'Minimum Damage' }, aliases: ['민뎀', 'min dmg'] },
  tohit: { label: { ko: '명중률', en: 'Attack Rating' }, aliases: ['ar', '어레', '명중'] },
  item_magicbonus: { label: { ko: '매직 아이템 발견 확률', en: 'Magic Find' }, aliases: ['mf', '매찬'] },
  item_goldbonus: { label: { ko: '추가 골드', en: 'Gold Find' }, aliases: ['gf', '골찬'] },
  item_allskills: { label: { ko: '모든 기술', en: 'All Skills' }, aliases: ['올스킬', '올스', 'skills'] },
  item_addclassskills: { label: { ko: '클래스 기술', en: 'Class Skills' }, aliases: ['클스', '직업 스킬'] },
  item_addskill_tab: { label: { ko: '기술 트리', en: 'Skill Tree' }, aliases: ['스킬탭', '트리', '스킬 트리'] },
  item_singleskill: { label: { ko: '개별 기술', en: 'Single Skill' }, aliases: ['스킬', '스태프 모드', 'staffmod'] },
  item_lightradius: { label: { ko: '빛 반경', en: 'Light Radius' }, aliases: ['라이트'] },
  item_crushingblow: { label: { ko: '강타', en: 'Crushing Blow' }, aliases: ['cb'] },
  item_deadlystrike: { label: { ko: '치명타', en: 'Deadly Strike' }, aliases: ['ds'] },
  item_openwounds: { label: { ko: '깊은 상처', en: 'Open Wounds' }, aliases: ['ow'] },
  lifedrainmindam: { label: { ko: '생명력 흡수', en: 'Life Leech' }, aliases: ['라흡', '피흡', 'll'] },
  manadrainmindam: { label: { ko: '마나 흡수', en: 'Mana Leech' }, aliases: ['마흡', 'ml'] },
};

/** "%+d%% Increased Attack Speed" → "Increased Attack Speed" */
export function stripTemplate(s: string): string {
  return s
    .replace(/%[+-]?\d*[ds]/g, ' ')
    .replace(/%%/g, ' ')
    .replace(/[+%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function templateLabel(catalog: Catalog, stat: string): LocalizedText | undefined {
  const s = catalog.stat(stat);
  const t = s?.desc?.pos ?? s?.desc?.neg;
  if (!t) return undefined;
  const ko = stripTemplate(t.ko);
  const en = stripTemplate(t.en);
  return ko || en ? { ko, en } : undefined;
}

/** 공식 문구가 ItemStatCost 에 다르게 적힌 스탯: 피해 % 는 최소·최대가 함께 붙어 게임이 이 한 줄로 보여 준다 */
export const STAT_TEXT_KEYS: Record<string, string> = { item_maxdamage_percent: 'strModEnhancedDamage' };

/** 클래스 기술 레벨 문구 (item_addclassskills param = 클래스 순번) */
export const CLASS_SKILL_KEYS = ['ModStr3a', 'ModStr3d', 'ModStr3c', 'ModStr3b', 'ModStr3e', 'ModStre8a', 'ModStre8b', 'ModStrge9'];

/** param(기술·트리·클래스)이 있어야 뜻이 정해지는 스탯 — param 없이는 공식 영어 이름이 없다 */
const NEEDS_PARAM = new Set(['item_addskill_tab', 'item_singleskill', 'item_nonclassskill', 'item_addclassskills']);

/**
 * 공식 영어 문구에서 값 자리를 뺀 이름: "%+d to Strength" → "Strength", "Poison Length Reduced by %d%%" → "Poison Length Reduced".
 * 낱말은 바꾸지 않고, 값이 빠져서 남는 앞뒤의 부호·to·by 만 뗀다
 */
export function officialName(template: string): string {
  return stripTemplate(template).replace(/^-\s*/, '').replace(/^to\s+/, '').replace(/\s+by$/, '');
}

/** 발동·충전 문구에서 비어 있는 자리 빼기: "%d%% Chance to cast level %d %s on attack" → "Chance to cast %s on attack". 충전 수는 규칙이 정하지 않아 늘 뺀다 */
export function trimProcTemplate(template: string, omit: { chance?: boolean; level?: boolean }): string {
  let out = template.replace('%d/%d ', '');
  if (omit.chance) out = out.replace(/^%d%% /, '').replace('%d%% 확률로 ', '');
  if (omit.level) out = out.replace(/level %d /i, '').replace('%d 레벨 ', '');
  return out;
}

/**
 * 공식 문구 → 정식 옵션명: 값 자리와 값에 딸린 말(확률·레벨·지속시간·충전 수)만 빼고 낱말은 그대로.
 * "괴물에게서 얻는 금화 %d%% 증가" → "괴물에게서 얻는 금화 증가", "Adds %d-%d fire damage" → "Adds fire damage"
 */
export function optionName(template: LocalizedText, skill?: LocalizedText): LocalizedText {
  const clean = (s: string) =>
    officialName(
      s
        .replace(/%d\s*-\s*%d/g, ' ')
        .replace(/\s*\(%d초(에 걸쳐|마다)\)|\s+(over|in) %d seconds/g, '')
        .replace(/%d\/%d회?/g, '')
        .replace(/%d 레벨 |level %d /gi, '')
        .replace('의 %+d%%만큼', '만큼')
        .replace(/%\d(%%)?/g, ' '),
    )
      .replace(/\s+of$/, '')
      .replace(/\s*-$/, '')
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')');
  // %s 는 stripTemplate 이 지우므로 스킬 이름 자리를 먼저 표시해 둔다
  const fill = (s: string, name = '') => clean(s.replace('%s', '\u0001')).replace('\u0001', name).replace(/\s+/g, ' ').trim();
  return { ko: fill(template.ko, skill?.ko), en: fill(template.en, skill?.en) };
}

/**
 * 옵션의 정식 이름 (한글·영어 모두 게임 문구에서). statLabel 의 한글은 줍줍이 붙인 이름도 있어서("추가 골드") 복사에는 이것을 쓴다.
 * 게임 문구가 없으면 (스킬을 정하지 않은 기술 조건 등) undefined
 */
export function officialStatLabel(catalog: Catalog, stat: string, param?: string | number): LocalizedText | undefined {
  const p = typeof param === 'string' && /^\d+$/.test(param) ? Number(param) : param;
  const skill = p === undefined ? undefined : typeof p === 'number' ? catalog.skill(p) : catalog.skillByName(p);
  if (stat === 'item_addskill_tab') return typeof p === 'number' ? skillTab(catalog, p)?.name : undefined;
  if (stat === 'item_singleskill' || stat === 'item_nonclassskill') return skill?.name;
  const desc = catalog.stat(stat)?.desc;
  const key = stat === 'item_addclassskills' ? CLASS_SKILL_KEYS[Number(p ?? -1)] : STAT_TEXT_KEYS[stat];
  if (stat === 'item_addclassskills' && !key) return undefined;
  const template = catalog.text(key ?? '') ?? desc?.pos ?? desc?.neg;
  if (!template) return undefined;
  const name = optionName(template, skill?.name);
  return desc?.str2 ? { ko: `${name.ko} ${desc.str2.ko}`, en: `${name.en} ${desc.str2.en}` } : name;
}

/** 스탯의 공식 영어 이름 (없으면 '') */
function officialStatName(catalog: Catalog, stat: string): string {
  return NEEDS_PARAM.has(stat) ? '' : (officialStatLabel(catalog, stat)?.en ?? '');
}

function skillTab(catalog: Catalog, param: number): SkillTabRecord | undefined {
  return (catalog.data.skillTabs ?? []).find((t) => t.param === param);
}

/**
 * 조건 하나의 표시 이름. param 이 뜻을 가진 스탯은 param 까지 풀어서 보여 준다.
 * 예: item_addskill_tab/21 → "악마 기술", item_singleskill/376 → "오염된 자 소환"
 */
export function statLabel(catalog: Catalog, stat: string, param?: string | number): LocalizedText {
  const p = typeof param === 'string' && /^\d+$/.test(param) ? Number(param) : param;
  if (stat === 'item_addskill_tab' && typeof p === 'number') {
    const tab = skillTab(catalog, p);
    if (tab) return tab.name;
  }
  if ((stat === 'item_singleskill' || stat === 'item_nonclassskill') && typeof p === 'number') {
    const sk = catalog.skill(p);
    if (sk) return sk.name;
  }
  const proc = SKILL_PROC_LABELS[stat];
  if (proc && typeof p === 'number') {
    const sk = catalog.skill(p);
    if (sk) {
      const en = catalog.stat(stat)?.desc?.pos?.en;
      return {
        ko: `${proc.ko} ${sk.name.ko}`,
        en: en ? officialName(trimProcTemplate(en, { chance: true, level: true }).replace('%s', sk.name.en)) : sk.name.en,
      };
    }
  }
  if (stat === 'item_addclassskills' && typeof p === 'number') {
    const cls = CLASS_NAMES[p];
    if (cls) return { ko: `${cls.ko} 기술`, en: officialName(catalog.text(CLASS_SKILL_KEYS[p] ?? '')?.en ?? `${cls.en} Skills`) };
  }
  const alias = STAT_ALIASES[stat]?.label;
  const en = officialStatName(catalog, stat);
  if (alias) return { ko: alias.ko, en };
  const label = templateLabel(catalog, stat);
  return label ? { ko: label.ko, en } : { ko: stat, en: stat };
}

/** 스킬 발동·충전 스탯 (param = 스킬 id) → "피격 시 번개 파장" */
export const SKILL_PROC_LABELS: Record<string, LocalizedText> = {
  item_skillongethit: { ko: '피격 시', en: 'when struck' },
  item_skillonattack: { ko: '공격 시', en: 'on attack' },
  item_skillonhit: { ko: '적중 시', en: 'on striking' },
  item_skillonkill: { ko: '처치 시', en: 'on kill' },
  item_skillondeath: { ko: '사망 시', en: 'on death' },
  item_skillonlevelup: { ko: '레벨업 시', en: 'on level-up' },
  item_charged_skill: { ko: '충전', en: 'charges' },
};

/** 접사에 실제로 나오는 (발동 스탯, 스킬) 쌍 — 검색용 */
const procPairsCache = new WeakMap<Catalog, { stat: string; param: number }[]>();
function procPairs(catalog: Catalog): { stat: string; param: number }[] {
  let pairs = procPairsCache.get(catalog);
  if (pairs) return pairs;
  const seen = new Set<string>();
  pairs = [];
  for (const a of catalog.data.affixes) {
    for (const s of flattenStats(a.mods.map((m) => resolveMod(catalog, m)))) {
      if (!SKILL_PROC_LABELS[s.stat]) continue;
      const param = Number(s.param);
      const key = `${s.stat}/${param}`;
      if (!Number.isInteger(param) || seen.has(key)) continue;
      seen.add(key);
      pairs.push({ stat: s.stat, param });
    }
  }
  procPairsCache.set(catalog, pairs);
  return pairs;
}

/** item_addclassskills 의 param = 클래스 순번 */
export const CLASS_NAMES: Record<number, LocalizedText> = {
  0: { ko: '아마존', en: 'Amazon' },
  1: { ko: '소서리스', en: 'Sorceress' },
  2: { ko: '네크로맨서', en: 'Necromancer' },
  3: { ko: '팔라딘', en: 'Paladin' },
  4: { ko: '바바리안', en: 'Barbarian' },
  5: { ko: '드루이드', en: 'Druid' },
  6: { ko: '어쌔신', en: 'Assassin' },
  7: { ko: '악마술사', en: 'Warlock' },
};

export interface StatSearchResult {
  stat: string;
  param?: number;
  label: LocalizedText;
}

/**
 * 규칙 편집기용 옵션 검색. 한글/영문/초성/별칭 매칭.
 * 스킬 트리·개별 스킬은 param 까지 포함한 항목으로 펼쳐서 돌려준다 (예: "악마" → 악마 기술, 악마 속박 …).
 */
export function searchStats(catalog: Catalog, query: string, limit = 50): StatSearchResult[] {
  const out: StatSearchResult[] = [];
  // 은어(용어집) 먼저: "쌍패" → 막기 + 막기 속도
  for (const g of glossaryMatches(query)) {
    for (const s of g.stats) {
      if (s.stat === 'item_numsockets') continue; // 소켓은 규칙의 소켓 칸으로
      out.push({ stat: s.stat, ...(s.param !== undefined ? { param: s.param } : {}), label: statLabel(catalog, s.stat, s.param) });
    }
  }
  for (const s of catalog.data.stats) {
    if (s.stat === 'item_addskill_tab' || s.stat === 'item_singleskill') continue;
    const label = statLabel(catalog, s.stat);
    const alias = STAT_ALIASES[s.stat];
    if (!alias && !s.desc) continue; // 표시 문구 없는 내부 스탯은 제외
    if (matchesQuery(label, query, [s.stat, ...(alias?.label ? [alias.label.en] : []), ...(alias?.aliases ?? [])])) out.push({ stat: s.stat, label });
  }
  const tabAliases = STAT_ALIASES.item_addskill_tab!.aliases;
  for (const t of catalog.data.skillTabs ?? []) {
    if (matchesQuery(t.name, query, tabAliases)) out.push({ stat: 'item_addskill_tab', param: t.param, label: t.name });
  }
  for (const { stat, param } of procPairs(catalog)) {
    const label = statLabel(catalog, stat, param);
    if (matchesQuery(label, query, [stat])) out.push({ stat, param, label });
  }
  const skillAliases = STAT_ALIASES.item_singleskill!.aliases;
  for (const sk of catalog.data.skills ?? []) {
    if (matchesQuery(sk.name, query, skillAliases)) out.push({ stat: 'item_singleskill', param: sk.id, label: sk.name });
  }
  return out.slice(0, limit);
}
