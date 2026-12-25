import type { RunewordRecord, UniqueItemRecord } from '@jupjup/data';
import {
  conditionKey,
  CRAFT_FAMILY_NAMES,
  displayText,
  officialStatLabel,
  resolveMod,
  runeName,
  runewordBaseRules,
  originId,
  runewordPatch,
  runewordTypes,
  SHORT_COMBOS,
  SHORT_LABELS,
  SKILL_PROC_LABELS,
  statElement,
  statLabel,
  typeLabel,
  splitPicks,
  statMatches,
  uniqueSetBonuses,
  uniqueSplitStats,
  type SetBonusStats,
  type Catalog,
  type CraftFamily,
  type DisplayMode,
  type Element,
  type HitFamily,
  type LocalizedText,
  type ModCondition,
  type ResolvedMod,
  type Rule,
  type RuleCheck,
  type StatRange,
  perLevelValue,
  ruleConditionColors,
} from '@jupjup/core';
import type { Row } from './layout';
import { AT_LEAST, createTooltip, perLevelText, PICK_ONE, tooltipRow, type ConditionValue, type TooltipLine } from './tooltip';

/**
 * 화면 표시용 문구 (데스크톱·Raycast 공용). 카탈로그가 필요한 함수는 createFormatter 로 묶는다.
 */

export const t = (text: LocalizedText, mode: DisplayMode): string => displayText(text, mode);

export function range(min: number, max: number): string {
  return min === max ? `${min}` : `${min}~${max}`;
}

export const QUALITY_LABEL: Record<string, LocalizedText> = {
  magic: { ko: '매직', en: 'Magic' },
  rare: { ko: '레어', en: 'Rare' },
  crafted: { ko: '크래프트', en: 'Crafted' },
  normal: { ko: '노멀', en: 'Normal' },
  superior: { ko: '상급', en: 'Superior' },
  set: { ko: '세트', en: 'Set' },
  unique: { ko: '유니크', en: 'Unique' },
  runeword: { ko: '룬워드', en: 'Runeword' },
};

/** 복사할 이름: 병기 없이 한 언어만 (영어 표시면 영어, 아니면 한글) */
export const copyName = (x: LocalizedText, mode: DisplayMode) => (mode === 'en' ? x.en || x.ko : x.ko || x.en);

/** 크래프트 종류 */
export const CRAFT_LABEL: Record<CraftFamily, LocalizedText> = CRAFT_FAMILY_NAMES;

/** 접사 transformcolor 코드 → 색 이름. 게임 데이터 colors.txt 의 영문 이름 그대로 (화면 언어와 무관, 번역하지 않음) */
export const COLOR_LABEL: Record<string, string> = {
  whit: 'White', lgry: 'Light Grey', dgry: 'Dark Grey', blac: 'Black',
  lblu: 'Light Blue', dblu: 'Dark Blue', cblu: 'Crystal Blue',
  lred: 'Light Red', dred: 'Dark Red', cred: 'Crystal Red',
  lgrn: 'Light Green', dgrn: 'Dark Green', cgrn: 'Crystal Green',
  lyel: 'Light Yellow', dyel: 'Dark Yellow', lgld: 'Light Gold', dgld: 'Dark Gold',
  lpur: 'Light Purple', dpur: 'Dark Purple', oran: 'Orange', bwht: 'Bright White',
};

/** 문구에서 색 이름 덧붙임을 뺀 것: "라흡 (Crystal Red)" → "라흡" (색 이름을 묶음 앞에 한 번만 쓸 때) */
export const withoutColorNote = (text: string) => Object.values(COLOR_LABEL).reduce((s, x) => s.replaceAll(` (${x})`, ''), text);

/** transformcolor 코드 → 태그 색. 이름과 비슷한 색으로, 배경에서 읽히게 밝기를 맞춘 것 (검정은 어두운 화면에서 회색) */
export const ITEM_COLOR: Record<string, { light: string; dark: string }> = {
  whit: { light: '#767676', dark: '#F2F2F2' },
  lgry: { light: '#7A7A7A', dark: '#C8C8C8' },
  dgry: { light: '#505050', dark: '#9A9A9A' },
  blac: { light: '#111111', dark: '#8C8C8C' },
  lblu: { light: '#3A7FC4', dark: '#9CCBFF' },
  dblu: { light: '#1C2FA0', dark: '#6F86FF' },
  cblu: { light: '#00869C', dark: '#45E0F5' },
  lred: { light: '#D0504A', dark: '#FF9C94' },
  dred: { light: '#8B1010', dark: '#E25048' },
  cred: { light: '#D6103F', dark: '#FF5C85' },
  lgrn: { light: '#3C8F3C', dark: '#9BE89B' },
  dgrn: { light: '#14601F', dark: '#4DAF57' },
  cgrn: { light: '#008A68', dark: '#45EDBB' },
  lyel: { light: '#8F7F00', dark: '#FFF48A' },
  dyel: { light: '#7D6B00', dark: '#E3C800' },
  lgld: { light: '#97732A', dark: '#F2D795' },
  dgld: { light: '#80550A', dark: '#CC9630' },
  lpur: { light: '#8E5BC4', dark: '#D3AEFF' },
  dpur: { light: '#5A1E96', dark: '#A66BEB' },
  oran: { light: '#B85400', dark: '#FF9A4D' },
  bwht: { light: '#6B6B6B', dark: '#FFFFFF' },
};

/** 옵션 출처 종류: 크래프트 고정 옵션·접두사·접미사·오토 모드·상급 모드·스태프 모드·라르주크 소켓 */
export type ConditionSlot = 'craft' | 'prefix' | 'suffix' | 'auto' | 'superior' | 'staff' | 'larzuk';
export const SLOT_ORDER: ConditionSlot[] = ['craft', 'prefix', 'suffix', 'auto', 'superior', 'staff', 'larzuk'];
export const SLOT_LABEL: Record<ConditionSlot, string> = {
  craft: '고정',
  prefix: '접두',
  suffix: '접미',
  auto: '오토',
  superior: '상급',
  staff: '스태프',
  larzuk: '라르주크',
};

/** 화면에 보이는 조건 한 줄 */
export interface ConditionLine {
  /** 표시 문구 — 은어가 있으면 은어, 으뜸 표시 생략 ("파레 30") */
  text: string;
  /** 정확한 명칭 ("화염 저항 30 (으뜸)") — 툴팁용 */
  full: string;
  /** 값을 뺀 정식 옵션명 (복사용) */
  name: string;
  /** 속성 옵션이면 속성 (뱃지 색) */
  element?: Element;
  /** 색 조건이면 아이템이 바뀌는 색 코드 (뱃지 색 — 속성보다 우선). 여러 색일 수 있으면 없음 */
  itemColor?: string;
  /** 인기 조합(rule.popular)의 옵션 — ★ */
  popular?: true;
  /** 게임 문구, 옵션 하나에 한 줄 ("시전 속도 +10%", "적중당 마나 4%↑ 훔침") — 아이템 카드용 */
  game: string[];
  /** 세트·유니크를 가리키는 조건 (옵션이 아니라 아이템 이름) */
  item?: true;
  /** 소켓 조건이면 개수 ("2", "0/4~5") — 비교표의 소켓 칸 */
  sockets?: string;
  /** 가중 합계(전투링)면 짧은 기준과 점수 풀이 (["힘·민 1 = 1점", "피 3 = 1점"]) */
  score?: { brief: string; parts: string[] };
  unmet: boolean;
  /** 채우는 접사 이름 ("차폐의", "잔인한 + 기사의") */
  via?: string;
  /** 출처 종류 (정렬·뱃지용) */
  slots?: ConditionSlot[];
  /** 이 줄이 나타내는 조건 (세트·유니크 카드에서 같은 옵션 줄에 합칠 때) */
  conditions?: ModCondition[];
  /** 옵션이 아닌 조건 */
  kind?: 'ethereal' | 'defense';
}

