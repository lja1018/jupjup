import {
  baseCanBeEthereal,
  baseImages,
  conditionSources,
  possibleAffixes,
  requiredAffixColor,
  typeImages,
  typeLabel,
  uniqueAlwaysEthereal,
  uniqueCanBeEthereal,
  uniqueImages,
  type ItemImage,
  type QuickGroup,
  type Rule,
} from '@jupjup/core';
import type { ItemBaseRecord, UniqueItemRecord } from '@jupjup/data';
import { copyName, t } from './format';
import type { ConditionLine } from './condition-line';
import type { CardHead } from './item-card';
import type { Section } from './layout';
import type { ScreenContext } from './screen-context';
import { tooltipRow } from './tooltip';

/** 찾은 아이템 자체의 정보: 그림·에테 여부·대상 베이스, 세트·유니크의 이름 줄과 옵션 섹션 */
export function createItemParts({ catalog, mode, quick, fmt }: ScreenContext) {
  /**
   * 종류로 묶인 규칙들이 정한 베이스 이름 ("아마존 활" → 그랜드 메이트런 보우, 메이트리어컬 보우). 병기 모드에서도 한글만.
   * 베이스를 정하지 않은 규칙이 섞였거나 규칙마다 다르면 undefined — 합쳐 적으면 틀린 말이 된다
   */
  function targetBases(g: QuickGroup, targets: Rule[]): string[] | undefined {
    if (g.unique || g.item.kind !== 'type') return undefined;
    // 이름이 같은 종류(클로 h2h·h2h2)는 한 묶음으로 합쳐져 있다
    const sameName = (code: string) => code === g.item.code || (!!g.item.label.ko && typeLabel(catalog, code).ko === g.item.label.ko);
    const lists = targets.map((r) => (r.target.bases ?? []).flatMap((c) => catalog.base(c) ?? []).filter((b) => [...catalog.baseTypes(b)].some(sameName)));
    const key = (bases: ItemBaseRecord[]) => bases.map((b) => b.code).sort().join();
    const [first] = lists;
    if (!first?.length || lists.some((x) => key(x) !== key(first))) return undefined;
    return first.map((b) => t(b.name, mode === 'both' ? 'ko' : mode));
  }

  /** 베이스가 정해졌거나 베이스가 하나뿐인 종류(반지·부적 …)의 그림. "매직 단검"처럼 종류만 정해졌으면 없다. 매직은 필수 접사가 바꾸는 색으로 */
  function itemImages(g: QuickGroup, rule?: Rule): ItemImage[] {
    const find = (color?: string) => (g.item.kind === 'base' ? baseImages(catalog, g.item.code, color) : typeImages(catalog, g.item.code, color));
    if (g.quality !== 'magic' || !rule || !find().length) return find();
    const possible = possibleAffixes(catalog, { ...(g.item.kind === 'base' ? { baseCode: g.item.code } : { typeCode: g.item.code }), quality: g.quality });
    return find(requiredAffixColor(possible, rule.wanted));
  }

  /**
   * 매직 카드에서 옵션 옆에 쓰는 접사 이름. 다른 등급은 이름이 옵션과 상관없어서 없다.
   * 으뜸 수치가 정해졌으면 그 수치가 나오는 접사, 아니면 되는 접사 전부 — 셋부터는 범위로 ("준비성의~기민의").
   * 어느 직업·계열인지 정하지 않은 기술은 이름을 하나로 말할 수 없어 쓰지 않는다
   */
  function affixNames(g: QuickGroup): ((c: ConditionLine) => string | undefined) | undefined {
    if (g.quality !== 'magic') return undefined;
    const possible = possibleAffixes(catalog, { ...(g.item.kind === 'base' ? { baseCode: g.item.code } : { typeCode: g.item.code }), quality: g.quality });
    const shown = mode === 'both' ? 'ko' : mode;
    return ({ alts, slots = [], conditions, via, itemColor }) => {
      if (alts || !slots.length || !slots.every((s) => s === 'prefix' || s === 'suffix')) return undefined;
      // 접두 + 접미의 합("날카로운 + 폭행의")과 소켓은 판정이 찾은 이름 그대로
      if (!conditions || slots.length > 1) return via?.replaceAll(' + ', ', ');
      if (conditions.some((c) => c.param === undefined && (c.stat === 'item_addclassskills' || c.stat === 'item_addskill_tab'))) return undefined;
      const lists = conditions.map((c) =>
        conditionSources(possible, c).flatMap((s) => {
          if (s.kind !== 'affix' || s.plus || s.affix.affix.kind !== slots[0]) return [];
          const top = c.best === undefined || (c.max !== undefined ? s.stat.min <= c.best : s.stat.max >= c.best);
          return top ? [{ affix: s.affix.affix, size: Math.abs(c.max !== undefined ? s.stat.min : s.stat.max), exact: c.best !== undefined && Math.abs(c.max !== undefined ? s.stat.min : s.stat.max) === Math.abs(c.best) }] : [];
        }),
      );
      const all = lists[0]!.filter((x) => lists.every((l) => l.some((y) => y.affix.id === x.affix.id))).sort((a, b) => a.size - b.size || a.affix.level - b.affix.level);
      // 규칙의 으뜸보다 더 높은 접사(어레 76 → 강철의 132)가 있어도 으뜸이 딱 그 값인 접사로
      const names = [...new Set((all.some((x) => x.exact) ? all.filter((x) => x.exact) : all).map((x) => t(x.affix.name, shown)))];
      if (!names.length) return via;
      // 색이 바뀌는 접사는 줄이지 않고 모두 (사용자 2026-12-28)
      return names.length > 2 && !itemColor ? `${names[0]}~${names.at(-1)}` : names.join(', ');
    };
  }

  /** 그림을 에테로 보여 줄지: 늘 에테인 유니크, 검색어에 에테를 썼을 때, (세트·유니크가 아니면) 규칙이 에테를 요구할 때. 에테가 될 수 없는 것(반지, 파괴 불가 유니크 …)은 아니다 */
  function isEthereal(g: QuickGroup, rules: Rule[] = []): boolean {
    const base = g.item.kind === 'base' ? catalog.base(g.item.code) : undefined;
    return (!g.unique && rules.length > 0 && rules.every((r) => r.target.ethereal)) || (g.unique ? asksEthereal(g.unique) : quick.query.ethereal && !!base && baseCanBeEthereal(base));
  }

  /** 카드 머리: 세트·유니크 이름 → 베이스·(방어력)·요구 레벨 한 줄. 세트 이름은 쓰지 않는다 (사용자 2026-12-24) */
  function uniqueHead(u: UniqueItemRecord): CardHead {
    const base = catalog.base(u.baseCode)?.name;
    return {
      images: uniqueImages(catalog, u),
      names: [{ text: t(u.name, mode), copy: copyName(u.name, mode), tone: u.kind }],
      ...(base ? { base: { text: t(base, mode), copy: copyName(base, mode) } } : {}),
      level: u.levelReq,
    };
  }

  /** 검색어에 에테를 썼거나 늘 에테인 유니크인지. 규칙이 에테를 요구하는 것만으로는 아니다 — 보통 방어력을 알 수 없게 된다 (사용자 2026-12-24) */
  function asksEthereal(u: UniqueItemRecord): boolean {
    return uniqueAlwaysEthereal(u) || (quick.query.ethereal && uniqueCanBeEthereal(catalog, u));
  }

  function fixedSection(u: UniqueItemRecord): Section {
    return { role: 'fixed', title: '고정 옵션', note: `Lv${u.levelReq}`, look: 'tooltip', rows: fmt.uniqueOptions(u, mode).map(tooltipRow) };
  }

  /** 세트 보너스: 이 아이템에만 붙는 것 → 세트 전체 */
  function setBonusSections(u: UniqueItemRecord): Section[] {
    const { own, whole } = fmt.setBonusRows(u, mode);
    return [
      ...(own.length ? [{ role: 'setBonus' as const, title: '세트 보너스 (이 아이템)', look: 'inline' as const, rows: own }] : []),
      ...(whole.length ? [{ role: 'setBonus' as const, title: '세트 보너스 (전체)', rows: whole }] : []),
    ];
  }

  return { targetBases, itemImages, affixNames, isEthereal, uniqueHead, asksEthereal, fixedSection, setBonusSections };
}
export type ItemParts = ReturnType<typeof createItemParts>;
