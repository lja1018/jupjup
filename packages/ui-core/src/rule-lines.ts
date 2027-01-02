import { conditionKey, extraRank, flattenStats, officialStatLabel, possibleAffixes, SHORT_COMBOS, statElement, statLabel, type Catalog, type DisplayMode, type Element, type HitFamily, type ModCondition, type Rule, type RuleCheck } from '@jupjup/core';
import { isStricter, SLOT_ORDER, type ConditionLine, type ConditionSlot } from './condition-line';
import type { ConditionFormatter } from './format-condition';
import { copyName, CRAFT_LABEL, QUALITY_LABEL, range, t } from './labels';
import { AT_LEAST, type Tooltip } from './tooltip';

/** 한 접사에 함께 붙는데 한 이름이 없는 옵션 사이 (slot-table 의 TOGETHER 와 같은 뜻 — ' / ' 는 둘 중 하나로 읽힌다) */
const WITH = ' · ';

/** 규칙 하나·규칙 묶음의 조건을 화면 줄(ConditionLine)로 */
export function createRuleLines(catalog: Catalog, tooltip: Tooltip, conditions: ConditionFormatter) {
  const { colorsOf, affixShares, isAnyValue, anyValueBest, officialValue, scoreParts, gameCondition, formatCondition, formatSockets, formatEthereal, formatDefense } = conditions;

  /** 규칙 조건 목록 (옵션 + 에테 + 소켓 + 방어 + 대상 아이템). 못 채운 옵션은 unmet 표시용으로 따로. apart = 같은 접사라도 나머지와 합치지 않을 조건 (conditionKey) */
  function ruleConditions(rule: Rule, mode: DisplayMode, check?: RuleCheck, apart?: Set<string>): ConditionLine[] {
    const out: ConditionLine[] = [];
    const members: ModCondition[][] = [];
    // 같은 접사(또는 같은 접두 + 접미)가 채우는 조건은 한 줄로 ("막기의": 막기 확률 20 / 막기 속도 30 — 원래 붙어 나오는 쌍)
    const byAffix = new Map<string, number>();
    // 접사가 아닌 고정 옵션(세트·유니크)의 네 저항도 수치가 같으면 "올레 30↑" 한 줄로
    const isRes = (c: ModCondition) => RES_ALL.includes(c.stat) && !c.sumStats;
    const res = rule.wanted.filter(isRes);
    const fixedAllRes = !!rule.target.items && res.length === RES_ALL.length && res.every((c) => c.min === res[0]!.min && c.max === res[0]!.max && c.best === res[0]!.best);
    rule.wanted.forEach((c, i) => {
      const src = check?.assignment?.[comboPartner(rule, i, check, apart) ?? i];
      const key = src?.kind === 'affix' && !src.fixed ? `${src.affix.affix.id}${src.plus ? `+${src.plus.affix.affix.id}` : ''}${apart?.has(conditionKey(c)) ? ':apart' : ''}` : fixedAllRes && isRes(c) ? 'allRes' : undefined;
      const unmet = check?.unmet.includes(i) ?? false;
      const at = key !== undefined ? byAffix.get(key) : undefined;
      if (at !== undefined) members[at]!.push(c);
      else {
        if (key !== undefined) byAffix.set(key, out.length);
        members[out.length] = [c];
        out.push({ text: '', full: '', name: '', game: [], unmet, ...(src ? { ...(sourceNames(src, mode) ? { via: sourceNames(src, mode) } : {}), slots: sourceSlots(src) } : {}) });
      }
    });
    members.forEach((cs, i) => Object.assign(out[i]!, { conditions: cs }, describeGroup(cs, mode, (c) => colorsOf(rule, c))));
    if (rule.target.ethereal) out.push({ text: formatEthereal(mode, true), full: formatEthereal(mode), name: copyName(tooltip.etherealName(), mode), game: [copyName(tooltip.etherealText(), mode)], unmet: false, kind: 'ethereal' });
    if (rule.sockets?.min !== undefined) {
      const text = formatSockets(rule.sockets, mode);
      const name = copyName(tooltip.socketsName(), mode);
      const n = range(rule.sockets.min, rule.sockets.max ?? rule.sockets.min);
      const count = rule.sockets.orNone ? `0/${n}` : n;
      // 카드에서도 게임 문구("홈 있음 (2)") 대신 짧게 "2소켓" (사용자 2026-12-24). 복사하는 이름은 정식 이름 그대로
      const base = { text, full: text, name, game: [text], sockets: count };
      const socketSrc = check?.assignment?.[rule.wanted.length];
      const unmet = check?.socketsOk === false;
      if (check?.socketsVia === 'affix' && socketSrc) out.push({ ...base, unmet, via: sourceNames(socketSrc, mode), slots: sourceSlots(socketSrc) });
      else if (check?.socketsVia === 'larzuk') out.push({ ...base, unmet, slots: ['larzuk'] });
      else out.push({ ...base, unmet });
    }
    if (rule.defense) {
      const d = `${formatDefense(`${rule.defense.min}${AT_LEAST}`, mode)}${rule.defense.upgraded ? ' (업그레이드 후)' : ''}`;
      const full = check?.defenseMax !== undefined ? `${mode === 'en' ? tooltip.defenseEn(`${rule.defense.min}${AT_LEAST}`) : `최종 방어 ${rule.defense.min} 이상`} (이 아이템 최대 ${check.defenseMax})` : d;
      out.push({ text: d, full, name: copyName(tooltip.defenseName(), mode), game: [mode === 'en' ? d : `방어력 ${rule.defense.min}${AT_LEAST}${rule.defense.upgraded ? ' (업그레이드 후)' : ''}`], unmet: check?.defenseOk === false, kind: 'defense' });
    }
    // 접두 → 접미 → 오토 → 상급 → 스태프 모드 → 라르주크 → 그 외 (같은 종류 안에서는 규칙 순서)
    const rank = (l: ConditionLine) => (l.slots?.length ? Math.min(...l.slots.map((x) => SLOT_ORDER.indexOf(x))) : SLOT_ORDER.length);
    const sorted = out.map((l, i) => [l, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([l]) => l);
    if (rule.target.crafts) {
      const text = rule.target.crafts.map((x) => t(CRAFT_LABEL[x], mode)).join('/');
      const name = rule.target.crafts.map((x) => copyName(CRAFT_LABEL[x], mode)).join('/');
      sorted.unshift({ text, name, craft: true, game: [`${text} ${t(QUALITY_LABEL.crafted!, mode)}`], full: `${text} ${t(QUALITY_LABEL.crafted!, mode)}`, unmet: false });
    }
    if (rule.target.items?.length) {
      const it = rule.target.items.map((k) => t(catalog.text(k) ?? { ko: k, en: k }, mode)).join('/');
      const name = rule.target.items.map((k) => copyName(catalog.text(k) ?? { ko: k, en: k }, mode)).join(' / ');
      sorted.unshift({ text: it, full: it, name, game: [it], item: true, unmet: false });
    }
    return sorted;
  }

  /**
   * 두 접사의 같은 옵션을 더해야 나오는 조건(라뎀 99 = 접두 71 + 접미 28)을 접사별 몫으로 나눈 조건 줄.
   * 같은 접사가 채우는 다른 조건도 함께 묶인다 (접두 "맥뎀 (10) / 어레 (76)" · 접미 "맥뎀 (4)"). 더하는 조건이 없으면 undefined
   */
  function splitByAffix(rule: Rule, mode: DisplayMode, check: RuleCheck): ConditionLine[] | undefined {
    const wanted: ModCondition[] = [];
    const assignment: NonNullable<RuleCheck['assignment']> = [];
    const share = (c: ModCondition, max: number): ModCondition => {
      const s = { ...c, min: isAnyValue(c) ? 1 : max, best: max };
      affixShares.add(s);
      return s;
    };
    let split = false;
    rule.wanted.forEach((c, i) => {
      const src = check.assignment?.[i];
      if (src?.kind !== 'affix' || src.fixed) return;
      if (src.plus) {
        split = true;
        wanted.push(share(c, src.stat.max), share(c, src.plus.stat.max));
        assignment.push({ kind: 'affix', affix: src.affix, stat: src.stat }, { kind: 'affix', ...src.plus });
      } else {
        wanted.push(c);
        assignment.push(src);
      }
    });
    if (!split) return undefined;
    return ruleConditions({ id: rule.id, target: {}, tier: rule.tier, wanted }, mode, { ok: true, assignment, unmet: [], conflict: false });
  }

  /** 조건의 정식 옵션명 (값 없이). 합계 조건은 들어가는 옵션을 모두 */
  function conditionName(c: ModCondition, mode: DisplayMode): string {
    const name = (stat: string, param?: string | number) => copyName(officialStatLabel(catalog, stat, param) ?? statLabel(catalog, stat, param), mode);
    if (!c.sumStats) return name(c.stat, c.param);
    return RES_ALL.every((x) => c.sumStats!.includes(x)) && c.sumStats.length === 4 ? allResistances(mode) : c.sumStats.map((x) => name(x)).join(' + ');
  }
  const RES_ALL = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
  const allResistances = (mode: DisplayMode) => copyName(tooltip.allResistancesName() ?? { ko: '모든 저항', en: 'All Resistances' }, mode);

  /** 수치를 이어 쓸 수 있는 묶음인지: 모두 수치 무관(으뜸을 아는)이거나 모두 수치를 요구할 때 */
  const joinable = (cs: ModCondition[]) => cs.every((c) => c.max === undefined && !c.colored) && (cs.every((c) => isAnyValue(c) && c.best !== undefined) || cs.every((c) => !isAnyValue(c) && c.min !== undefined));
  /** 묶음의 수치를 한 이름 뒤에 잇는다: 수치 무관이면 으뜸을 괄호로 "(3/20)"·"(1-71)", 아니면 "65/101↑ (121)" */
  function joinedValues(cs: ModCondition[], sep: string): string {
    if (cs.every(isAnyValue)) return `(${cs.map((c) => c.best).join(sep)})`;
    return cs.map((c) => (c.best === c.min ? `${c.best}` : `${c.min}${AT_LEAST}${c.best !== undefined ? ` (${c.best})` : ''}`)).join(sep);
  }

  /**
   * 접두 + 접미를 더한 옵션(맥뎀 8 = 접두 6 + 접미 2)과 그 접두에 함께 붙는 옵션(어레 48)이 한 이름으로 부르는 짝이면 한 줄로 ("맥어레 (8/48)").
   * 따로 두면 접두 줄과 접두+접미 줄로 갈라져 다른 옵션처럼 보인다 (사용자 2026-12-28). 돌려주는 값 = 조건 i 를 함께 둘 조건
   */
  function comboPartner(rule: Rule, i: number, check?: RuleCheck, apart?: Set<string>): number | undefined {
    const c = rule.wanted[i]!;
    const src = check?.assignment?.[i];
    if (src?.kind !== 'affix' || src.fixed || src.plus || apart?.has(conditionKey(c))) return undefined;
    const at = rule.wanted.findIndex((x, j) => {
      const other = check?.assignment?.[j];
      return other?.kind === 'affix' && !other.fixed && !!other.plus && !apart?.has(conditionKey(x)) &&
        other.affix.affix.kind !== other.plus.affix.affix.kind &&
        [other.affix, other.plus.affix].some((a) => a.affix.id === src.affix.affix.id) &&
        SHORT_COMBOS.some((k) => k.values && k.stats.length === 2 && k.stats.includes(c.stat) && k.stats.includes(x.stat) && c.stat !== x.stat) && joinable([c, x]);
    });
    return at < 0 ? undefined : at;
  }

  /** 한 접사가 채우는 조건 묶음 → 표시 문구(은어)·정확한 명칭·정식 옵션명·속성 */
  function describeGroup(cs: ModCondition[], mode: DisplayMode, colorsOf: (c: ModCondition) => string[]): Pick<ConditionLine, 'text' | 'full' | 'name' | 'game' | 'score' | 'element' | 'itemColor'> {
    const allRes = cs.length === 4 && RES_ALL.every((x) => cs.some((c) => c.stat === x && !c.sumStats));
    const name = allRes ? allResistances(mode) : cs.map((c) => conditionName(c, mode)).join(' + ');
    const full = cs.map((c) => formatCondition(c, mode, false, colorsOf(c))).join(' / ');
    const RES = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
    // 네 저항이 같은 값이면 게임처럼 한 줄
    const sameRes = allRes && cs.every((c) => c.min === cs[0]!.min && c.max === cs[0]!.max && c.best === cs[0]!.best);
    const resBest = sameRes ? anyValueBest(cs[0]!) : undefined;
    const resText = sameRes ? tooltip.allResistancesText(officialValue(cs[0]!, true), mode === 'en' ? 'en' : 'ko') : undefined;
    const game = resText ? [`${resText}${resBest !== undefined ? ` (${resBest})` : ''}`] : cs.map((c) => gameCondition(c, mode, colorsOf(c)));
    const weighted = cs.length === 1 && cs[0]!.sumWeights ? cs[0]! : undefined;
    const score = weighted ? { score: { brief: `합계 ${weighted.min ?? 0}점${AT_LEAST}`, parts: scoreParts(weighted, mode) } } : {};
    const elements = [...new Set(cs.map((c) => (c.sumStats ? (c.sumStats.every((x) => RES.includes(x)) ? ('all' as const) : undefined) : statElement(c.stat))))];
    const element: Element | undefined = elements.length === 1 ? elements[0] : undefined;
    const combo = SHORT_COMBOS.find((x) => x.stats.length === cs.length && x.stats.every((s) => cs.some((c) => c.stat === s)));
    if (combo && (mode === 'en' || !combo.values || joinable(cs))) {
      const joined = combo.values && mode !== 'en' ? joinedValues(combo.stats.map((s) => cs.find((c) => c.stat === s)!), combo.values) : undefined;
      if (joined) return { text: `${combo.label} ${joined}`, full, name, game, ...(element ? { element } : {}) };
      // 수치가 모두 같으면 "올레 15", 아니면 "쌍패" (으뜸 여부는 툴팁)
      const values = cs.map((c) => formatCondition(c, mode === 'en' ? 'ko' : mode, true).split(' ').slice(1).join(' '));
      const same = values.every((v) => v === values[0]);
      // 영어에는 조합 은어가 없다: 네 저항이 같으면 공식 문구("All Resistances +15"), 아니면 공식 문구를 나란히
      const allResEn = () => {
        const text = tooltip.allResistancesText(officialValue(cs[0]!, true), 'en');
        const best = anyValueBest(cs[0]!);
        return text && best !== undefined ? `${text} (${best})` : text;
      };
      const official = () => (combo.label === '올레' && same ? allResEn() : undefined) ?? cs.map((c) => formatCondition(c, mode, true)).join(WITH);
      const text = mode === 'en' ? official() : combo.sameValue && same && values[0] ? `${combo.label} ${values[0]}` : combo.label;
      return { text, full, name, game, ...(combo.label === '올레' ? { element: 'all' as const } : {}) };
    }
    const colors = [...new Set(cs.flatMap(colorsOf))];
    return { text: cs.map((c) => formatCondition(c, mode, true, colorsOf(c))).join(WITH), full, name, game, ...score, ...(element ? { element } : {}), ...(colors.length === 1 ? { itemColor: colors[0]! } : {}) };
  }

  /** 출처 종류 (합계·오토 합산은 여러 개) */
  function sourceSlots(s: NonNullable<RuleCheck['assignment']>[number]): ConditionSlot[] {
    const kinds: ConditionSlot[] =
      s.kind === 'affix' ? [s.affix, ...(s.plus ? [s.plus.affix] : [])].map((a) => a.affix.kind)
      : s.kind === 'sum' ? s.parts.map((p) => p.affix.affix.kind)
      : [s.kind === 'craft' ? 'craft' : 'staff'];
    if ((s.kind === 'affix' && s.fixed) || (s.kind === 'sum' && s.fixed?.length)) kinds.push('craft');
    return [...new Set(kinds)].sort((a, b) => SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b));
  }

  /** 조건 하나를 채우는 출처 이름: "차폐의", "잔인한 + 기사의", "스태프 모드" */
  function sourceNames(s: NonNullable<RuleCheck['assignment']>[number], mode: DisplayMode): string {
    if (s.kind === 'affix') return [s.affix, ...(s.plus ? [s.plus.affix] : [])].map((a) => t(a.affix.name, mode)).join(' + ');
    if (s.kind === 'sum') return [...new Set(s.parts.map((p) => t(p.affix.affix.name, mode)))].join(' + ');
    return ''; // 스태프 모드·크래프트 고정 옵션은 뱃지로 충분
  }

  /** 성립 예시: 어떤 접사(스태프 모드)로 채우는지 — "잔인한 + 속도의" */
  function ruleHow(check: RuleCheck, mode: DisplayMode): string {
    if (check.uniques) return check.uniques.filter((u) => u.ok).map((u) => t(u.item.name, mode)).join(', ');
    return (check.assignment ?? [])
      .flatMap((s) =>
        s.kind === 'affix'
          ? [t(s.affix.affix.name, mode), ...(s.plus ? [t(s.plus.affix.affix.name, mode)] : [])]
          : s.kind === 'sum'
            ? s.parts.map((p) => t(p.affix.affix.name, mode))
            : s.kind === 'craft'
              ? ['고정 옵션']
              : [`스태프 모드 ${t(catalog.skill(s.skillId)?.name ?? { ko: String(s.skillId), en: String(s.skillId) }, mode)}`],
      )
      .filter((v, i, a) => a.indexOf(v) === i)
      .join(' + ');
  }

    /**
   * 묶음 표시용: 핵심(대표 규칙 또는 공통) 옵션 줄 + 변형마다 더해지는 옵션 줄.
   * 같은 추가 옵션이 여러 변형에 나오면 한 번만. split = 대표 규칙의 합친 수치를 접사별로 나눈 줄
   */
  function familyLines(
    f: HitFamily,
    mode: DisplayMode,
  ): { core: ConditionLine[]; split?: ConditionLine[]; extras: ConditionLine[][]; notes: { text: string; of?: string }[] } {
    const mark = (ls: ConditionLine[], popular?: true) => (popular ? ls.map((l) => ({ ...l, popular })) : ls);
    // 대표 규칙이 없으면 공통 조건이 제목이 된다. 한 변형에서만 공통 조건이 다른 조건과 한 접사로 합쳐지면
    // ("라뎀 / 최소 번개 피해") 문구가 달라져 공통을 못 찾으므로, 공통 조건은 따로 줄을 낸다
    const [head, ...others] = f.variants.map((h) => new Set(h.rule.wanted.map(conditionKey)));
    const shared = f.root ? undefined : new Set([...(head ?? [])].filter((k) => others.every((o) => o.has(k))));
    const lines = (h: HitFamily['variants'][number]) => ruleConditions(h.rule, mode, h.check, shared);
    let core: ConditionLine[];
    if (f.root) core = mark(lines(f.root), f.root.rule.popular);
    else {
      const [first, ...rest] = f.variants.map(lines);
      core = (first ?? []).filter((o) => rest.every((r) => r.some((x) => x.text === o.text)));
    }
    const coreTexts = new Set(core.map((o) => o.text));
    const seen = new Set<string>();
    const extras: ConditionLine[][] = [];
    const extraOf = new Map<HitFamily['variants'][number], string>();
    for (const v of f.variants) {
      const rank = extraRank(v.rule);
      const extra = mark(lines(v).filter((o) => !coreTexts.has(o.text)), v.rule.popular).map((l) => (rank ? { ...l, rank } : l));
      const key = extra.map((o) => o.text).join(' + ');
      extraOf.set(v, key);
      if (extra.length && !seen.has(key) && seen.add(key)) extras.push(extra);
    }
    // 더 작은 조합들로 이미 다 보이는 조합은 생략 ([A] [B] 가 있으면 [A + B] 는 중복) — ★ 인기 조합은 남긴다
    const keys = extras.map((e) => new Set(e.map((o) => o.text)));
    const compact = extras.filter((e, i) => {
      // '다음 중 하나' 의 후보: 수치만 낮은 같은 후보가 있으면 그것에 들어 있다
      if (!f.root && extras.some((x) => isStricter(e, x))) return false;
      const k = keys[i]!;
      if (k.size < 2 || e.some((o) => o.popular)) return true;
      const covered = new Set(keys.filter((s, j) => j !== i && s.size < k.size && [...s].every((x) => k.has(x))).flatMap((s) => [...s]));
      return ![...k].every((x) => covered.has(x));
    });
    // 메모: 모든 규칙에 공통이면 그대로, 일부 조합에만 있으면 "그 조합: 메모"
    const all = [...(f.root ? [f.root] : []), ...f.variants];
    const sentences = (n?: string) => (n ?? '').split(/(?<=[.])\s+/).map((x) => x.replace(/\.$/, '').trim()).filter(Boolean);
    const notes: { text: string; of?: string }[] = [];
    const counted = new Map<string, Set<string>>();
    for (const h of all) for (const n of sentences(h.rule.note)) (counted.get(n) ?? counted.set(n, new Set()).get(n)!).add(h === f.root ? '' : (extraOf.get(h) ?? ''));
    for (const [n, ofs] of counted) {
      const owners = all.filter((h) => sentences(h.rule.note).includes(n));
      if (owners.length === all.length || ofs.has('')) notes.push({ text: n });
      else for (const o of ofs) notes.push({ text: n, ...(o ? { of: o } : {}) });
    }
    for (const e of compact) autoShare(e, compact, f);
    const split = f.root && splitByAffix(f.root.rule, mode, f.root.check);
    return { core, ...(split ? { split } : {}), extras: compact, notes };
  }

  /**
   * 같은 선호 옵션을 최대치만 달리 두 번 적은 규칙(레어 오브의 마나 90 / 60): 접두에도 오토에도 붙는 옵션을 자리마다 최대 수치로 적은 것이라,
   * 낮은 쪽이 오토의 최대치면 오토 줄에 쓴다 (사용자 2027-01-02)
   */
  function autoShare(extra: ConditionLine[], all: ConditionLine[][], f: HitFamily): void {
    const only = (e: ConditionLine[]) => (e.length === 1 && e[0]!.conditions?.length === 1 ? e[0]!.conditions[0]! : undefined);
    const c = only(extra);
    const best = c?.best;
    if (!c || best === undefined || !all.some((e) => only(e)?.stat === c.stat && only(e)?.param === c.param && (only(e)?.best ?? 0) > best)) return;
    const { types = [], qualities = [] } = (f.root ?? f.variants[0]!).rule.target;
    const autos = types.flatMap((typeCode) => qualities.flatMap((quality) => (quality === 'runeword' ? [] : possibleAffixes(catalog, { typeCode, quality }).autoMods)));
    const top = Math.max(...flattenStats(autos.flatMap((a) => a.mods)).filter((s) => s.stat === c.stat).map((s) => s.max));
    if (top === best) extra[0] = { ...extra[0]!, slots: ['auto'] };
  }

  return { ruleConditions, ruleHow, familyLines };
}
export type RuleLines = ReturnType<typeof createRuleLines>;