/**
 * a 가 b 와 같은 옵션인데 수치만 더 높은지 — b 의 '이상' 에 이미 들어 있는 조건이라 나란히 쓰면 중복이다 (사용자 2026-12-25: 흐리기 3↑ / 흐리기 2↑).
 * 최대치(best)가 다르면 다른 접사라 중복이 아니다
 */
export function isStricter(a: ConditionLine[], b: ConditionLine[]): boolean {
  const flat = (cs: ConditionLine[]) => cs.flatMap((c): { key: string; min: number }[] => (c.conditions?.length ? c.conditions.map(({ min, ...rest }) => ({ key: JSON.stringify(Object.entries(rest).sort(([x], [y]) => (x < y ? -1 : 1))), min: min ?? 0 })) : [{ key: c.text, min: 0 }]));
  const [x, y] = [flat(a), flat(b)].map((l) => l.sort((p, q) => (p.key < q.key ? -1 : 1))) as [ReturnType<typeof flat>, ReturnType<typeof flat>];
  return x.length === y.length && x.every((c, i) => c.key === y[i]!.key && c.min >= y[i]!.min) && x.some((c, i) => c.min > y[i]!.min);
}

/** 등급 색 (게임 아이템 이름 색 — 밝은 화면에선 읽히게 진하게) */
export const QUALITY_COLOR: Record<string, { light: string; dark: string }> = {
  normal: { light: '#6B6B6B', dark: '#FFFFFF' },
  superior: { light: '#6B6B6B', dark: '#FFFFFF' },
  magic: { light: '#3A3AD6', dark: '#6969FF' },
  rare: { light: '#A89200', dark: '#FFFF64' },
  crafted: { light: '#C26E00', dark: '#FFA800' },
  set: { light: '#159A15', dark: '#00FF00' },
  unique: { light: '#8C7440', dark: '#C7B377' },
};

export const BASE_TIER_LABEL: Record<'normal' | 'exceptional' | 'elite', string> = {
  normal: '일반',
  exceptional: '익셉셔널',
  elite: '엘리트',
};

/** 접사 종류별 한 줄: [접두] a · b · c — 접사 이름 없이 조건만 */
export interface SlotItem {
  /** 표시 (은어) */
  text: string;
  /** 정확한 명칭 (툴팁) */
  full: string;
  /** 값을 뺀 정식 옵션명 (복사용) */
  name: string;
  /** 속성 옵션 (뱃지 색) */
  element?: Element;
  /** 색 조건의 색 코드 (뱃지 색) */
  itemColor?: string;
  /** 인기 조합 — 표시 앞에 ★ */
  popular?: true;
}

export interface SlotRow {
  /** 종류 (없으면 기타: 에테·드랍 소켓·방어 등, 여러 종류에 걸친 조합은 'combo', 레어는 'all') */
  slot: ConditionSlot | 'other' | 'combo' | 'all';
  label: string;
  items: SlotItem[];
}

const SLOT_ROW_ORDER = ['craft', 'prefix', 'suffix', 'auto', 'superior', 'staff', 'larzuk', 'combo', 'other'] as const;

const joinItems = (g: ConditionLine[]): SlotItem => {
  const els = [...new Set(g.map((c) => c.element))];
  const colors = [...new Set(g.map((c) => c.itemColor))];
  const popular = g.some((c) => c.popular);
  return {
    text: `${popular ? '★ ' : ''}${g.map((c) => c.text).join(' + ')}`,
    full: g.map((c) => c.full).join(' + ') + (popular ? ' — 인기 조합' : ''),
    name: g.map((c) => c.name).join(' + '),
    ...(els.length === 1 && els[0] ? { element: els[0] } : {}),
    ...(colors.length === 1 && colors[0] ? { itemColor: colors[0] } : {}),
    ...(popular ? { popular: true as const } : {}),
  };
};

/** 옵션 묶음들을 종류별 줄로. 한 묶음 = 태그 하나, 여러 종류에 걸친 조합이면 '조합'에 */
export function slotRows(groups: ConditionLine[][], opts: { bySlot?: boolean } = {}): SlotRow[] {
  const rows = new Map<SlotRow['slot'], SlotItem[]>();
  const add = (k: SlotRow['slot'], item: SlotItem) => {
    const list = rows.get(k) ?? [];
    if (!list.some((x) => x.text === item.text)) list.push(item);
    rows.set(k, list);
  };
  for (const g of groups) {
    // 레어·크래프트는 접두·접미가 여러 개라 구분 없이 한 줄 (bySlot: false)
    if (opts.bySlot === false) {
      add('all', joinItems(g));
      continue;
    }
    const slots = [...new Set(g.flatMap((c) => c.slots ?? []))];
    // 함께 필요한 조합은 같은 종류끼리여도 태그 하나로 (나누면 하나만 있어도 되는 것처럼 보인다)
    add(slots.length > 1 ? 'combo' : (slots[0] ?? 'other'), joinItems(g));
  }
  const LABEL: Record<SlotRow['slot'], string> = { ...SLOT_LABEL, combo: '조합', other: '', all: '' };
  return [...SLOT_ROW_ORDER, 'all' as const].filter((k) => rows.has(k)).map((k) => ({ slot: k, label: LABEL[k], items: rows.get(k)! }));
}

/**
 * 묶음 상세의 줄 제목.
 * 필수 옵션: "필수 접미" / 선호 옵션(대표 규칙이 있을 때, 있으면 좋은 것): "선호 접두" / 하나는 있어야 할 때: "다음 접두 중 하나".
 * 종류 없는 줄(레어·기타)은 "필수" / "선호" / "다음 중 하나".
 */
export function slotRowTitle(r: SlotRow, part: 'core' | 'extra', rooted: boolean): string {
  const l = r.label;
  if (part === 'core') return l ? `필수 ${l}` : '필수';
  if (rooted) return l ? `선호 ${l}` : '선호';
  return l ? `다음 ${l} 중 하나` : '다음 중 하나';
}

export interface RunewordView {
  /** 문자열 키 (언어와 무관) */
  key: string;
  name: string;
  /** 정식 이름 (복사용, 병기 없음) */
  copyName: string;
  /** 룬 순서 */
  runes: string[];
  /** 룬의 정식 이름 (복사용): "베르 룬" */
  runeNames: string[];
  sockets: number;
  /** 들어갈 수 있는 종류 / 제외 */
  types: string[];
  excluded: string[];
  patch?: string;
  /** 옵션 (게임 툴팁 문구, 굴림 범위는 variable 조각) */
  options: TooltipLine[];
  /** 뼈대: 규칙에서 이 룬워드 용도로 적힌 베이스 (같은 베이스는 한 번만) */
  bases: RunewordBase[];
}

/** 뼈대 베이스 하나: 규칙마다 필수 한 줄 (선호·메모는 그 베이스를 찾았을 때의 아이템 카드에서) */
export interface RunewordBase {
  item: string;
  quality: string;
  /** 규칙(펼치기 전 규칙 하나)마다의 필수. picks = 이 중 하나는 있어야 하는 후보 (대표 조합이 이 룬워드 용도가 아닐 때) */
  rules: { core: ConditionLine[]; picks: ConditionLine[][]; use?: string }[];
}

