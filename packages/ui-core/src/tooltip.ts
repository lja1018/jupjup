import type { Catalog, DisplayMode, LocalizedText, SplitStats, StatRange } from '@jupjup/core';
import { CLASS_SKILL_KEYS, officialName, officialStatLabel, optionName, perLevelValue, SHORT_LABELS, STAT_TEXT_KEYS, statLabel, trimProcTemplate } from '@jupjup/core';
import type { Row, Span } from './layout';

/**
 * 고정 옵션 아이템(세트·유니크·룬워드) 옵션 → 게임 툴팁 문구.
 * 문구는 게임 템플릿(stats.json desc = item-modifiers, strings.json)에 값을 넣어 만든다.
 * 굴림 범위가 있는 값(min ≠ max)은 'variable' 조각으로 — 플러그인이 진하게·색으로 그린다.
 *
 * 게임 툴팁 규칙 (ItemStatCost descfunc/descpriority):
 * - 줄 순서 = descpriority 내림차순
 * - 최소·최대 피해 / 원소 피해 / 피해 % / 네 저항 / 네 능력치는 한 줄로 묶음
 * - 문구가 없는 스탯(최대 내구도, 투척 피해, 냉기·독 지속시간 단독 등)은 툴팁에 안 나옴
 */

export interface TooltipLine {
  /** 화면 문구 조각 (mode 언어) */
  spans: Span[];
  /** 조각을 이은 문구 */
  text: string;
  /** both 모드: 영문 문구 (툴팁용) */
  full?: string;
  /** 값을 뺀 정식 옵션명 (복사용). 옵션이 아닌 줄("다음 중 하나")은 없음 */
  name?: string;
  /** 무작위 옵션의 후보를 은어로 짧게 ("달려 5~10"). 은어가 없으면 없음 */
  brief?: Span[];
  /** 무작위 옵션의 후보 줄 ("다음 중 하나" 아래) */
  children?: TooltipLine[];
}

/** 툴팁 한 줄 → Row (both 모드의 영문 문구는 full) */
export const tooltipRow = (l: TooltipLine): Row => ({
  text: l.text,
  spans: l.spans,
  ...(l.name ? { copy: l.name } : {}),
  ...(l.full ? { full: l.full } : {}),
  ...(l.brief ? { brief: l.brief } : {}),
  ...(l.children ? { children: l.children.map(tooltipRow) } : {}),
});

/** 무작위 옵션 묶음의 제목 (사용자 2026-12-13) */
export const PICK_ONE = '다음 중 하나';

/** 한쪽만 정해진 값 (규칙 조건용): min = "20+", max = "≤-15" */
type Open = 'min' | 'max';
type Arg =
  | { kind: 'num'; min: number; max: number; open?: Open }
  | { kind: 'text'; text: LocalizedText }
  | { kind: 'perlevel'; min: number; max: number; open?: Open };
type StatValue = StatRange & { open?: Open };

/** 규칙 조건 하나의 값 → 공식 문구. 값이 없으면(수치 무관) 이름만 */
export interface ConditionValue {
  stat: string;
  param?: string | number;
  chance?: number;
  value?: { min: number; max: number; open?: Open };
}

interface Line {
  priority: number;
  template: LocalizedText;
  args: Arg[];
  /** 정식 옵션명 (없으면 template 에서) */
  name?: LocalizedText;
}

/** "+150~190" / "15~20" / "-30~-20" */
function numText(min: number, max: number, plus: boolean): string {
  const sign = (v: number) => (plus && v >= 0 ? `+${v}` : `${v}`);
  return min === max ? sign(min) : `${sign(min)}~${max}`;
}

/** '이상' 표시 ("3↑"). 조건 사이를 잇는 " + " 와 헷갈리지 않게 + 대신 ↑ (사용자 2026-12-24) */
export const AT_LEAST = '↑';
const openText = (v: string | number, open: Open, suffix: string) => (open === 'min' ? `${v}${suffix}${AT_LEAST}` : `≤${v}${suffix}`);

/** 레벨당 값 표시 (소수 셋째 자리까지) */
export const perLevelText = (min: number, max: number) => {
  const r = (v: number) => String(Math.round(v * 1000) / 1000);
  return min === max ? r(max) : `${r(min)}~${r(max)}`;
};

