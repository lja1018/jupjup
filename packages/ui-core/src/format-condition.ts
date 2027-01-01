import { ruleConditionColors, SHORT_LABELS, SKILL_PROC_LABELS, statLabel, type Catalog, type DisplayMode, type ModCondition, type Rule } from '@jupjup/core';
import type { StatFormatter } from './format-stats';
import { COLOR_LABEL, range, t } from './labels';
import { AT_LEAST, type ConditionValue, type Tooltip } from './tooltip';

/** 한글 카드에서도 이름 + 수치가 아니라 게임 문구 그대로 쓰는 옵션 (사용자 2026-12-28: '피해 감소 25' 가 아니라 정식 명칭 '피해 25 감소') */
const GAME_PHRASE = new Set(['normal_damage_reduction']);

/** 규칙 조건 하나의 문구: 화면용(은어)·정확한 명칭·게임 문구, 에테·소켓·방어 */
export function createConditionFormatter(catalog: Catalog, tooltip: Tooltip, { poisonValue }: StatFormatter) {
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
    // 저항 몇 줄: 합계 대신 한 줄의 수치로 "단일레지 30 3줄", 수치 무관이면 "레지 3줄" (사용자 2027-01-01)
    if (resSum && c.sumStats!.length === 4 && c.sumMinCount) {
      const each = c.best !== undefined ? c.best / c.sumMinCount : undefined;
      if (anyValue && top === undefined) return `레지 ${c.sumMinCount}줄`;
      if (perfect && Number.isInteger(each)) return `단일레지 ${each} ${c.sumMinCount}줄`;
    }
    // 이름 뒤에 수치를 붙이지 않고 게임의 정식 문구대로: "피해 25 감소"
    const official = (lang: 'ko' | 'en') => tooltip.conditionText({ stat: c.stat, value: officialValue(c, short)! }, lang);
    const phrase = v && !c.sumStats && GAME_PHRASE.has(c.stat) ? t({ ko: official('ko'), en: official('en') }, mode) : undefined;
    return `${phrase !== undefined ? `${phrase}${perfect && !short ? ' (으뜸)' : ''}` : `${name}${v ? ` ${v}` : ''}`}${c.sumMinCount ? ` (${c.sumMinCount}줄${AT_LEAST})` : ''}${c.chance !== undefined ? ` (${c.chance}%+)` : ''}${colorNote(c, colors)}${tail}${
      c.excludeParams ? ` (${c.excludeParams.map((x) => t(statLabel(catalog, c.stat, x), mode)).join(', ')} 제외)` : ''
    }`.trim();
  }

  return { colorsOf, affixShares, isAnyValue, anyValueBest, officialValue, scoreParts, gameCondition, formatCondition, formatSockets, formatEthereal, formatDefense };
}
export type ConditionFormatter = ReturnType<typeof createConditionFormatter>;
