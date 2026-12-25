import type { RunewordRecord } from '@jupjup/data';
import { originId, resolveMod, runeName, runewordBaseRules, runewordPatch, runewordTypes, splitPicks, typeLabel, type Catalog, type DisplayMode, type Rule } from '@jupjup/core';
import type { ConditionLine } from './condition-line';
import { BASE_TIER_LABEL, copyName, QUALITY_LABEL, t } from './labels';
import type { RuleLines } from './rule-lines';
import type { Tooltip, TooltipLine } from './tooltip';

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

export function createRunewordView(catalog: Catalog, tooltip: Tooltip, { ruleConditions }: RuleLines) {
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

  return runewordView;
}