/** 템플릿에 값 넣기: %d %+d %i %s %0 %1 … / %% */
export function fillTemplate(template: string, args: Arg[], lang: 'ko' | 'en'): Span[] {
  const out: Span[] = [];
  const push = (text: string, variable = false) => {
    if (!text) return;
    const last = out[out.length - 1];
    // 템플릿에 박힌 부호도 값과 한 조각 ("적의 번개 저항 -%d%%" → "-15~20%")
    if (variable && last && !last.tone && last.text.endsWith('-')) {
      last.text = last.text.slice(0, -1);
      text = `-${text}`;
    }
    if (last && !variable && !last.tone) last.text += text;
    else out.push(variable ? { text, tone: 'variable' } : { text });
  };
  const re = /%(\+?)([dis])|%(\d)|%%/g;
  let at = 0;
  let next = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(template))) {
    push(template.slice(at, m.index));
    at = re.lastIndex;
    if (m[0] === '%%') {
      push('%');
      continue;
    }
    const arg = m[3] !== undefined ? args[Number(m[3])] : args[next++];
    if (!arg) continue;
    if (arg.kind === 'text') {
      push(arg.text[lang]);
      continue;
    }
    // 값 바로 뒤의 %% 는 값과 한 조각 ("150~190%")
    let suffix = '';
    if (template.startsWith('%%', at)) {
      suffix = '%';
      at += 2;
      re.lastIndex = at;
    }
    if (arg.kind === 'perlevel') {
      const v = perLevelText(arg.min, arg.max);
      // 강조는 수치만 ("레벨당" 은 보통 글자)
      if (lang === 'ko') push('레벨당 ');
      push(arg.open ? openText(v, arg.open, suffix) : `${v}${suffix}`, arg.min !== arg.max);
      if (lang === 'en') push(' per level');
      continue;
    }
    if (arg.open && lang === 'ko') {
      push(`${numText(arg.min, arg.max, m[1] === '+')}${suffix}${arg.open === 'min' ? AT_LEAST : ' 이하'}`);
      continue;
    }
    if (arg.open) {
      // 템플릿에 박힌 "+" 는 "3+" 와 겹치므로 뺀다 ("+%d to Warlock Skills" → "3+ to Warlock Skills")
      const prev = out[out.length - 1];
      if (prev) prev.text = prev.text.replace(/\+$/, '');
      push(openText(arg.min, arg.open, suffix));
      continue;
    }
    push(`${numText(arg.min, arg.max, m[1] === '+')}${suffix}`, arg.min !== arg.max);
  }
  push(template.slice(at));
  // 템플릿 앞뒤 공백·줄바꿈 정리
  const first = out[0];
  if (first) first.text = first.text.replace(/^\s+/, '');
  const last = out[out.length - 1];
  if (last) last.text = last.text.replace(/\s+$/, '');
  return out.filter((s) => s.text);
}

/** 기술 레벨을 올리는 스탯 (- 옵션이 없다) */
const SKILL_LEVEL_STATS = new Set(['item_addclassskills', 'item_addskill_tab', 'item_allskills', 'item_elemskill', 'item_singleskill', 'item_nonclassskill']);

/**
 * 기술 레벨의 한글 문구는 '레벨'·+ 없이 이름 뒤에 수치만: "암살자 기술 2", "순간이동 1" (사용자 2026-12-25). 영어는 공식 문구 그대로.
 * 복사하는 이름은 원래 문구에서
 */
function skillLevelLine(l: Line): Line {
  // 게임 문구에 부호가 두 가지로 적혀 있다: "%+d", "+%d" (악마술사)
  const plain = l.template.ko.replace(/%\+d|\+%d/, '%d').replace(/ 레벨 %d/, ' %d');
  // "%d %s %s" 처럼 수치가 앞이면 이름 뒤로 (자리 번호로 바꿔 인자 순서는 그대로)
  const ko = plain.startsWith('%d')
    ? plain.replace(/^%d\s*/, '').replace('%s 기술', '%1 기술 %0').replace(/^%s/, '%1 %0').replace('%s', '%2')
    : plain;
  return { ...l, name: l.name ?? optionName(l.template), template: { ...l.template, ko } };
}

/** 클래스 코드 → "(아마존 전용)" 문자열 키 */
const CLASS_ONLY_KEYS: Record<string, string> = {
  ama: 'AmaOnly', sor: 'SorOnly', nec: 'NecOnly', pal: 'PalOnly', bar: 'BarOnly', dru: 'DruOnly', ass: 'AssOnly', war: 'WarOnly',
};

