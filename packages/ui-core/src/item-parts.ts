import {
  baseCanBeEthereal,
  baseImages,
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

  return { targetBases, itemImages, isEthereal, uniqueHead, asksEthereal, fixedSection, setBonusSections };
}
export type ItemParts = ReturnType<typeof createItemParts>;
