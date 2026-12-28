import { perLevelValue, statLabel, type Catalog, type DisplayMode, type ResolvedMod, type StatRange } from '@jupjup/core';
import { copyName, range, t } from './labels';
import { perLevelText, type Tooltip } from './tooltip';

/** 옵션의 수치 문구: 스탯·접사 옵션 한 줄, 독 피해, 정식 옵션명 */
export function createStatFormatter(catalog: Catalog, tooltip: Tooltip) {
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
  // 접두 + 접미의 합: 피해도 지속시간도 더한다 — 질병의(299·6초) + 탄저병의(86·6초) = 385 × 300 / 256 = 451 (12초)
  const poisonOf = (kind: 'prefix' | 'suffix') => catalog.data.affixes.filter((x) => x.kind === kind && x.frequency > 0).flatMap((x) => x.mods.filter((m) => m.property === 'dmg-pois' && m.param !== undefined).map((m) => ({ types: x.includeTypes, max: m.max, frames: Number(m.param) })));
  const suffixPoison = poisonOf('suffix');
  const poisonSums = new Map<number, Set<number>>();
  for (const a of poisonOf('prefix'))
    for (const b of suffixPoison)
      if (a.types.some((x) => b.types.includes(x)) && !poisonFrames.has(a.max + b.max)) poisonSums.set(a.max + b.max, (poisonSums.get(a.max + b.max) ?? new Set()).add(a.frames + b.frames));
  function poisonValue(stat: string, v: number): number {
    if (stat !== 'poisonmaxdam') return v;
    const frames = poisonFrames.get(v) ?? poisonSums.get(v);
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

  /** 접사 옵션들의 정식 옵션명 (값 없이, 게임처럼 묶어서) */
  function modNames(mods: ResolvedMod[], mode: DisplayMode): string {
    const stats = mods.flatMap((m) => (m.kind === 'stats' ? m.stats : []));
    const groups = mods.flatMap((m) => (m.kind === 'group' ? [m.candidates.map((c) => modNames([c], mode)).join(' / ')] : []));
    return [statNames(stats, mode), ...groups].filter(Boolean).join(', ');
  }
  const statNames = (stats: StatRange[], mode: DisplayMode) =>
    tooltip.lines(stats, mode).map((l) => l.name).join(', ') || stats.map((s) => copyName(statLabel(catalog, s.stat, s.param), mode)).join(', ');

  return { poisonValue, formatStat, formatStats, formatMods, modNames, statNames };
}
export type StatFormatter = ReturnType<typeof createStatFormatter>;