/** 클래스 코드 → 직업 이름 문자열 키 */
const CLASS_NAME_KEYS: Record<string, string> = {
  ama: 'amazo', sor: 'sorce', nec: 'necro', pal: 'palad', bar: 'barbh', dru: 'druid', ass: 'assas', war: 'warlo',
};

/** 원소 피해 묶음: 최소·최대 스탯 → 범위 문구 / 같은 값 문구 */
const ELEMENT_DAMAGE: { min: string; max: string; range: string; single: string; drop?: string }[] = [
  { min: 'firemindam', max: 'firemaxdam', range: 'strModFireDamageRange', single: 'strModFireDamage' },
  { min: 'lightmindam', max: 'lightmaxdam', range: 'strModLightningDamageRange', single: 'strModLightningDamage' },
  { min: 'magicmindam', max: 'magicmaxdam', range: 'strModMagicDamageRange', single: 'strModMagicDamage' },
  { min: 'coldmindam', max: 'coldmaxdam', range: 'strModColdDamageRange', single: 'strModColdDamage', drop: 'coldlength' },
];

const RESISTS = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
const ATTRIBUTES = ['strength', 'energy', 'dexterity', 'vitality'];

export function createTooltip(catalog: Catalog) {
  const skillOf = (param: StatRange['param']) => {
    if (param === undefined) return undefined;
    if (typeof param === 'number' || /^\d+$/.test(param)) return catalog.skill(Number(param));
    return catalog.skillByName(param);
  };
  const str = (key: string): LocalizedText | undefined => catalog.text(key);
  const skillName = (param: StatRange['param']): LocalizedText => skillOf(param)?.name ?? { ko: String(param ?? '?'), en: String(param ?? '?') };
  const classOnly = (code?: string): LocalizedText => (code && str(CLASS_ONLY_KEYS[code] ?? '')) || { ko: '', en: '' };
  const num = (s: { min: number; max: number; open?: Open }): Arg => ({ kind: 'num', min: s.min, max: s.max, ...(s.open ? { open: s.open } : {}) });
  const priority = (stat: string) => catalog.stat(stat)?.descPriority ?? 0;

  /** 무작위 기술: "무작위 직업의 기술 3" (지옥불 횃불) / "무작위 원소술사 기술 3 (원소술사 전용)" (오르무스의 장포) */
  function randomLine(s: StatValue, random: NonNullable<StatRange['random']>, p: number): Line | undefined {
    if (s.stat === 'item_addclassskills') {
      const template = str('ChronicleRandomClassSkillLevel');
      return template && { priority: p, template, args: [num(s)] };
    }
    const code = catalog.skill(random.from)?.classCode;
    const template = str('ChronicleItemModifierClassSkillRandom');
    const name = code && str(CLASS_NAME_KEYS[code] ?? '');
    return template && name ? { priority: p, template, args: [num(s), { kind: 'text', text: name }, { kind: 'text', text: classOnly(code) }] } : undefined;
  }

  /** 스탯 하나 → 줄 (문구가 없으면 undefined) */
  function statLine(s: StatValue): Line | undefined {
    const line = gameLine(s);
    return line && SKILL_LEVEL_STATS.has(s.stat) ? skillLevelLine(line) : line;
  }

  /** 게임 템플릿 그대로의 줄 */
  function gameLine(s: StatValue): Line | undefined {
    const rec = catalog.stat(s.stat);
    const desc = rec?.desc;
    const p = rec?.descPriority ?? 0;
    if (s.random) return randomLine(s, s.random, p);
    // 스킬 옵션인데 스킬이 없으면 (속성 묶음 일부) 문구를 만들 수 없음
    if ([15, 16, 24, 27, 28].includes(rec?.descFunc ?? 0) && s.param === undefined) return undefined;
    switch (rec?.descFunc) {
      case 13: {
        const idx = Number(s.param);
        const key = CLASS_SKILL_KEYS[idx];
        const template = (key && str(key)) || (() => {
          const l = statLabel(catalog, s.stat, s.param);
          return { ko: `${l.ko} 레벨 %+d`, en: `%+d to ${l.en} Levels` };
        })();
        return { priority: p, template, args: [num(s)] };
      }
      case 14: {
        const tab = (catalog.data.skillTabs ?? []).find((t) => t.param === Number(s.param));
        if (!tab) break;
        const only = classOnly(tab.classCode);
        return { priority: p, template: { ko: `${tab.name.ko} %+d ${only.ko}`, en: `%+d to ${tab.name.en} ${only.en}` }, args: [num(s)] };
      }
      case 15: // 발동: 확률, 레벨, 스킬
        if (!desc?.pos) break;
        return { priority: p, template: desc.pos, args: [num({ min: s.chance ?? 0, max: s.chance ?? 0 }), num(s), { kind: 'text', text: skillName(s.param) }] };
      case 16: // 오라: 레벨, 스킬
        if (!desc?.pos) break;
        return { priority: p, template: desc.pos, args: [num(s), { kind: 'text', text: skillName(s.param) }] };
      case 24: // 충전: 레벨, 스킬, 충전 수
        if (!desc?.pos) break;
        return {
          priority: p,
          template: desc.pos,
          args: [num(s), { kind: 'text', text: skillName(s.param) }, num({ min: s.charges ?? 0, max: s.charges ?? 0 }), num({ min: s.charges ?? 0, max: s.charges ?? 0 })],
        };
      case 27: // 개별 기술: 값, 스킬, (클래스 전용)
        if (!desc?.pos) break;
        return { priority: p, template: desc.pos, args: [num(s), { kind: 'text', text: skillName(s.param) }, { kind: 'text', text: classOnly(skillOf(s.param)?.classCode) }] };
      case 28: // 클래스 무관 기술: 값, 스킬
        if (!desc?.pos) break;
        return { priority: p, template: desc.pos, args: [num(s), { kind: 'text', text: skillName(s.param) }] };
      case 23: // 처치 시 확률로 괴물 소생 — 괴물 이름 데이터 없음
        if (!desc?.pos) break;
        return { priority: p, template: desc.pos, args: [num(s), { kind: 'text', text: { ko: '괴물', en: 'Monster' } }] };
      case 11: {
        // 내구도 회복: 100 / 값 초마다 1
        const t = str('ModStre9u');
        if (!t) break;
        const sec = (v: number) => Math.max(1, Math.round(100 / v));
        return { priority: p, template: t, args: [num({ min: 1, max: 1 }), num({ min: sec(s.max), max: sec(s.min), ...(s.open ? { open: s.open === 'min' ? 'max' : 'min' } : {}) })] };
      }
      case 5: // 값 × 100 / 128 %
        if (!desc?.pos) break;
        return { priority: p, template: desc.pos, args: [num({ ...s, min: Math.round((s.min * 100) / 128), max: Math.round((s.max * 100) / 128) })] };
      case 12: // 값 없는 문구 뒤에 값 (빙결 +3)
        if (!desc?.pos) break;
        return { priority: p, template: { ko: `${desc.pos.ko} %+d`, en: `${desc.pos.en} %+d` }, args: [num(s)] };
    }
    if (!desc?.pos) return undefined;
    const neg = s.max < 0 && desc.neg ? desc.neg : desc.pos;
    // 레벨 비례 스탯: "(캐릭터 레벨에 비례)" 대신 "레벨당 3.75"
    const perMin = perLevelValue(catalog, s.stat, s.min);
    const perMax = perLevelValue(catalog, s.stat, s.max);
    if (perMin !== undefined && perMax !== undefined) return { priority: p, template: neg, args: [{ kind: 'perlevel', min: perMin, max: perMax, ...(s.open ? { open: s.open } : {}) }] };
    const template = desc.str2 ? { ko: `${neg.ko} ${desc.str2.ko}`, en: `${neg.en} ${desc.str2.en}` } : neg;
    // 음수 문구가 방향을 말로 쓰는 스탯("받는 물리 피해 %d%% 증가")은 부호를 빼야 뜻이 뒤집히지 않는다
    const worded = rec?.descFunc === 29 && neg === desc.neg && !s.open;
    return { priority: p, template, args: [num(worded ? { min: -s.max, max: -s.min } : s)] };
  }

  const langText = (template: LocalizedText, args: Arg[], lang: 'ko' | 'en') => fillTemplate(template[lang], args, lang).map((s) => s.text).join('').replace(/\s+/g, ' ').trim();

  /**
   * 규칙 조건 → 공식 문구: "+30% Faster Cast Rate", "Fire Resist 20%+", "8% Chance to cast Chain Lightning on attack" /
   * "시전 속도 +10%", "적중당 마나 4%↑ 훔침", "공격 시 8% 확률로 연쇄 번개 시전"
   */
  function conditionText(c: ConditionValue, lang: 'ko' | 'en'): string {
    const { value } = c;
    const desc = catalog.stat(c.stat)?.desc;
    const descFunc = catalog.stat(c.stat)?.descFunc;
    const skill: Arg = { kind: 'text', text: skillName(c.param) };
    if (desc?.pos && c.param !== undefined && descFunc === 15) {
      const omit = { chance: c.chance === undefined, level: !value };
      return langText({ ko: trimProcTemplate(desc.pos.ko, omit), en: trimProcTemplate(desc.pos.en, omit) }, [...(c.chance !== undefined ? [num({ min: c.chance, max: c.chance })] : []), ...(value ? [num(value)] : []), skill], lang);
    }
    // 충전: 규칙은 충전 수를 정하지 않는다
    if (desc?.pos && c.param !== undefined && descFunc === 24 && value) return langText({ ko: desc.pos.ko.replace(/\s*\(.*$/, ''), en: trimProcTemplate(desc.pos.en, {}) }, [num(value), skill], lang);
    const name = statLabel(catalog, c.stat, c.param)[lang] || statLabel(catalog, c.stat, c.param).ko;
    if (!value) return name;
    const own = str(STAT_TEXT_KEYS[c.stat] ?? '');
    const line = own ? { template: own, args: [num(value)] } : statLine({ stat: c.stat, ...(c.param !== undefined ? { param: c.param } : {}), ...value });
    if (line) return langText(line.template, line.args, lang);
    if (lang === 'ko' && value.open) return `${name} ${value.min}${value.open === 'min' ? AT_LEAST : ' 이하'}`;
    return `${name} ${value.open ? openText(value.min, value.open, '') : numText(value.min, value.max, false)}`;
  }

  /** 네 저항이 같은 값일 때의 공식 문구: "All Resistances +15" / "모든 저항 +15" */
  function allResistancesText(value: ConditionValue['value'], lang: 'ko' | 'en'): string | undefined {
    const template = catalog.stat(RESISTS[0]!)?.group?.pos;
    if (!template) return undefined;
    return value ? langText(template, [num(value)], lang) : officialName(template[lang]);
  }

  /** 소켓 수: "Socketed (4~5)". 노솟도 되면 0 을 함께: "Socketed (0/4~5)" */
  const socketsEn = (count: string) => (str('Socketable')?.en ?? 'Socketed (%i)').replace('%i', count);
  /** 최종 방어: "Defense: 867+" */
  const defenseEn = (value: string) => (str('ItemStats1h')?.en ?? 'Defense: %d').replace('%d', value);
  const etherealEn = () => str('strethereal')?.en ?? 'Ethereal';

  /** 옵션 목록 → 게임 툴팁 줄 (묶음·정렬·숨김 적용) */
  const lines = (input: StatRange[], mode: DisplayMode): TooltipLine[] => toLines(input).map((l) => render(l, mode));

  /**
   * 고정 옵션 줄 + 무작위 묶음마다 "다음 중 하나" 줄 (후보는 children). 문구를 만들 수 있는 후보가 없으면 묶음을 숨긴다.
   * 묶음 자리도 게임 순서(descpriority)대로 — 후보 중 가장 높은 값 기준 (사용자 2026-12-13)
   */
  function optionLines({ fixed, picks }: SplitStats, mode: DisplayMode): TooltipLine[] {
    const rows = toLines(fixed).map((l) => ({ priority: l.priority, line: render(l, mode) }));
    for (const candidates of picks) {
      const { priority, children } = pickLines(candidates, mode);
      if (children.length) rows.push({ priority, line: { spans: [{ text: PICK_ONE }], text: PICK_ONE, children } });
    }
    return rows.sort((a, b) => b.priority - a.priority).map((r) => r.line);
  }

  /** 무작위 묶음의 후보 → 후보마다 한 줄. 합치면 동시에 붙는 것처럼 읽혀서 나눠 둔다 (사용자 2026-12-13) */
  function pickLines(candidates: StatRange[][], mode: DisplayMode): { priority: number; children: TooltipLine[] } {
    // 후보끼리는 함께 붙지 않으므로 스탯을 모으지 않고 후보마다 따로 줄을 만든다
    const sorted = candidates
      .map((stats) => ({ stats, ls: toLines(stats) }))
      .filter(({ ls }) => ls.length)
      .sort((a, b) => b.ls[0]!.priority - a.ls[0]!.priority);
    return {
      priority: sorted[0]?.ls[0]?.priority ?? 0,
      children: sorted.map(({ stats, ls }) => {
        const brief = mode === 'en' ? undefined : briefSpans(stats);
        return { ...joinLines(ls.map((l) => render(l, mode))), ...(brief ? { brief } : {}) };
      }),
    };
  }

  /** 후보 → "달려 5~10". 피해 % 는 최소·최대 두 스탯이 한 옵션 */
  function briefSpans(stats: StatRange[]): Span[] | undefined {
    const s = stats.length === 1 ? stats[0]! : stats.length === 2 ? stats.find((x) => x.stat === 'item_maxdamage_percent') : undefined;
    const label = s && s.param === undefined ? SHORT_LABELS[s.stat] : undefined;
    if (!s || !label) return undefined;
    return [{ text: `${label} ` }, { text: numText(s.min, s.max, false), ...(s.min !== s.max ? { tone: 'variable' as const } : {}) }];
  }

  /** 후보 하나에 함께 붙는 옵션이 여러 줄이면 쉼표로 이어 한 줄 */
  function joinLines(ls: TooltipLine[]): TooltipLine {
    if (ls.length === 1) return ls[0]!;
    const full = ls.some((l) => l.full) ? ls.map((l) => l.full ?? l.text).join(', ') : undefined;
    return {
      spans: ls.flatMap((l, i) => (i ? [{ text: ', ' }, ...l.spans] : l.spans)),
      text: ls.map((l) => l.text).join(', '),
      name: ls.map((l) => l.name).join(', '),
      ...(full ? { full } : {}),
    };
  }

  function render(l: Line, mode: DisplayMode): TooltipLine {
    const lang = mode === 'en' ? 'en' : 'ko';
    const spans = fillTemplate(l.template[lang], l.args, lang);
    const text = spans.map((s) => s.text).join('');
    const name = (l.name ?? optionName(l.template))[lang];
    if (mode !== 'both') return { spans, text, name };
    const full = fillTemplate(l.template.en, l.args, 'en').map((s) => s.text).join('');
    return { spans, text, name, ...(full && full !== text ? { full } : {}) };
  }

  function toLines(input: StatRange[]): Line[] {
    // 같은 스탯(같은 param)은 합산 — 발동·충전은 따로
    const stats: StatRange[] = [];
    for (const s of input) {
      const same = s.chance === undefined && s.charges === undefined
        ? stats.find((x) => x.stat === s.stat && String(x.param) === String(s.param) && x.chance === undefined && x.charges === undefined)
        : undefined;
      if (same) {
        same.min += s.min;
        same.max += s.max;
      } else stats.push({ ...s });
    }
    const take = (stat: string) => {
      const i = stats.findIndex((x) => x.stat === stat);
      return i < 0 ? undefined : stats.splice(i, 1)[0];
    };
    const has = (stat: string) => stats.find((x) => x.stat === stat);
    const sameRange = (a?: StatRange, b?: StatRange) => !!a && !!b && a.min === b.min && a.max === b.max;
    const out: Line[] = [];
    const add = (key: string, prio: number, args: Arg[]) => {
      const template = str(key);
      if (template) out.push({ priority: prio, template, args });
    };

    // 피해 % (최대·최소 같으면 "피해 +X% 증가")
    if (sameRange(has('item_maxdamage_percent'), has('item_mindamage_percent'))) {
      const s = take('item_maxdamage_percent')!;
      take('item_mindamage_percent');
      add('strModEnhancedDamage', priority('item_maxdamage_percent'), [num(s)]);
    }
    // 최소·최대 피해: 보조(양손)·투척 피해는 같은 값이 함께 붙으므로 주 피해 하나만
    for (const [pri, sec] of [['mindamage', 'secondary_mindamage'], ['maxdamage', 'secondary_maxdamage']] as const) {
      const s2 = take(sec);
      if (!has(pri) && s2) stats.push({ ...s2, stat: pri });
    }
    take('item_throw_mindamage');
    take('item_throw_maxdamage');
    if (has('mindamage') && has('maxdamage')) {
      const lo = take('mindamage')!;
      const hi = take('maxdamage')!;
      if (lo.min === lo.max && hi.min === hi.max && lo.max === hi.max) add('strModMinDamage', priority('maxdamage'), [num(lo)]);
      else add('strModMinDamageRange', priority('maxdamage'), [num(lo), num(hi)]);
    }
    // 원소 피해
    for (const e of ELEMENT_DAMAGE) {
      if (e.drop) take(e.drop);
      if (!has(e.min) || !has(e.max)) continue;
      const lo = take(e.min)!;
      const hi = take(e.max)!;
      if (lo.min === lo.max && hi.min === hi.max && lo.max === hi.max) add(e.single, priority(e.max), [num(lo)]);
      else add(e.range, priority(e.max), [num(lo), num(hi)]);
    }
    // 독 피해: 내부값 × 지속 프레임 / 256, 지속 = 프레임 / 25 초
    const plen = take('poisonlength');
    if (has('poisonmaxdam') && plen && plen.max > 0) {
      const lo = take('poisonmindam') ?? has('poisonmaxdam')!;
      const hi = take('poisonmaxdam')!;
      const shown = (v: number) => Math.round((v * plen.max) / 256);
      const sec = Math.round(plen.max / 25);
      const a = num({ min: shown(lo.min), max: shown(lo.max) });
      const b = num({ min: shown(hi.min), max: shown(hi.max) });
      if (lo.min === lo.max && hi.min === hi.max && lo.max === hi.max) add('strModPoisonDamage', priority('poisonmaxdam'), [a, num({ min: sec, max: sec })]);
      else add('strModPoisonDamageRange', priority('poisonmaxdam'), [a, b, num({ min: sec, max: sec })]);
    }
    // 네 저항 / 네 능력치가 같으면 한 줄 (스탯 묶음 문구)
    for (const group of [RESISTS, ATTRIBUTES]) {
      const ss = group.map(has);
      if (!ss.every((s) => sameRange(s, ss[0]))) continue;
      const head = catalog.stat(group[0]!)?.group?.pos;
      if (!head) continue;
      group.forEach(take);
      out.push({ priority: Math.max(...group.map(priority)), template: head, args: [num(ss[0]!)] });
    }
    const sockets = take('item_numsockets');
    for (const s of stats) {
      const l = statLine(s);
      if (l) out.push(s.random ? l : { ...l, name: officialStatLabel(catalog, s.stat, s.param) });
    }
    // 정렬: descpriority 내림차순 (같으면 원래 순서). 소켓은 게임처럼 맨 끝
    const sorted = out.map((l, i) => [l, i] as const).sort((a, b) => b[0].priority - a[0].priority || a[1] - b[1]).map(([l]) => l);
    const sock = str('Socketable');
    if (sockets && sock) sorted.push({ priority: -1, template: sock, args: [num(sockets)] });

    return sorted;
  }

  /** 네 저항 묶음의 정식 이름: "모든 저항" / "All Resistances" */
  const allResistancesName = () => {
    const template = catalog.stat(RESISTS[0]!)?.group?.pos;
    return template && optionName(template);
  };
  const plainName = (key: string, fallback: LocalizedText): LocalizedText => {
    const x = str(key) ?? fallback;
    const cut = (v: string) => v.replace(/\s*\(.*\)$/, '').replace(/:.*$/, '');
    return { ko: cut(x.ko), en: cut(x.en) };
  };
  /** 옵션이 아닌 조건의 정식 이름: 홈 있음·무형·방어력 */
  const socketsName = () => plainName('Socketable', { ko: '홈 있음', en: 'Socketed' });
  const etherealName = () => plainName('strethereal', { ko: '무형', en: 'Ethereal' });
  /** 에테 게임 문구: "무형 (수리 불가능)" */
  const etherealText = () => str('strethereal') ?? { ko: '무형', en: 'Ethereal' };
  const defenseName = () => plainName('ItemStats1h', { ko: '방어력', en: 'Defense' });

  return { lines, optionLines, conditionText, allResistancesText, socketsEn, defenseEn, etherealEn, allResistancesName, socketsName, etherealName, etherealText, defenseName };
}
export type Tooltip = ReturnType<typeof createTooltip>;