export function createFormatter(catalog: Catalog) {
  const tooltip = createTooltip(catalog);
  /** 검색한 아이템의 베이스 등급. 종류면 속한 베이스가 모두 같은 등급일 때만 */
  function baseTier(item: { kind: 'base' | 'type'; code: string }): string | undefined {
    const tiers =
      item.kind === 'base'
        ? [catalog.base(item.code)?.tier]
        : catalog.data.bases.filter((b) => b.spawnable && catalog.typeChain(b.type).includes(item.code)).map((b) => b.tier);
    const set = new Set(tiers);
    const only = set.size === 1 ? [...set][0] : undefined;
    return only ? BASE_TIER_LABEL[only as keyof typeof BASE_TIER_LABEL] : undefined;
  }

  /** 공식 영어 문구 (함께 붙는 스탯은 게임처럼 한 줄로 묶음). 문구가 없는 스탯뿐이면 '' */
  const officialStats = (stats: StatRange[]) => tooltip.lines(stats, 'en').map((l) => l.text).join(', ');

  /** 옵션 목록을 한 줄로 */
  function formatStats(stats: StatRange[], mode: DisplayMode): string {
    return (mode === 'en' && officialStats(stats)) || stats.map((s) => formatStat(s, mode)).join(', ');
  }

  /** "공격 속도 15" / "악마 기술 2~3" / "서리 신성 Lv3 (10%)". 영어는 공식 문구 "+15% Increased Attack Speed" */
  function formatStat(s: StatRange, mode: DisplayMode): string {
    if (mode === 'en') return officialStats([s]) || `${t(statLabel(catalog, s.stat, s.param), mode)} ${range(s.min, s.max)}`;
    // 무작위 기술은 스탯 이름만으로는 무엇인지 알 수 없어 공식 문구로
    if (s.random) return tooltip.lines([s], mode).map((l) => l.text).join(', ');
    const name = t(statLabel(catalog, s.stat, s.param), mode);
    // 레벨 비례 옵션은 사실상 고정이라 계수만 표시 (사용자 2026-12-11). 예) 폭풍막이 방어력 30 → 레벨당 3.75
    const perMin = perLevelValue(catalog, s.stat, s.min);
    const perMax = perLevelValue(catalog, s.stat, s.max);
    if (perMin !== undefined && perMax !== undefined) {
      const v = perLevelText(perMin, perMax);
      return `${name} 레벨당 ${v}`;
    }
    if (s.chance !== undefined) return `${name} Lv${range(s.min, s.max)} (${s.chance}%)`;
    if (s.charges !== undefined) return `${name} Lv${range(s.min, s.max)} (${s.charges}회)`;
    return `${name} ${range(s.min, s.max)}`;
  }

  /**
   * 독 피해: 데이터 값은 프레임(1/25초)당 피해 × 256 단위. 게임 화면 값 = 값 × 지속 프레임 / 256 (반올림)
   * 예) 작은 부적 "질병의" 299 × 150 / 256 = 175 (6초)
   */
  const poisonShown = (internal: number, frames: number) => Math.round((internal * frames) / 256);
  /** 독 최대 피해 내부값 → 화면 값. 그 값을 갖는 접사들의 지속시간이 모두 같을 때만 (아니면 undefined) */
  const poisonFrames = new Map<number, Set<number>>();
  for (const a of catalog.data.affixes) {
    if (a.frequency === 0) continue;
    for (const m of a.mods) {
      if (m.property !== 'dmg-pois' || m.param === undefined) continue;
      const set = poisonFrames.get(m.max) ?? new Set<number>();
      set.add(Number(m.param));
      poisonFrames.set(m.max, set);
    }
  }
  function poisonValue(stat: string, v: number): number {
    if (stat !== 'poisonmaxdam') return v;
    const frames = poisonFrames.get(v);
    return frames?.size === 1 ? poisonShown(v, [...frames][0]!) : v;
  }

  /** "최소 독 피해 299, 최대 독 피해 299, 지속 150" → "독 피해 175 (6초)" */
  function formatPoison(stats: StatRange[]): string | undefined {
    const max = stats.find((s) => s.stat === 'poisonmaxdam');
    const len = stats.find((s) => s.stat === 'poisonlength');
    if (!max || !len || len.max <= 0) return undefined;
    const sec = Math.round((len.max / 25) * 10) / 10;
    return `독 피해 ${range(poisonShown(max.min, len.max), poisonShown(max.max, len.max))} (${sec}초)`;
  }

  /** 한 접사의 옵션들을 한 줄로 (묶음은 "택1: a / b") */
  function formatMods(mods: ResolvedMod[], mode: DisplayMode): string {
    // 영어: 최소·최대·지속시간이 따로 적힌 옵션도 게임처럼 한 줄로 묶이게 스탯을 모아서 넘긴다
    const plain = mods.flatMap((m) => (m.kind === 'stats' ? m.stats : []));
    if (mode === 'en' && plain.length && mods.length > 1) {
      return [formatStats(plain, mode), ...mods.filter((m) => m.kind !== 'stats').map((m) => formatMods([m], mode))].join(', ');
    }
    return mods
      .map((m) => {
        if (m.kind === 'stats') return (mode === 'en' ? undefined : formatPoison(m.stats)) ?? formatStats(m.stats, mode);
        if (m.kind === 'group') {
          const inner = m.candidates.map((c) => formatMods([c], mode)).join(' / ');
          return m.mode === 'all' ? inner : `택1: ${inner}`;
        }
        return `? ${m.property}`;
      })
      .join(', ');
  }

  /** 게임 문구가 % 인 스탯 (이름에 % 가 없을 때만 값 뒤에 붙임) */
  function isPercent(stat: string): boolean {
    const d = catalog.data.stats.find((x) => x.stat === stat)?.desc;
    return !!d?.pos?.ko.includes('%%') && !t(statLabel(catalog, stat), 'ko').includes('%');
  }

  /** 규칙 → 색 조건별 색 코드 */
  const ruleColors = new WeakMap<Rule, Map<ModCondition, string[]>>();
  /** 규칙의 색 조건이 내는 색 코드들 (["dred"]). 색 조건이 아니면 빈 목록 */
  function colorsOf(rule: Rule, c: ModCondition): string[] {
    if (!c.colored) return [];
    let colors = ruleColors.get(rule);
    if (!colors) {
      colors = new Map(rule.wanted.flatMap((w, i) => (w.colored ? [[w, ruleConditionColors(catalog, rule, i)] as const] : [])));
      ruleColors.set(rule, colors);
    }
    return colors.get(c) ?? [];
  }
  /** 색 조건 덧붙임: " (Dark Red)", 여러 색이면 " (Light Blue·Dark Blue)". 어느 규칙의 조건인지 몰라 색을 모르면 " (색 변경)" */
  const colorNote = (c: ModCondition, colors: string[] = []) => (c.colored ? ` (${colors.map((x) => COLOR_LABEL[x] ?? x).join('·') || '색 변경'})` : '');

  /**
   * 스킬 발동 옵션: "공격 시 8% 확률 연쇄 번개" — 레벨은 2 이상 요구할 때만 ("… 레벨 5+").
   * (규칙의 min = 스킬 레벨, chance = 발동 확률 %)
   */
  function formatProc(c: ModCondition, mode: DisplayMode, short = false, colors?: string[]): string | undefined {
    const proc = SKILL_PROC_LABELS[c.stat];
    const skill = c.param !== undefined ? catalog.skill(Number(c.param)) : undefined;
    if (!proc || !skill || c.stat === 'item_charged_skill') return undefined;
    const level = c.min !== undefined && c.min > 1 ? ` 레벨 ${c.min}${AT_LEAST}` : '';
    const alias = short ? SHORT_LABELS[`${c.stat}/${c.param}`] : undefined;
    if (alias) return `${alias}${c.chance !== undefined ? ` ${c.chance}%` : ''}${level}${colorNote(c, colors)}`;
    const chance = c.chance !== undefined ? ` ${c.chance}% 확률` : '';
    return `${t(proc, mode)}${chance} ${t(skill.name, mode)}${level}${colorNote(c, colors)}`;
  }

  /** 가중치 표시: 1/3 → "÷3", 1.5 → "×1.5", 1 → 없음 */
  function weightMark(w = 1): string {
    return w > 1 ? `×${w}` : w < 1 ? `÷${Math.round(1 / w)}` : '';
  }

  /**
   * 가중 합계 (전투링): 표시 "힘+민+피÷3+어레÷5+민뎀×1.5 70+",
   * 정확한 명칭 "힘·민 1당 1점, 생명력 3당 1점, 명중률 5당 1점, 최소 피해 1당 1.5점 — 합계 70점 이상"
   */
  function formatWeighted(c: ModCondition, mode: DisplayMode, short: boolean): string {
    const ws = c.sumWeights!;
    const lab = (s: string) => (short ? (SHORT_LABELS[s] ?? t(statLabel(catalog, s), mode)) : t(statLabel(catalog, s), mode));
    if (short) {
      const terms = c.sumStats!.map((s, i) => `${lab(s)}${weightMark(ws[i])}`);
      return `${terms.join('+')} ${c.min ?? 0}${AT_LEAST}`;
    }
    const score = (w = 1) => (w >= 1 ? `1당 ${w}점` : `${Math.round(1 / w)}당 1점`);
    const byScore = new Map<string, string[]>();
    c.sumStats!.forEach((s, i) => (byScore.get(score(ws[i])) ?? byScore.set(score(ws[i]), []).get(score(ws[i]))!).push(lab(s)));
    const parts = [...byScore].map(([x, names]) => `${names.join('·')} ${x}`);
    return `${parts.join(', ')} — 합계 ${c.min ?? 0}점 이상`;
  }

  /** 수치 무관 (min ≤ 1, 상한 없음 = 붙기만 하면 됨) */
  const isAnyValue = (c: ModCondition) => c.min !== undefined && c.min <= 1 && c.max === undefined;

  /** 합친 조건을 접사별로 나눈 몫 (splitByAffix) — 더해서 얼마인지 보이게 1 도 적는다 */
  const affixShares = new WeakSet<ModCondition>();

  /**
   * 수치 무관 조건의 최대치 (화면 값). 화면에서는 이름 뒤에 괄호로: "피 (20)" / "Life (20)" (사용자 2026-12-13).
   * 최대치를 모르거나 1 뿐이면(기술 트리 +1), 또는 스킬 발동이면 undefined = 이름만
   */
  function anyValueBest(c: ModCondition): number | undefined {
    if (!isAnyValue(c) || c.best === undefined || formatProc(c, 'ko') !== undefined) return undefined;
    const best = poisonValue(c.stat, c.best);
    return best > 1 || affixShares.has(c) ? best : undefined;
  }

  /**
   * 조건의 값 → 영어 문구에 넣을 값. 수치 무관이면 undefined (이름만).
   * 으뜸만 = 그 값 / 더 낮은 값도 인정 = 범위 "20~30" / 으뜸을 모르면 "20+" / 리콰 "≤-15"
   */
  function officialValue(c: ModCondition, short: boolean): ConditionValue['value'] {
    const shown = (v: number) => poisonValue(c.stat, v);
    const best = c.best !== undefined ? shown(c.best) : undefined;
    const span = (a: number, b: number) => ({ min: Math.min(a, b), max: Math.max(a, b) });
    if (c.min !== undefined && c.max !== undefined) return span(shown(c.min), shown(c.max));
    if (c.max !== undefined) return best !== undefined ? span(best, shown(c.max)) : { ...span(shown(c.max), shown(c.max)), open: 'max' };
    if (c.min === undefined) return undefined;
    // 수치 무관: 화면은 이름 + 최대치 괄호(anyValueBest), 정확한 명칭은 범위까지 ("+1~20 to Life")
    if (c.min <= 1) return !short && best !== undefined && best > 1 ? span(1, best) : undefined;
    return best !== undefined ? span(shown(c.min), best) : { ...span(shown(c.min), shown(c.min)), open: 'min' };
  }

  /**
   * 영어 조건 문구: 게임의 공식 enUS 문구. 은어 대신 정식 문구를 쓴다 ("파레 30" → "Fire Resist +30%").
   * 게임에 없는 표현(합계·가중 합계)은 공식 이름을 기호로 잇고, 남는 덧붙임(줄 수·제외)만 한글 (사용자 2026-12-13)
   */
  function officialCondition(c: ModCondition, short: boolean, colors?: string[]): string {
    const value = officialValue(c, short);
    const best = short ? anyValueBest(c) : undefined;
    const tail = [
      best !== undefined ? ` (${best})` : '',
      c.sumMinCount ? ` (${c.sumMinCount}줄${AT_LEAST})` : '',
      colorNote(c, colors),
      c.excludeParams ? ` (${c.excludeParams.map((x) => t(statLabel(catalog, c.stat, x), 'en')).join(', ')} 제외)` : '',
    ].join('');
    if (c.sumStats) {
      const names = c.sumStats.map((s, i) => `${t(statLabel(catalog, s), 'en')}${weightMark(c.sumWeights?.[i])}`);
      const v = value ? ` ${value.open ? `${value.min}${AT_LEAST}` : range(value.min, value.max)}` : '';
      return `${names.join(' + ')}${v}${tail}`;
    }
    return `${tooltip.conditionText({
      stat: c.stat,
      ...(c.param !== undefined ? { param: c.param } : {}),
      ...(c.chance !== undefined ? { chance: c.chance } : {}),
      ...(value ? { value } : {}),
    }, 'en')}${tail}`;
  }

  /** 가중 합계(전투링)의 점수 풀이: 같은 점수끼리 묶어 "힘·민 1 = 1점", "민뎀 1 = 1.5점" */
  function scoreParts(c: ModCondition, mode: DisplayMode): string[] {
    const byScore = new Map<string, string[]>();
    c.sumStats!.forEach((s, i) => {
      const w = c.sumWeights![i] ?? 1;
      const score = w >= 1 ? `1 = ${w}점` : `${Math.round(1 / w)} = 1점`;
      const name = (mode === 'en' ? undefined : SHORT_LABELS[s]) ?? t(statLabel(catalog, s), mode);
      byScore.set(score, [...(byScore.get(score) ?? []), name]);
    });
    return [...byScore].map(([score, names]) => `${names.join('·')} ${score}`);
  }

  /** 조건 하나 → 게임 문구 한 줄. 수치 무관이면 이름 + 최대치 괄호, 게임에 없는 합계는 이름을 이어 쓴다 */
  function gameCondition(c: ModCondition, mode: DisplayMode, colors?: string[]): string {
    if (c.sumWeights) return `합계 ${c.min ?? 0}점${AT_LEAST}`;
    if (mode === 'en') return officialCondition(c, true, colors);
    const best = anyValueBest(c);
    const tail = [
      best !== undefined ? ` (${best})` : '',
      c.sumMinCount ? ` (${c.sumMinCount}줄${AT_LEAST})` : '',
      colorNote(c, colors),
      c.excludeParams ? ` (${c.excludeParams.map((x) => t(statLabel(catalog, c.stat, x), 'ko')).join(', ')} 제외)` : '',
    ].join('');
    const value = officialValue(c, true);
    if (c.sumStats) {
      const sum = value ? ` 합계 ${value.open ? `${value.min}${AT_LEAST}` : range(value.min, value.max)}` : ' 합계';
      return `${c.sumStats.map((s) => t(statLabel(catalog, s), 'ko')).join(' + ')}${sum}${tail}`;
    }
    const text = tooltip.conditionText({
      stat: c.stat,
      ...(c.param !== undefined ? { param: c.param } : {}),
      ...(c.chance !== undefined ? { chance: c.chance } : {}),
      ...(value ? { value } : {}),
    }, 'ko');
    return `${text}${tail}`;
  }

  /** 소켓 조건: "4소켓", "노솟 또는 4~5소켓" / "Socketed (4)", "Socketed (0/4~5)" */
  function formatSockets(s: NonNullable<Rule['sockets']>, mode: DisplayMode): string {
    const n = `${s.min}${s.max !== undefined && s.max !== s.min ? `~${s.max}` : ''}`;
    if (mode === 'en') return tooltip.socketsEn(s.orNone ? `0/${n}` : n);
    return s.orNone ? `노솟 또는 ${n}소켓` : `${n}소켓`;
  }

  /** 에테 조건: 은어 "에테" / "Ethereal" (정확한 명칭은 "에테리얼" / "Ethereal (Cannot be Repaired)") */
  function formatEthereal(mode: DisplayMode, short = false): string {
    if (mode === 'en') return short ? tooltip.etherealEn().replace(/\s*\(.*\)$/, '') : tooltip.etherealEn();
    return (short && SHORT_LABELS.ethereal) || '에테리얼';
  }

  /** 방어력 (아이템 최종 방어): "방어 867+" / "Defense: 867+" */
  const formatDefense = (value: string, mode: DisplayMode) => (mode === 'en' ? tooltip.defenseEn(value) : `방어 ${value}`);

  /** 조건 문구. short = 화면용: 은어 우선, 으뜸 생략 ("파레 30"). 아니면 정확한 명칭 ("화염 저항 30 (으뜸)"). 영어는 공식 문구. colors = 색 조건의 색 코드 (colorsOf) */
  function formatCondition(c: ModCondition, mode: DisplayMode, short = false, colors?: string[]): string {
    if (mode === 'en') return officialCondition(c, short, colors);
    const proc = formatProc(c, mode, short, colors);
    if (proc) return proc;
    const label = (stat: string, param?: string | number) =>
      (short && param === undefined ? SHORT_LABELS[stat] : undefined) ?? t(statLabel(catalog, stat, param), mode);
    const RES = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
    if (c.sumStats && c.sumWeights) return formatWeighted(c, mode, short);
    const resSum = short && c.sumStats?.every((x) => RES.includes(x));
    const name = resSum
      ? c.sumStats!.length === 4
        ? '레지합'
        : `레지합(${c.sumStats!.map((x) => label(x)).join('·')})`
      : c.sumStats
        ? `합계(${c.sumStats.map((x) => label(x)).join('+')})`
        : label(c.stat, c.param);
    // 으뜸(데이터 최대치)만 인정하는 조건은 "17" — "17+" 처럼 낮은 값도 되는 것처럼 보이지 않게.
    // 화면(short)은 기본이 으뜸이라 생략, 정확한 명칭(툴팁)에만 "(으뜸)"
    // 더 낮은 값도 인정하면 최대치를 괄호로: 화면 "힘 20+ (30)", 툴팁 "힘 20+ (으뜸 30)"
    const perfect = c.best !== undefined && (c.best === c.min || c.best === c.max) && !(c.min !== undefined && c.max !== undefined);
    // 수치 무관 (min ≤ 1, 상한 없음 = 붙기만 하면 됨): 하한은 쓰지 않는다 — "피 1+" 가 아니라 "피".
    // 최대치를 알면 화면(short)은 "피 (20)", 정확한 명칭(툴팁)은 "생명력 (수치 무관, 으뜸 20)".
    // "피 20" 은 20 만 인정하는 것처럼 보여서 쓰지 않는다. 색 변경 조건은 색이 바뀌는 단계면 인정
    const anyValue = isAnyValue(c);
    const best = c.best !== undefined ? poisonValue(c.stat, c.best) : undefined;
    const top = anyValueBest(c);
    const bestNote = top !== undefined ? `으뜸 ${top}` : undefined;
    const tail = anyValue
      ? short ? (top !== undefined ? ` (${top})` : '') : c.colored ? (bestNote ? ` (${bestNote})` : '') : ` (${['수치 무관', bestNote].filter(Boolean).join(', ')})`
      : best !== undefined && !perfect ? (short ? ` (${best})` : ` (으뜸 ${best})`) : '';
    const v = anyValue
      ? ''
      : perfect
      ? `${best}${c.max !== undefined && isPercent(c.stat) ? '%' : ''}${short ? '' : ' (으뜸)'}`
      : c.min !== undefined && c.max !== undefined ? range(poisonValue(c.stat, c.min), poisonValue(c.stat, c.max))
      : c.min !== undefined ? `${poisonValue(c.stat, c.min)}${AT_LEAST}`
      : c.max !== undefined ? `${c.max}${isPercent(c.stat) ? '%' : ''} 이하` // 리콰: "착용 조건 -20% 이하"
      : '';
    return `${name}${v ? ` ${v}` : ''}${c.sumMinCount ? ` (${c.sumMinCount}줄${AT_LEAST})` : ''}${c.chance !== undefined ? ` (${c.chance}%+)` : ''}${colorNote(c, colors)}${tail}${
      c.excludeParams ? ` (${c.excludeParams.map((x) => t(statLabel(catalog, c.stat, x), mode)).join(', ')} 제외)` : ''
    }`.trim();
  }
  /** 규칙 조건 목록 (옵션 + 에테 + 소켓 + 방어 + 대상 아이템). 못 채운 옵션은 unmet 표시용으로 따로. apart = 같은 접사라도 나머지와 합치지 않을 조건 (conditionKey) */
  function ruleConditions(rule: Rule, mode: DisplayMode, check?: RuleCheck, apart?: Set<string>): ConditionLine[] {
    const out: ConditionLine[] = [];
    const members: ModCondition[][] = [];
    // 같은 접사(또는 같은 접두 + 접미)가 채우는 조건은 한 줄로 ("막기의": 막기 확률 20 / 막기 속도 30 — 원래 붙어 나오는 쌍)
    const byAffix = new Map<string, number>();
    rule.wanted.forEach((c, i) => {
      const src = check?.assignment?.[i];
      const key = src?.kind === 'affix' && !src.fixed ? `${src.affix.affix.id}${src.plus ? `+${src.plus.affix.affix.id}` : ''}${apart?.has(conditionKey(c)) ? ':apart' : ''}` : undefined;
      const unmet = check?.unmet.includes(i) ?? false;
      const at = key !== undefined ? byAffix.get(key) : undefined;
      if (at !== undefined) members[at]!.push(c);
      else {
        if (key !== undefined) byAffix.set(key, out.length);
        members[out.length] = [c];
        out.push({ text: '', full: '', name: '', game: [], unmet, ...(src ? { ...(sourceNames(src, mode) ? { via: sourceNames(src, mode) } : {}), slots: sourceSlots(src) } : {}) });
      }
    });
    members.forEach((cs, i) => Object.assign(out[i]!, { conditions: cs }, describeGroup(cs, mode, (c) => colorsOf(rule, c))));
    if (rule.target.ethereal) out.push({ text: formatEthereal(mode, true), full: formatEthereal(mode), name: copyName(tooltip.etherealName(), mode), game: [copyName(tooltip.etherealText(), mode)], unmet: false, kind: 'ethereal' });
    if (rule.sockets?.min !== undefined) {
      const text = formatSockets(rule.sockets, mode);
      const name = copyName(tooltip.socketsName(), mode);
      const n = range(rule.sockets.min, rule.sockets.max ?? rule.sockets.min);
      const count = rule.sockets.orNone ? `0/${n}` : n;
      // 카드에서도 게임 문구("홈 있음 (2)") 대신 짧게 "2소켓" (사용자 2026-12-24). 복사하는 이름은 정식 이름 그대로
      const base = { text, full: text, name, game: [text], sockets: count };
      const socketSrc = check?.assignment?.[rule.wanted.length];
      const unmet = check?.socketsOk === false;
      if (check?.socketsVia === 'affix' && socketSrc) out.push({ ...base, unmet, via: sourceNames(socketSrc, mode), slots: sourceSlots(socketSrc) });
      else if (check?.socketsVia === 'larzuk') out.push({ ...base, unmet, slots: ['larzuk'] });
      else out.push({ ...base, unmet });
    }
    if (rule.defense) {
      const d = `${formatDefense(`${rule.defense.min}${AT_LEAST}`, mode)}${rule.defense.upgraded ? ' (업그레이드 후)' : ''}`;
      const full = check?.defenseMax !== undefined ? `${mode === 'en' ? tooltip.defenseEn(`${rule.defense.min}${AT_LEAST}`) : `최종 방어 ${rule.defense.min} 이상`} (이 아이템 최대 ${check.defenseMax})` : d;
      out.push({ text: d, full, name: copyName(tooltip.defenseName(), mode), game: [mode === 'en' ? d : `방어력 ${rule.defense.min}${AT_LEAST}${rule.defense.upgraded ? ' (업그레이드 후)' : ''}`], unmet: check?.defenseOk === false, kind: 'defense' });
    }
    // 접두 → 접미 → 오토 → 상급 → 스태프 모드 → 라르주크 → 그 외 (같은 종류 안에서는 규칙 순서)
    const rank = (l: ConditionLine) => (l.slots?.length ? Math.min(...l.slots.map((x) => SLOT_ORDER.indexOf(x))) : SLOT_ORDER.length);
    const sorted = out.map((l, i) => [l, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([l]) => l);
    if (rule.target.crafts) {
      const text = rule.target.crafts.map((x) => t(CRAFT_LABEL[x], mode)).join('/');
      const name = rule.target.crafts.map((x) => copyName(CRAFT_LABEL[x], mode)).join('/');
      sorted.unshift({ text, name, game: [`${text} ${t(QUALITY_LABEL.crafted!, mode)}`], full: `${text} ${t(QUALITY_LABEL.crafted!, mode)}`, unmet: false });
    }
    if (rule.target.items?.length) {
      const it = rule.target.items.map((k) => t(catalog.text(k) ?? { ko: k, en: k }, mode)).join('/');
      const name = rule.target.items.map((k) => copyName(catalog.text(k) ?? { ko: k, en: k }, mode)).join(' / ');
      sorted.unshift({ text: it, full: it, name, game: [it], item: true, unmet: false });
    }
    return sorted;
  }

  /**
   * 두 접사의 같은 옵션을 더해야 나오는 조건(라뎀 99 = 접두 71 + 접미 28)을 접사별 몫으로 나눈 조건 줄.
   * 같은 접사가 채우는 다른 조건도 함께 묶인다 (접두 "맥뎀 (10) / 어레 (76)" · 접미 "맥뎀 (4)"). 더하는 조건이 없으면 undefined
   */
  function splitByAffix(rule: Rule, mode: DisplayMode, check: RuleCheck): ConditionLine[] | undefined {
    const wanted: ModCondition[] = [];
    const assignment: NonNullable<RuleCheck['assignment']> = [];
    const share = (c: ModCondition, max: number): ModCondition => {
      const s = { ...c, min: isAnyValue(c) ? 1 : max, best: max };
      affixShares.add(s);
      return s;
    };
    let split = false;
    rule.wanted.forEach((c, i) => {
      const src = check.assignment?.[i];
      if (src?.kind !== 'affix' || src.fixed) return;
      if (src.plus) {
        split = true;
        wanted.push(share(c, src.stat.max), share(c, src.plus.stat.max));
        assignment.push({ kind: 'affix', affix: src.affix, stat: src.stat }, { kind: 'affix', ...src.plus });
      } else {
        wanted.push(c);
        assignment.push(src);
      }
    });
    if (!split) return undefined;
    return ruleConditions({ id: rule.id, target: {}, tier: rule.tier, wanted }, mode, { ok: true, assignment, unmet: [], conflict: false });
  }

  /** 조건의 정식 옵션명 (값 없이). 합계 조건은 들어가는 옵션을 모두 */
  function conditionName(c: ModCondition, mode: DisplayMode): string {
    const name = (stat: string, param?: string | number) => copyName(officialStatLabel(catalog, stat, param) ?? statLabel(catalog, stat, param), mode);
    if (!c.sumStats) return name(c.stat, c.param);
    return RES_ALL.every((x) => c.sumStats!.includes(x)) && c.sumStats.length === 4 ? allResistances(mode) : c.sumStats.map((x) => name(x)).join(' + ');
  }
  const RES_ALL = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
  const allResistances = (mode: DisplayMode) => copyName(tooltip.allResistancesName() ?? { ko: '모든 저항', en: 'All Resistances' }, mode);

  /** 접사 옵션들의 정식 옵션명 (값 없이, 게임처럼 묶어서) */
  function modNames(mods: ResolvedMod[], mode: DisplayMode): string {
    const stats = mods.flatMap((m) => (m.kind === 'stats' ? m.stats : []));
    const groups = mods.flatMap((m) => (m.kind === 'group' ? [m.candidates.map((c) => modNames([c], mode)).join(' / ')] : []));
    return [statNames(stats, mode), ...groups].filter(Boolean).join(', ');
  }
  const statNames = (stats: StatRange[], mode: DisplayMode) =>
    tooltip.lines(stats, mode).map((l) => l.name).join(', ') || stats.map((s) => copyName(statLabel(catalog, s.stat, s.param), mode)).join(', ');

  /** 한 접사가 채우는 조건 묶음 → 표시 문구(은어)·정확한 명칭·정식 옵션명·속성 */
  function describeGroup(cs: ModCondition[], mode: DisplayMode, colorsOf: (c: ModCondition) => string[]): Pick<ConditionLine, 'text' | 'full' | 'name' | 'game' | 'score' | 'element' | 'itemColor'> {
    const allRes = cs.length === 4 && RES_ALL.every((x) => cs.some((c) => c.stat === x && !c.sumStats));
    const name = allRes ? allResistances(mode) : cs.map((c) => conditionName(c, mode)).join(' + ');
    const full = cs.map((c) => formatCondition(c, mode, false, colorsOf(c))).join(' / ');
    const RES = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
    // 네 저항이 같은 값이면 게임처럼 한 줄
    const sameRes = allRes && cs.every((c) => c.min === cs[0]!.min && c.max === cs[0]!.max && c.best === cs[0]!.best);
    const resBest = sameRes ? anyValueBest(cs[0]!) : undefined;
    const resText = sameRes ? tooltip.allResistancesText(officialValue(cs[0]!, true), mode === 'en' ? 'en' : 'ko') : undefined;
    const game = resText ? [`${resText}${resBest !== undefined ? ` (${resBest})` : ''}`] : cs.map((c) => gameCondition(c, mode, colorsOf(c)));
    const weighted = cs.length === 1 && cs[0]!.sumWeights ? cs[0]! : undefined;
    const score = weighted ? { score: { brief: `합계 ${weighted.min ?? 0}점${AT_LEAST}`, parts: scoreParts(weighted, mode) } } : {};
    const elements = [...new Set(cs.map((c) => (c.sumStats ? (c.sumStats.every((x) => RES.includes(x)) ? ('all' as const) : undefined) : statElement(c.stat))))];
    const element: Element | undefined = elements.length === 1 ? elements[0] : undefined;
    const combo = SHORT_COMBOS.find((x) => x.stats.length === cs.length && x.stats.every((s) => cs.some((c) => c.stat === s)));
    if (combo) {
      // 수치가 모두 같으면 "올레 15", 아니면 "쌍패" (으뜸 여부는 툴팁)
      const values = cs.map((c) => formatCondition(c, mode === 'en' ? 'ko' : mode, true).split(' ').slice(1).join(' '));
      const same = values.every((v) => v === values[0]);
      // 영어에는 조합 은어가 없다: 네 저항이 같으면 공식 문구("All Resistances +15"), 아니면 공식 문구를 나란히
      const allResEn = () => {
        const text = tooltip.allResistancesText(officialValue(cs[0]!, true), 'en');
        const best = anyValueBest(cs[0]!);
        return text && best !== undefined ? `${text} (${best})` : text;
      };
      const official = () => (combo.label === '올레' && same ? allResEn() : undefined) ?? cs.map((c) => formatCondition(c, mode, true)).join(' / ');
      const text = mode === 'en' ? official() : combo.sameValue && same && values[0] ? `${combo.label} ${values[0]}` : combo.label;
      return { text, full, name, game, ...(combo.label === '올레' ? { element: 'all' as const } : {}) };
    }
    const colors = [...new Set(cs.flatMap(colorsOf))];
    return { text: cs.map((c) => formatCondition(c, mode, true, colorsOf(c))).join(' / '), full, name, game, ...score, ...(element ? { element } : {}), ...(colors.length === 1 ? { itemColor: colors[0]! } : {}) };
  }

  /** 출처 종류 (합계·오토 합산은 여러 개) */
  function sourceSlots(s: NonNullable<RuleCheck['assignment']>[number]): ConditionSlot[] {
    const kinds: ConditionSlot[] =
      s.kind === 'affix' ? [s.affix, ...(s.plus ? [s.plus.affix] : [])].map((a) => a.affix.kind)
      : s.kind === 'sum' ? s.parts.map((p) => p.affix.affix.kind)
      : [s.kind === 'craft' ? 'craft' : 'staff'];
    if ((s.kind === 'affix' && s.fixed) || (s.kind === 'sum' && s.fixed?.length)) kinds.push('craft');
    return [...new Set(kinds)].sort((a, b) => SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b));
  }

  /** 조건 하나를 채우는 출처 이름: "차폐의", "잔인한 + 기사의", "스태프 모드" */
  function sourceNames(s: NonNullable<RuleCheck['assignment']>[number], mode: DisplayMode): string {
    if (s.kind === 'affix') return [s.affix, ...(s.plus ? [s.plus.affix] : [])].map((a) => t(a.affix.name, mode)).join(' + ');
    if (s.kind === 'sum') return [...new Set(s.parts.map((p) => t(p.affix.affix.name, mode)))].join(' + ');
    return ''; // 스태프 모드·크래프트 고정 옵션은 뱃지로 충분
  }

  /** 성립 예시: 어떤 접사(스태프 모드)로 채우는지 — "잔인한 + 속도의" */
  function ruleHow(check: RuleCheck, mode: DisplayMode): string {
    if (check.uniques) return check.uniques.filter((u) => u.ok).map((u) => t(u.item.name, mode)).join(', ');
    return (check.assignment ?? [])
      .flatMap((s) =>
        s.kind === 'affix'
          ? [t(s.affix.affix.name, mode), ...(s.plus ? [t(s.plus.affix.affix.name, mode)] : [])]
          : s.kind === 'sum'
            ? s.parts.map((p) => t(p.affix.affix.name, mode))
            : s.kind === 'craft'
              ? ['고정 옵션']
              : [`스태프 모드 ${t(catalog.skill(s.skillId)?.name ?? { ko: String(s.skillId), en: String(s.skillId) }, mode)}`],
      )
      .filter((v, i, a) => a.indexOf(v) === i)
      .join(' + ');
  }

    /**
   * 묶음 표시용: 핵심(대표 규칙 또는 공통) 옵션 줄 + 변형마다 더해지는 옵션 줄.
   * 같은 추가 옵션이 여러 변형에 나오면 한 번만. split = 대표 규칙의 합친 수치를 접사별로 나눈 줄
   */
  function familyLines(
    f: HitFamily,
    mode: DisplayMode,
  ): { core: ConditionLine[]; split?: ConditionLine[]; extras: ConditionLine[][]; notes: { text: string; of?: string }[] } {
    const mark = (ls: ConditionLine[], popular?: true) => (popular ? ls.map((l) => ({ ...l, popular })) : ls);
    // 대표 규칙이 없으면 공통 조건이 제목이 된다. 한 변형에서만 공통 조건이 다른 조건과 한 접사로 합쳐지면
    // ("라뎀 / 최소 번개 피해") 문구가 달라져 공통을 못 찾으므로, 공통 조건은 따로 줄을 낸다
    const [head, ...others] = f.variants.map((h) => new Set(h.rule.wanted.map(conditionKey)));
    const shared = f.root ? undefined : new Set([...(head ?? [])].filter((k) => others.every((o) => o.has(k))));
    const lines = (h: HitFamily['variants'][number]) => ruleConditions(h.rule, mode, h.check, shared);
    let core: ConditionLine[];
    if (f.root) core = mark(lines(f.root), f.root.rule.popular);
    else {
      const [first, ...rest] = f.variants.map(lines);
      core = (first ?? []).filter((o) => rest.every((r) => r.some((x) => x.text === o.text)));
    }
    const coreTexts = new Set(core.map((o) => o.text));
    const seen = new Set<string>();
    const extras: ConditionLine[][] = [];
    const extraOf = new Map<HitFamily['variants'][number], string>();
    for (const v of f.variants) {
      const extra = mark(lines(v).filter((o) => !coreTexts.has(o.text)), v.rule.popular);
      const key = extra.map((o) => o.text).join(' + ');
      extraOf.set(v, key);
      if (extra.length && !seen.has(key) && seen.add(key)) extras.push(extra);
    }
    // 더 작은 조합들로 이미 다 보이는 조합은 생략 ([A] [B] 가 있으면 [A + B] 는 중복) — ★ 인기 조합은 남긴다
    const keys = extras.map((e) => new Set(e.map((o) => o.text)));
    const compact = extras.filter((e, i) => {
      // '다음 중 하나' 의 후보: 수치만 낮은 같은 후보가 있으면 그것에 들어 있다
      if (!f.root && extras.some((x) => isStricter(e, x))) return false;
      const k = keys[i]!;
      if (k.size < 2 || e.some((o) => o.popular)) return true;
      const covered = new Set(keys.filter((s, j) => j !== i && s.size < k.size && [...s].every((x) => k.has(x))).flatMap((s) => [...s]));
      return ![...k].every((x) => covered.has(x));
    });
    // 메모: 모든 규칙에 공통이면 그대로, 일부 조합에만 있으면 "그 조합: 메모"
    const all = [...(f.root ? [f.root] : []), ...f.variants];
    const sentences = (n?: string) => (n ?? '').split(/(?<=[.])\s+/).map((x) => x.replace(/\.$/, '').trim()).filter(Boolean);
    const notes: { text: string; of?: string }[] = [];
    const counted = new Map<string, Set<string>>();
    for (const h of all) for (const n of sentences(h.rule.note)) (counted.get(n) ?? counted.set(n, new Set()).get(n)!).add(h === f.root ? '' : (extraOf.get(h) ?? ''));
    for (const [n, ofs] of counted) {
      const owners = all.filter((h) => sentences(h.rule.note).includes(n));
      if (owners.length === all.length || ofs.has('')) notes.push({ text: n });
      else for (const o of ofs) notes.push({ text: n, ...(o ? { of: o } : {}) });
    }
    const split = f.root && splitByAffix(f.root.rule, mode, f.root.check);
    return { core, ...(split ? { split } : {}), extras: compact, notes };
  }

  /** 룬워드 화면 데이터: 룬·소켓·종류·추가 패치·옵션 + 뼈대(용도에 이 룬워드가 적힌 규칙) */
  function runewordView(rw: RunewordRecord, rules: Rule[], mode: DisplayMode): RunewordView {
    const { allowed, excluded } = runewordTypes(catalog, rw);
    const where = (r: Rule) => {
      const names = (r.target.bases ?? []).map((c) => t(catalog.base(c)?.name ?? { ko: c, en: c }, mode));
      const item = names.length
        ? names.length > 4 ? `${names.slice(0, 3).join('/')} 외 ${names.length - 3}종` : names.join('/')
        : [
            ...(r.target.baseTiers ?? []).map((x) => BASE_TIER_LABEL[x as keyof typeof BASE_TIER_LABEL] ?? x),
            (r.target.types ?? []).map((c) => t(typeLabel(catalog, c), mode) || c).join('/'),
          ].join(' ');
      return { item, quality: (r.target.qualities ?? []).map((q) => t(QUALITY_LABEL[q]!, mode)).join('/') };
    };
    // 펼친 조합들을 베이스별 → 원래 규칙별로 묶는다 (같은 베이스·필수가 조합마다 반복되지 않게)
    const byBase = new Map<string, { item: string; quality: string; origins: Map<string, Rule[]> }>();
    for (const r of runewordBaseRules(rw, rules)) {
      const w = where(r);
      const key = `${w.item}\n${w.quality}`;
      const b = byBase.get(key) ?? byBase.set(key, { ...w, origins: new Map() }).get(key)!;
      const id = originId(r.id);
      (b.origins.get(id) ?? b.origins.set(id, []).get(id)!).push(r);
    }
    const bases = [...byBase.values()].map(({ item, quality, origins }): RunewordBase => {
      const textOf = (cs: ConditionLine[]) => cs.map((c) => c.text).join(' + ');
      const lines = [...origins].map(([id, members]) => {
        const all = members.map((r) => ruleConditions(r, mode));
        const root = members.findIndex((r) => r.id === id);
        const use = members[Math.max(root, 0)]!.use;
        const line = (core: ConditionLine[], picks: ConditionLine[][] = []) => ({ core, picks, ...(use ? { use } : {}) });
        // 조합 하나뿐이면 그 조합이 그대로 필수
        if (all.length === 1) return line(all[0]!);
        // 대표 규칙(필수만)이 있으면 그게 필수(더한 옵션은 선호라 뼈대에 안 씀), 없으면 조합들의 공통 조건이 필수이고 나머지는 이 중 하나
        if (root >= 0) return line(all[root]!);
        const core = all[0]!.filter((c) => all.every((x) => x.some((y) => y.text === c.text)));
        const coreTexts = new Set(core.map((c) => c.text));
        return line(core, all.map((x) => x.filter((c) => !coreTexts.has(c.text))).filter((x) => x.length));
      });
      // 필수가 같은 규칙은 한 줄로: 그중 하나라도 필수만으로 되면 후보는 없음(선호), 아니면 후보를 합친다
      const merged: typeof lines = [];
      for (const l of lines) {
        const same = merged.find((m) => textOf(m.core) === textOf(l.core));
        if (!same) merged.push({ ...l, picks: [...l.picks] });
        else if (!same.picks.length || !l.picks.length) same.picks = [];
        else same.picks.push(...l.picks.filter((d) => !same.picks.some((x) => textOf(x) === textOf(d))));
      }
      return { item, quality, rules: merged };
    });
    return {
      key: rw.key,
      name: t(rw.name, mode),
      copyName: copyName(rw.name, mode),
      runes: rw.runes.map((c) => t(runeName(catalog, c), mode)),
      runeNames: rw.runes.map((c) => copyName(catalog.base(c)?.name ?? runeName(catalog, c), mode)),
      sockets: rw.runes.length,
      types: allowed.map((x) => t(x, mode)),
      excluded: excluded.map((x) => t(x, mode)),
      ...(runewordPatch(rw) ? { patch: runewordPatch(rw)! } : {}),
      options: tooltip.optionLines(splitPicks(rw.mods.map((m) => resolveMod(catalog, m))), mode),
      bases,
    };
  }

  /** 세트·유니크 옵션 → 게임 툴팁 줄 (굴림 범위는 variable 조각, 무작위 옵션은 "다음 중 하나" 아래) */
  function uniqueOptions(u: UniqueItemRecord, mode: DisplayMode): TooltipLine[] {
    return tooltip.optionLines(uniqueSplitStats(catalog, u), mode);
  }

  /**
   * 세트·유니크 옵션 줄에 규칙의 기준을 함께: "마나 +25~50" + "(50↑)", 선호는 "(선호 70↑)" — 따로 쓰면 같은 옵션이 두 번 나온다 (사용자 2026-12-24).
   * core·extras = 옵션 줄에 합칠 수 없어 따로 써야 하는 것. 굴림과 상관없이 늘 채우는 조건은 표시하지 않는다
   */
  function markedOptions(u: UniqueItemRecord, core: ConditionLine[], preferred: ConditionLine[][], mode: DisplayMode): { rows: Row[]; core: ConditionLine[]; extras: ConditionLine[][] } {
    const { fixed, picks } = uniqueSplitStats(catalog, u);
    const lines = uniqueOptions(u, mode);
    const marks = new Map<number, Map<string, NonNullable<Row['marks']>[number]>>();
    /** 조건 → 그 옵션이 나오는 줄 번호와 기준. 합칠 수 없으면 undefined */
    const place = (c: ModCondition): { at: number; min?: string } | undefined => {
      if (c.sumStats || c.max !== undefined || c.chance !== undefined || c.colored) return undefined;
      const mine = fixed.filter((s) => statMatches(s, c));
      if (!mine.length || mine.some((s) => perLevelValue(catalog, s.stat, 1) !== undefined)) return undefined;
      // 여러 옵션이 한 줄로 묶이기도 해서(모든 저항), 이 옵션을 뺐을 때 없어지는 줄이 그 줄이다
      const rest = new Set(tooltip.optionLines({ fixed: fixed.filter((s) => !mine.includes(s)), picks }, mode).map((l) => l.text));
      const at = lines.flatMap((l, i) => (rest.has(l.text) ? [] : [i]));
      if (at.length !== 1) return undefined;
      return { at: at[0]!, ...(c.min !== undefined && c.min > mine.reduce((n, s) => n + s.min, 0) ? { min: `${c.min}${AT_LEAST}` } : {}) };
    };
    /** 줄들의 조건을 모두 합칠 수 있으면 표시하고 true */
    const mark = (group: ConditionLine[], isPreferred: boolean): boolean => {
      const placed = group.flatMap((l) => (l.conditions?.length ? l.conditions.map(place) : [undefined]));
      if (placed.some((x) => !x)) return false;
      for (const x of placed) {
        if (!x?.min) continue;
        const text = `(${isPreferred ? '선호 ' : ''}${x.min})`;
        (marks.get(x.at) ?? marks.set(x.at, new Map()).get(x.at)!).set(text, { text, ...(isPreferred ? { preferred: true as const } : {}) });
      }
      return true;
    };
    const left = { core: core.filter((l) => !mark([l], false)), extras: preferred.filter((g) => !mark(g, true)) };
    return { ...left, rows: lines.map((l, i) => ({ ...tooltipRow(l), ...(marks.has(i) ? { marks: [...marks.get(i)!.values()] } : {}) })) };
  }

  /** 세트 보너스: 묶음(이 아이템 / 세트 전체)마다 착용 개수별 한 줄 */
  function setBonusRows(u: UniqueItemRecord, mode: DisplayMode): { own: Row[]; whole: Row[] } {
    const bonuses = uniqueSetBonuses(catalog, u);
    const rows = (list: SetBonusStats[]) =>
      list.flatMap((b): Row[] => {
        const children = tooltip.lines(b.stats, mode).map(tooltipRow);
        const text = b.with ? `${t(b.with.name, mode === 'both' ? 'ko' : mode)} 함께` : b.items === bonuses!.size ? '전부' : `${b.items}개`;
        return children.length ? [{ text, children }] : [];
      });
    return bonuses ? { own: rows(bonuses.own), whole: rows(bonuses.whole) } : { own: [], whole: [] };
  }

  /** 세트·유니크 옵션을 한 줄로 (데스크톱 전체 옵션 패널): "시전 속도 10, … · 다음 중 하나: 피해 +20~40% 증가 / …" */
  function uniqueSummary(u: UniqueItemRecord, mode: DisplayMode): string {
    const { fixed, picks } = uniqueSplitStats(catalog, u);
    const groups = picks.map((p) => tooltip.optionLines({ fixed: [], picks: [p] }, mode)[0]?.children);
    // 문구를 만들 수 없는 묶음(도적의 활)은 나누지 않고 그대로 이어 쓴다
    const rest = picks.filter((_, i) => !groups[i]).flat(2);
    const texts = groups.flatMap((g) => (g ? [`${PICK_ONE}: ${g.map((l) => l.text).join(' / ')}`] : []));
    return [formatStats([...fixed, ...rest], mode), ...texts].filter(Boolean).join(' · ');
  }

  return { modNames, statNames, formatStat, formatStats, formatMods, formatCondition, formatSockets, formatEthereal, formatDefense, ruleConditions, ruleHow, baseTier, familyLines, runewordView, uniqueOptions, markedOptions, setBonusRows, uniqueSummary };
}
