import type { DisplayMode, HitFamily } from '@jupjup/core';
import { isStricter, type ConditionLine } from './format';
import { noteKey, noteTexts, type CardSource } from './item-card';

/**
 * 같은 용도의 규칙 묶음을 카드 한 장으로 (사용자 2026-12-25): 공통 필수·선호·메모는 한 번만, 다른 필수만 조합마다 한 줄.
 * 일부 조합에만 해당하는 선호·메모에는 어느 조합 것인지 붙인다.
 */

/** 규칙 묶음 하나의 줄 (rule-lines.ts familyLines()) */
export interface FamilyLines {
  core: ConditionLine[];
  extras: ConditionLine[][];
  notes: { text: string; of?: string }[];
}

/** 합친 결과. core·extras·notes 는 모든 조합에 공통인 것 (notes 는 일부 조합 것도 combo 표시로 함께) */
export interface Combined {
  use: string;
  core: ConditionLine[];
  extras: ConditionLine[][];
  notes: CardSource['notes'];
  /** 이 중 하나: 조합마다 공통 필수를 뺀 나머지 (고를 것이 없으면 빈 목록) */
  combos: ConditionLine[][];
  /** 일부 조합에서만 선호하는 옵션 */
  comboExtras: NonNullable<CardSource['comboExtras']>;
  /** 용도 뒤쪽이 직업 이름이라 조합 줄에 그 이름을 쓴 묶음인지 */
  byClass: boolean;
}

export const useOf = (f: HitFamily) => f.root?.rule.use ?? f.variants[0]?.rule.use;
/** "광패아뮬 · 바바" → ["광패아뮬", "바바"] */
const splitTail = (use: string): [string, string] => {
  const at = use.lastIndexOf(' · ');
  return at < 0 ? [use, ''] : [use.slice(0, at), use.slice(at + 3)];
};

/** 대표 규칙이 없는 묶음(공통 조건 + 다음 중 하나)은 후보마다 조합 하나 */
export const comboFamilies = (f: HitFamily): HitFamily[] => (f.root ? [f] : f.variants.map((root) => ({ root, variants: [] })));

const classSkill = (c: ConditionLine) => (c.conditions?.length === 1 && c.conditions[0]!.stat === 'item_addclassskills' ? c.conditions[0]! : undefined);
const textOf = (cs: ConditionLine[]) => cs.map((c) => c.text).join(' + ');

/**
 * 두 묶음을 카드 한 장으로 합쳐도 되는지. 용도가 없는 규칙, 세트·유니크, 최종 방어 규칙은 합치지 않는다.
 * - 용도가 완전히 같으면 합친다. 단 한쪽 필수가 다른 쪽에 모두 들어 있으면 따로 (고를 것이 없는 '다음 중 하나' 가 된다 — 엘리드루의 3회오리 / 3회오리 + 3허리케인)
 * - 용도의 마지막 조각만 다르면 그 조각이 직업 이름일 때만: 둘 다 직업 기술이 필수이고 선호·메모가 완전히 같다 ('역병' 과 '역병 · 트랩씬' 은 다른 용도)
 */
export function sameUse(a: HitFamily, b: HitFamily, linesOf: (f: HitFamily) => FamilyLines): boolean {
  const [ua, ub] = [useOf(a), useOf(b)];
  if (!ua || !ub) return false;
  if ([a, b].some((f) => [...(f.root ? [f.root] : []), ...f.variants].some((h) => h.rule.defense || h.rule.target.items))) return false;
  if (ua === ub) {
    const texts = [a, b].map((f) => comboFamilies(f).map((x) => linesOf(x).core.map((c) => c.text)));
    const within = (x: string[], y: string[]) => x.every((t) => y.includes(t));
    return texts[0]!.every((x) => texts[1]!.every((y) => !within(x, y) && !within(y, x)));
  }
  const [[la, ta], [lb, tb]] = [splitTail(ua), splitTail(ub)];
  if (la !== lb || !ta || !tb || !a.root || !b.root) return false;
  const [x, y] = [linesOf(a), linesOf(b)];
  const shown = (l: FamilyLines) => JSON.stringify([l.extras.map(textOf), l.notes]);
  return [x, y].every((l) => l.extras.length && l.core.filter(classSkill).length === 1) && shown(x) === shown(y);
}

/** 수치만 낮은 같은 조합이 있으면 뺀다 ("그림자 단련 3 + 흐리기 3↑" 은 "… 흐리기 2↑" 에 들어 있다). 남는 조합은 빠진 것 중 가장 앞 자리로 */
export function looseCombos(families: HitFamily[], linesOf: (f: HitFamily) => FamilyLines): HitFamily[] {
  const cores = new Map(families.map((f) => [f, linesOf(f).core]));
  const loosest = (f: HitFamily): HitFamily => {
    const looser = families.find((x) => isStricter(cores.get(f)!, cores.get(x)!));
    return looser ? loosest(looser) : f;
  };
  return [...new Set(families.map(loosest))];
}

