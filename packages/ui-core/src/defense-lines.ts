import {
  baseCanBeEthereal,
  baseDefenseRange,
  baseDefenseTable,
  runewordDefense,
  runewordMisfit,
  superiorDefenseRange,
  uniqueCanBeEthereal,
  uniqueDefense,
  upgradeSteps,
  type DisplayMode,
  type QuickGroup,
  type Rule,
} from '@jupjup/core';
import type { ItemBaseRecord, RunewordRecord, UniqueItemRecord } from '@jupjup/data';
import { copyName, range, t } from './format';
import type { CardHead } from './item-card';
import type { ItemParts } from './item-parts';
import type { CardBlock, CardLine, Section } from './layout';
import type { ScreenContext } from './screen-context';
import { AT_LEAST } from './tooltip';

/** 옵션이 붙기 전 베이스의 방어력 (방어력 화면과 같은 말). 규칙의 방어 조건 '방어력 867 이상'·'최종 방어' 와 구분 */
const BASE_DEFENSE = '베이스 방어력';

/** 감정 화면의 방어력: 카드 머리(베이스·업글·에테), 룬워드 완성 방어력, 최종 방어표 */
export function createDefenseLines({ catalog, mode, quick, fmt }: ScreenContext, { isEthereal, asksEthereal }: ItemParts) {
  /**
   * 카드 머리의 방어력. 세트·유니크 = 그 아이템의 표시 방어력, 그 밖에는 옵션이 붙기 전 값이라 '베이스 방어력' 으로 적는다.
   * 업글할 수 있거나(노멀·익셉셔널의 세트·유니크·레어) 규칙이 에테를 요구하는 세트·유니크면 원래·업글 × 보통·에테 표로. 종류로만 찾았거나 방어구가 아니면 없다.
   * inline = 표 없이 한 줄로 (표가 이미 있는 전체 비교). marked = 규칙의 방어·에테 기준을 표나 줄에 함께 적었는지 (세트·유니크)
   */
  function defenseHead(g: QuickGroup, unique?: UniqueItemRecord, rules: Rule[] = [], inline = false): Pick<CardHead, 'defense' | 'defenses'> & { marked?: true } {
    const needsEthereal = rules.length > 0 && rules.every((r) => r.target.ethereal);
    const base = unique ? catalog.base(unique.baseCode) : g.item.kind === 'base' && g.quality !== 'set' && g.quality !== 'unique' ? catalog.base(g.item.code) : undefined;
    if (!base?.armor) return {};
    const canEthereal = unique ? uniqueCanBeEthereal(catalog, unique) : baseCanBeEthereal(base);
    const steps = unique || g.quality === 'rare' ? upgradeSteps(catalog, base.code) : [];
    const tiers = [base, ...steps];
    const valueOf = (to: ItemBaseRecord, ethereal: boolean) => (unique ? uniqueDefense(catalog, unique, { ethereal, ...(to === base ? {} : { upgradedTo: to.code }) }) : baseDefenseRange(to, ethereal))!;
    /** 규칙의 방어 기준 중 이 칸(베이스 × 에테)에 해당하는 것 */
    const criteria = (to: ItemBaseRecord, ethereal: boolean): string => {
      const mins = !unique || inline ? [] : rules.flatMap(({ defense, target }) => (defense && !!target.ethereal === ethereal && (defense.upgraded ? tiers.at(-1) : base) === to ? [defense.min] : []));
      return mins.length ? ` (${[...new Set(mins)].sort((a, b) => a - b).map((x) => `${x}${AT_LEAST}`).join(' · ')})` : '';
    };
    const marked = unique ? { marked: true as const } : {};
    if (!inline && (steps.length || (unique && ((needsEthereal && canEthereal) || criteria(base, false).includes('·'))))) {
      const columns = canEthereal ? [false, true] : [false];
      // 단계마다 한 줄: "방어 39~47 · 에테 58~70" / "업글 미러드 부츠 59~68 · …" (사용자 2026-12-24: 표는 자리를 많이 차지한다)
      const line = (to: ItemBaseRecord): CardLine => {
        const label = to === base ? (unique ? '방어' : BASE_DEFENSE) : `업글 ${t(to.name, mode === 'both' ? 'ko' : mode)}`;
        const spans = columns.flatMap((ethereal) => {
          const d = valueOf(to, ethereal);
          const own = criteria(to, ethereal);
          const title = ethereal ? ` · ${fmt.formatEthereal('ko', true)}${unique && needsEthereal && to === base ? ' (필수)' : ''} ` : `${label} `;
          return [{ text: title, tone: 'hint' as const }, { text: `${range(d.min, d.max)}${own}`, tone: own ? ('name' as const) : ('text' as const) }];
        });
        return { text: spans.map((x) => x.text).join(''), tone: 'hint', spans, ...(to === base ? {} : { copy: copyName(to.name, mode) }) };
      };
      return { defenses: tiers.map(line), ...marked };
    }
    const ethereal = unique ? asksEthereal(unique) : quick.query.ethereal && canEthereal;
    const { defense } = defenseLine(valueOf(base, ethereal), unique ? '방어' : BASE_DEFENSE, ethereal);
    // 규칙이 에테를 요구하는 베이스: 보통 값 뒤에 에테 값도
    const extra = !unique && !ethereal && needsEthereal && canEthereal ? ` · ${defenseLine(valueOf(base, true), '', true).defense!.text}` : criteria(base, ethereal);
    return { defense: { ...defense!, text: `${defense!.text}${extra}` }, ...marked };
  }

  /** 룬워드를 이 베이스로 완성했을 때의 방어력 (베이스 방어력이 최소~최대일 때). superior = 상급 방상 % */
  function runewordRange(rw: RunewordRecord, base: ItemBaseRecord, ethereal: boolean, superior = 0): string {
    const opts = { ethereal, ...(superior ? { superior } : {}) };
    const top = runewordDefense(catalog, rw, base, opts)!;
    return range(runewordDefense(catalog, rw, base, { ...opts, baseDefense: top.baseRange.min })!.min, top.max);
  }

  /** 룬워드 + 베이스로 찾았을 때("수수 아칸") 룬워드 카드의 완성 방어력 표 */
  function runewordTable(rw: RunewordRecord): CardBlock | undefined {
    const bases = (quick.runewordBase ? quick.items : []).flatMap((i) => {
      const b = i.kind === 'base' ? catalog.base(i.code) : undefined;
      return b?.armor && !runewordMisfit(catalog, rw, b) ? [b] : [];
    });
    if (!bases.length) return undefined;
    const ethereal = bases.some(baseCanBeEthereal);
    const superior = superiorDefenseRange(catalog).max;
    const row = (label: string, b: ItemBaseRecord, sup = 0): CardLine[] => [
      { text: label, tone: 'hint' },
      { text: runewordRange(rw, b, false, sup), tone: 'text' },
      ...(ethereal ? [{ text: baseCanBeEthereal(b) ? runewordRange(rw, b, true, sup) : '', tone: 'text' as const }] : []),
    ];
    return { kind: 'table', head: ['완성 방어력', '보통', ...(ethereal ? [fmt.formatEthereal('ko', true)] : [])], rows: bases.flatMap((b) => [row(t(b.name, mode === 'both' ? 'ko' : mode), b), row(`상급 방상 ${superior}%`, b, superior)]) };
  }

  /** 룬워드 + 베이스로 찾았을 때 베이스 카드의 완성 방어력: "수수께끼 방어 1160~1299". 규칙이 상급 방상을 요구하면 그 값으로 */
  function completedDefense(g: QuickGroup, rules: Rule[]): string[] {
    const [rw, ...others] = quick.runewordBase?.runewords ?? [];
    const base = g.item.kind === 'base' ? catalog.base(g.item.code) : undefined;
    if (!rw || others.length || !base?.armor || runewordMisfit(catalog, rw, base)) return [];
    const superior = g.quality === 'superior' ? (rules[0]?.wanted.find((c) => c.stat === 'item_armor_percent')?.min ?? 0) : 0;
    const eth = isEthereal(g, rules);
    return [`${t(rw.name, mode === 'both' ? 'ko' : mode)} ${defenseText(runewordRange(rw, base, eth, superior), eth)}`];
  }

  function defenseText(value: string, ethereal: boolean, label = '방어', m = mode): string {
    const eth = ethereal ? fmt.formatEthereal(m, true) : '';
    return m === 'en' ? `${fmt.formatDefense(value, m)}${eth && ` (${eth})`}` : [eth, label, value].filter(Boolean).join(' ');
  }

  /** "방어 98~141", "에테 방어 147~211". 베이스 이름·레벨과 한 줄에 들어가게 짧게. 영어는 공식 문구 */
  function defenseLine(d: { min: number; max: number } | undefined, label: string, ethereal = false): { defense?: CardLine } {
    if (!d) return {};
    const text = (m: DisplayMode) => defenseText(range(d.min, d.max), ethereal, label, m);
    return { defense: { text: text(mode), tone: 'text', ...(mode === 'both' ? { full: text('en') } : {}) } };
  }

  /** 결과 묶음 없이 안내만 나올 때: 찾은 것이 방어구 베이스 하나면 그 방어력 */
  function onlyBaseDefense(): string[] {
    const [item, ...rest] = quick.items;
    const base = item?.kind === 'base' && !rest.length ? catalog.base(item.code) : undefined;
    const ethereal = quick.query.ethereal && !!base && baseCanBeEthereal(base);
    const { defense } = defenseLine(base && baseDefenseRange(base, ethereal), BASE_DEFENSE, ethereal);
    return defense ? [defense.text] : [];
  }

  /**
   * 최종 방어표: 방어 조건이 있는 규칙을 종류로 찾았을 때, 대상 베이스마다 조건을 모두 갖췄을 때의 최대 방어 (높은 순).
   * 기준 미달 베이스는 muted. 베이스 하나로 찾았으면 표 없이 조건 태그의 정확한 명칭("이 아이템 최대 N")으로 충분
   */
  function defenseSection(g: QuickGroup, rule?: Rule): Section | undefined {
    if (!rule?.defense || g.quality === 'set' || g.quality === 'unique' || g.item.kind !== 'type') return undefined;
    const table = baseDefenseTable(catalog, rule, { typeCode: g.item.code, quality: g.quality });
    if (table.length < 2) return undefined;
    const min = rule.defense.min;
    return {
      role: 'defense',
      title: '최종 방어',
      note: `조건을 모두 갖췄을 때 · 기준 ${min}${AT_LEAST}`,
      look: 'table',
      rows: table.map((x) => {
        const b = catalog.base(x.code);
        return { text: b ? t(b.name, mode) : x.code, value: String(x.defense), ...(x.defense < min ? { tone: 'muted' as const } : {}) };
      }),
    };
  }

  return { defenseHead, runewordTable, completedDefense, onlyBaseDefense, defenseSection };
}
export type DefenseLines = ReturnType<typeof createDefenseLines>;
