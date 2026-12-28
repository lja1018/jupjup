import type { DisplayMode, HitFamily } from '@jupjup/core';
import type { ConditionLine } from './format';
import type { CardSource } from './item-card';
import { comboFamilies, looseCombos, sameUse, useOf } from './same-use';
import type { ScreenContext } from './screen-context';
import { contains } from './slot-table';

/** 용도 이름의 조각: "인내·명굴", "PK 트랩씬 · 혼돈" */
export const USE_WORDS = /\s*·\s*/;

/** 카드 하나로 보일 묶음과 그 안의 다른 용도. equal = 필수까지 같은 용도 */
export interface NestedCard {
  units: HitFamily[][];
  nested: { fs: HitFamily[]; equal: boolean; bases?: string }[];
  /** 이 카드와 다른 용도들의 원래 자리 (비교표는 합치기 전 순서 그대로) */
  order: number[];
}

/** 규칙 묶음끼리 합치기: 조건 하나만 다른 것은 'A 또는 B' 로, 용도가 같은 것은 카드 한 장으로 */
export function createRuleGroups({ mode, fmt }: ScreenContext) {
  /**
   * 조건 하나만 다르고 용도·선호·메모가 같은 묶음끼리 (규칙이 접두마다 따로 적힌 것: 전투 기술 3 / 팔라딘 기술 2 + 천상의 주먹 3).
   * 따로 두면 목록·카드·비교표에 같은 내용이 두 번씩 나와서 한 묶음으로 보이고, 다른 조건은 "A 또는 B" 하나로 쓴다 (사용자 2026-12-24)
   */
  function mergeFamilies(families: HitFamily[]): HitFamily[][] {
    const groups: { fs: HitFamily[]; at?: number }[] = [];
    for (const f of families.flatMap(splitPrefixes)) {
      const target = groups.find((x) => {
        const at = differingAt(x.fs[0]!, f);
        return at !== undefined && (x.at === undefined || x.at === at);
      });
      if (target) {
        target.at = differingAt(target.fs[0]!, f);
        target.fs.push(f);
      } else groups.push({ fs: [f] });
    }
    return groups.map((x) => x.fs);
  }

  /**
   * 선호가 없는 규칙은 공통 조건으로 먼저 묶여(groupHits) 규칙마다 다른 접두가 '다음 중 하나' 의 후보가 된다.
   * 접두만 다르면 선호가 있는 규칙과 똑같이 "A 또는 B" 로 보이게 규칙 하나씩으로 되돌린다 (매직 물리드루 뚜껑, 사용자 2026-12-28).
   * 용도 이름이 없으면 그대로 — 제목이 접두를 늘어놓은 긴 줄이 된다 (매직 목걸이 패캐 10)
   */
  function splitPrefixes(f: HitFamily): HitFamily[] {
    if (f.root || f.variants.length < 2 || !useOf(f)) return [f];
    const prefixOnly = fmt.familyLines(f, mode).extras.every((x) => x.length === 1 && x[0]!.slots?.join() === 'prefix');
    if (!prefixOnly) return [f];
    const singles = f.variants.map((root): HitFamily => ({ root, variants: [] }));
    const [first, ...rest] = singles;
    const at = rest.map((x) => differingAt(first!, x));
    return at.every((x) => x !== undefined && x === at[0]) ? singles : [f];
  }

  /** 두 묶음이 핵심 조건 한 자리만 다르면 그 자리 */
  function differingAt(a: HitFamily, b: HitFamily): number | undefined {
    const use = (f: HitFamily) => f.root?.rule.use ?? f.variants[0]?.rule.use;
    if (use(a) !== use(b) || !a.root !== !b.root) return undefined;
    const [la, lb] = [fmt.familyLines(a, mode), fmt.familyLines(b, mode)];
    const texts = (cs: ConditionLine[][]) => cs.map((x) => x.map((c) => c.text).join(' + ')).join('\n');
    // 공통 조건이 있어야 (핵심이 옵션 하나뿐인 부적 '피 (35)'·'삥 (22)' 은 서로 다른 아이템이라 합치지 않는다).
    // 용도가 같고 '다음 중 하나' 까지 같으면 접두만 다른 규칙이라 합친다 (써클릿 소서: 원소술사 2 / 화염 3 / 냉기 3 + 달려 30 …, 사용자 2026-12-28)
    const together = la.core.length > 1 || (!!use(a) && !a.root);
    if (la.split || lb.split || !together || la.core.length !== lb.core.length || texts(la.extras) !== texts(lb.extras) || JSON.stringify(la.notes) !== JSON.stringify(lb.notes)) return undefined;
    const diff = la.core.flatMap((c, i) => (c.text === lb.core[i]!.text ? [] : [i]));
    return diff.length === 1 && !la.core[diff[0]!]!.item && !la.core[diff[0]!]!.sockets ? diff[0] : undefined;
  }

  /** 합친 묶음의 줄: 첫 묶음 그대로에 다른 자리만 "A 또는 B" */
  function groupLines(fs: HitFamily[], m: DisplayMode): ReturnType<typeof fmt.familyLines> {
    const [first, ...rest] = fs.map((f) => fmt.familyLines(f, m));
    if (!rest.length) return first!;
    const at = differingAt(fs[0]!, fs[1]!)!;
    const alts = [first!, ...rest].map((l) => l.core[at]!);
    const join = (k: 'text' | 'full' | 'name') => alts.map((c) => c[k]).join(' 또는 ');
    const either: ConditionLine = { ...alts[0]!, text: join('text'), full: join('full'), name: join('name'), game: alts.flatMap((c, i) => c.game.map((x) => (i ? `또는 ${x}` : x))), unmet: false, alts };
    return { ...first!, core: first!.core.map((c, i) => (i === at ? either : c)) };
  }

  /** 용도가 같은 묶음(mergeFamilies 의 결과 = 비교표의 한 줄)끼리 카드 한 장으로 (same-use.ts) */
  function combineUses(units: HitFamily[][]): HitFamily[][][] {
    const linesOf = (f: HitFamily) => fmt.familyLines(f, mode);
    const groups: HitFamily[][][] = [];
    for (const unit of units) {
      const target = groups.find((x) => x.flat().every((a) => unit.every((b) => sameUse(a, b, linesOf))));
      if (target) target.push(unit);
      else groups.push([unit]);
    }
    return groups;
  }

  /**
   * 필수가 포함 관계인 용도는 카드를 따로 두지 않고 포함되는 쪽 카드의 '다른 용도' 로 (사용자 2026-12-28).
   * 합치지 않는 것: 이름이 없는 용도, 세트·유니크, 방어 규칙, 조합·후보가 있는 카드, 베이스가 더 넓은 용도, 이름이 같은 용도(엘리드루).
   * 들어갈 카드가 여럿이면 용도 이름이 겹치는 쪽 → 필수가 더 많이 겹치는 쪽 → 앞에 있는 쪽
   */
  function nestUses(cards: HitFamily[][][], basesOf: (fs: HitFamily[]) => string[] | undefined): NestedCard[] {
    const infos = cards.map((units) => {
      const fs = units[0]!;
      const hits = fs.flatMap((f) => [...(f.root ? [f.root] : []), ...f.variants]);
      const plain = units.length === 1 && fs.every((f) => f.root) && !hits.some((h) => h.rule.target.items || h.rule.defense);
      return { units, fs, plain, use: useOf(fs[0]!), core: plain ? groupLines(fs, mode).core : [], bases: plain ? basesOf(fs) : undefined };
    });
    type Info = (typeof infos)[number];
    const within = (a: Info, b: Info) => {
      if (a === b || !a.plain || !b.plain || !b.use || a.use === b.use || !contains(a.core, b.core)) return false;
      if (a.bases && (!b.bases || !b.bases.every((x) => a.bases!.includes(x)))) return false;
      // 필수도 베이스도 같으면 앞에 있는 것이 카드가 된다
      const equal = contains(b.core, a.core) && a.bases?.join() === b.bases?.join();
      return !equal || infos.indexOf(a) < infos.indexOf(b);
    };
    const tops = infos.filter((b) => !infos.some((a) => within(a, b)));
    const words = (x: Info) => x.use?.split(USE_WORDS) ?? [];
    const nested = new Map(tops.map((x) => [x, [] as Info[]]));
    for (const b of infos) {
      if (tops.includes(b)) continue;
      const score = (a: Info) => [words(a), ...nested.get(a)!.map(words)].some((ws) => ws.some((w) => words(b).includes(w))) ? 1 : 0;
      const [host] = tops.filter((a) => within(a, b)).sort((x, y) => score(y) - score(x) || y.core.length - x.core.length || infos.indexOf(x) - infos.indexOf(y));
      nested.get(host!)!.push(b);
    }
    const orderOf = (x: Info) => [x, ...nested.get(x)!].map((y) => infos.indexOf(y));
    // 합쳐진 용도 중 가장 앞 자리에
    return tops.sort((a, b) => Math.min(...orderOf(a)) - Math.min(...orderOf(b))).map((x) => ({
      units: x.units,
      order: orderOf(x),
      nested: nested.get(x)!.map((b) => ({ fs: b.fs, equal: contains(b.core, x.core) && x.bases?.join() === b.bases?.join(), ...(b.bases && x.bases?.join() !== b.bases.join() ? { bases: b.bases.length > 3 ? `${b.bases.length}종` : b.bases.join('·') } : {}) })),
    }));
  }

  /** '다음 중 하나' 의 후보가 수치만 달라 하나만 남는 묶음인지 — 고르는 상자가 필요 없다 */
  function onlyOneLeft([f, ...others]: HitFamily[]): boolean {
    return !!f && !others.length && !f.root && !!useOf(f) && looseCombos(comboFamilies(f), (x) => fmt.familyLines(x, mode)).length === 1;
  }

  /** 전체 비교 표의 글자: 병기 모드여도 한글만 — 영문까지 쓰면 칸이 여러 줄로 접힌다 (사용자 2026-12-20). 영문은 정확한 명칭(full)과 용도별 카드에 남는다 */
  function koreanOnly(source: CardSource, fs: HitFamily[]): CardSource {
    const ko = groupLines(fs, 'ko');
    const full = new Map([...source.core, ...source.extras.flat()].map((c) => [c.name, c.full]));
    const keep = (c: ConditionLine): ConditionLine => ({ ...c, full: full.get(c.name) ?? c.full });
    const item = ko.core.find((c) => c.item)?.text;
    // 메모에 붙는 옵션 이름도 후보와 같은 이름으로 — 다르면 어느 후보가 빠지는지 못 찾는다 (noteTexts())
    const text = (x: ConditionLine[]) => x.map((c) => c.text).join(' + ');
    const koOf = new Map(source.extras.length === ko.extras.length ? source.extras.map((x, i) => [text(x), text(ko.extras[i]!)]) : []);
    const notes = source.notes.map((n) => (n.of && koOf.has(n.of) ? { ...n, of: koOf.get(n.of)! } : n));
    return { ...source, ...(item ? { item } : {}), core: ko.core.map(keep), extras: ko.extras.map((x) => x.map(keep)), notes };
  }

  return { mergeFamilies, groupLines, combineUses, onlyOneLeft, koreanOnly, nestUses };
}
export type RuleGroups = ReturnType<typeof createRuleGroups>;