/** 조합들을 하나로. linesOf 는 화면 언어의 줄 — 은어로 이어 쓰는 조합·선호는 병기 모드여도 한글만 (정확한 명칭 full 은 병기 그대로) */
export function combine(families: HitFamily[], mode: DisplayMode, linesOf: (f: HitFamily, m: DisplayMode) => FamilyLines): Combined {
  const uses = families.map((f) => useOf(f)!);
  const byClass = new Set(uses).size > 1;
  const shown = families.map((f) => linesOf(f, mode));
  const brief = mode !== 'both' ? shown : families.map((f, i) => {
    const ko = linesOf(f, 'ko');
    const keep = (c: ConditionLine, full?: ConditionLine) => ({ ...c, full: full?.full ?? c.full });
    return { ...ko, core: ko.core.map((c, j) => keep(c, shown[i]!.core[j])), extras: ko.extras.map((x, j) => x.map((c, k) => keep(c, shown[i]!.extras[j]?.[k]))) };
  });

  // 화면에 쓰는 조합. 빠진 조합의 선호·메모는 아래에서 그 조합 이름과 함께 남는다
  const kept = looseCombos(families, (f) => shown[families.indexOf(f)]!).map((f) => families.indexOf(f));
  const inAll = (c: ConditionLine) => kept.every((i) => brief[i]!.core.some((x) => x.text === c.text));
  const core = shown[kept[0]!]!.core.filter((_, i) => inAll(brief[kept[0]!]!.core[i]!));
  const rests = brief.map((l) => l.core.filter((c) => !inAll(c)));

  /** 일부 조합만 가리키는 이름: 여러 조합이면 그 조합들에만 있는 조건 하나("흐리기 3↑"), 없거나 조합 하나면 조합 그대로 */
  const nameOf = (owners: number[]): string => {
    const only = owners.length > 1 && rests[owners[0]!]!.find((c) => rests.every((r, i) => r.some((x) => x.text === c.text) === owners.includes(i)));
    return only ? only.text : owners.map((i) => textOf(rests[i]!)).join(', ');
  };
  /** 조합마다의 목록 → 나온 순서대로, 그것을 가진 조합 번호 */
  const ownersOf = <T,>(lists: T[][], key: (x: T) => string) => {
    const out = new Map<string, { value: T; owners: number[] }>();
    lists.forEach((list, i) => list.forEach((value) => {
      const x = out.get(key(value)) ?? out.set(key(value), { value, owners: [] }).get(key(value))!;
      if (!x.owners.includes(i)) x.owners.push(i);
    }));
    return [...out.values()];
  };

  const extras: ConditionLine[][] = [];
  const comboExtras: Combined['comboExtras'] = [];
  for (const { value, owners } of ownersOf(brief.map((l) => l.extras), textOf)) {
    if (owners.length === families.length) {
      extras.push(shown[0]!.extras[brief[0]!.extras.indexOf(value)]!);
      continue;
    }
    const of = nameOf(owners);
    (comboExtras.find((x) => x.of === of) ?? comboExtras[comboExtras.push({ of, extras: [] }) - 1]!).extras.push(value);
  }
  const notes = ownersOf(brief.map((l) => noteTexts({ ...l, rooted: true })), noteKey)
    .map(({ value: text, owners }) => (owners.length === families.length ? { text } : { text, of: nameOf(owners), combo: true as const }));

  return { use: byClass ? splitTail(uses[0]!)[0] : uses[0]!, core, extras, notes, comboExtras, byClass, combos: byClass ? classCombos(rests, uses, mode) : kept.length > 1 ? kept.map((i) => rests[i]!.map(asRange)) : [] };
}

/** "패캐 15↑ (20)" → "패캐 15~20" (조합 줄은 여러 조건을 이어 써서 짧게) */
const asRange = (c: ConditionLine): ConditionLine => ({ ...c, text: c.text.replace(/(\d+)↑ \((\d+)\)/g, '$1~$2') });

/** 직업별 조합: 직업을 앞에, 사용자가 용도에 적은 직업 이름으로 ("바바 2"). 나머지 조건이 같은 직업은 한 줄로 ("아마·드루 2") */
function classCombos(rests: ConditionLine[][], uses: string[], mode: DisplayMode): ConditionLine[][] {
  const rows = rests.map((r, i) => ({ names: [splitTail(uses[i]!)[1]], skill: r.find(classSkill)!, others: r.filter((c) => !classSkill(c)).map(asRange) }));
  // 영어는 공식 문구 그대로라 줄이지 않는다
  if (mode === 'en') return rows.map((r) => [r.skill, ...r.others]);
  const merged: typeof rows = [];
  for (const r of rows) {
    const same = merged.find((x) => textOf(x.others) === textOf(r.others) && classSkill(x.skill)!.min === classSkill(r.skill)!.min);
    if (!same) merged.push(r);
    else {
      same.names.push(...r.names);
      same.skill = { ...same.skill, name: `${same.skill.name} / ${r.skill.name}`, full: `${same.skill.full} / ${r.skill.full}` };
    }
  }
  return merged.map(({ names, skill, others }) => [{ ...skill, text: `${names.join('·')} ${classSkill(skill)!.min ?? ''}`.trim() }, ...others]);
}
