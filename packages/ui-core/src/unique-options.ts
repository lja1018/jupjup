import type { UniqueItemRecord } from '@jupjup/data';
import { perLevelValue, statMatches, uniqueSetBonuses, uniqueSplitStats, type Catalog, type DisplayMode, type ModCondition, type SetBonusStats } from '@jupjup/core';
import type { ConditionLine } from './condition-line';
import type { StatFormatter } from './format-stats';
import { t } from './labels';
import type { Row } from './layout';
import { AT_LEAST, PICK_ONE, tooltipRow, type Tooltip, type TooltipLine } from './tooltip';

/** 세트·유니크 하나의 옵션 줄 (규칙 기준 표시 포함)과 세트 보너스 */
export function createUniqueOptions(catalog: Catalog, tooltip: Tooltip, { formatStats }: StatFormatter) {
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

  return { uniqueOptions, markedOptions, setBonusRows, uniqueSummary };
}
