import type { ModCondition, Rule, RuleExtra, RuleExtraOption } from './rule';

/** 추가 옵션을 항상 { wanted, … } 형태로 */
export function extraOption(e: RuleExtra): RuleExtraOption {
  return 'stat' in e ? { wanted: [e as ModCondition] } : e;
}

/** 펼친 조합 id: 규칙 id + "~" + 묶음 번호.옵션 번호 (1부터) */
export const extraId = (ruleId: string, group: number, option: number) => `${ruleId}~${group + 1}.${option + 1}`;

/** 펼친 조합이 나온 원래 규칙 id (펼치지 않은 규칙은 자기 id) */
export const originId = (id: string) => id.replace(/~\d+\.\d+$/, '');

/** 펼친 조합의 선호 순위 (묶음 번호, 1부터). 순위를 보여 주는 규칙(ranked)의 추가 옵션이 아니면 undefined */
export const extraRank = (rule: Rule): number | undefined => {
  const group = rule.ranked && /~(\d+)\.\d+$/.exec(rule.id)?.[1];
  return group ? Number(group) : undefined;
};

const pick = (...vs: (string | undefined)[]) => {
  const v = vs.find((x) => x !== undefined);
  return v ? v : undefined; // "" = 없음
};

/**
 * 저장 형식(필수 + 순위별 추가 옵션) → 판정용 조합 목록.
 * 필수만의 조합(extrasOnly 가 아니면) 다음에 묶음 순서·옵션 순서대로.
 * 용도·참고·인기는 옵션 → 묶음 → 규칙 순으로 정하고, "" 는 "없음".
 */
export function expandRule(rule: Rule): Rule[] {
  const { extras, extrasOnly, ...base } = rule;
  if (!extras?.length) return extrasOnly ? [] : [base];
  const out: Rule[] = extrasOnly ? [] : [base];
  extras.forEach((g, gi) =>
    g.any.forEach((raw, oi) => {
      const o = extraOption(raw);
      const r: Rule = {
        ...base,
        id: extraId(rule.id, gi, oi),
        wanted: [...base.wanted, ...(o.wanted ?? [])],
        tier: o.tier ?? g.tier,
      };
      const sockets = o.sockets ?? base.sockets;
      if (sockets) r.sockets = sockets;
      else delete r.sockets;
      const use = pick(o.use, g.use, base.use);
      const note = pick(o.note, g.note, base.note);
      if (use) r.use = use;
      else delete r.use;
      if (note) r.note = note;
      else delete r.note;
      if (o.popular ?? g.popular) r.popular = true;
      else delete r.popular;
      out.push(r);
    }),
  );
  return out;
}

const cache = new WeakMap<Rule[], Rule[]>();

/** 규칙 목록 전체를 펼친다 (같은 배열이면 결과 재사용). 숨긴 규칙(hidden)은 뺀다 — 감정·검색·전리품 필터가 모두 이 함수를 거친다 */
export function expandRules(rules: Rule[]): Rule[] {
  const hit = cache.get(rules);
  if (hit) return hit;
  const out = rules.some((r) => r.extras?.length || r.extrasOnly || r.hidden) ? rules.filter((r) => !r.hidden).flatMap(expandRule) : rules;
  cache.set(rules, out);
  return out;
}
