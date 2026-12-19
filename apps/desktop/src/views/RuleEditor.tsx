import {
  extraOption,
  checkRule,
  conditionRange,
  notesFor,
  type TypeNote,
  ruleBaseEligibility,
  parseRules,
  searchItems,
  searchStats,
  statLabel,
  typeLabel,
  validateRule,
  type AffixQuality,
  type CraftFamily,
  type DisplayMode,
  type ModCondition,
  type Quality,
  type Rule,
  type Tier,
} from '@jupjup/core';
import { useEffect, useMemo, useState } from 'react';
import notesJson from '../../../../packages/rules/notes.json';
import { catalog } from '../data';

const NOTES = notesJson as TypeNote[];
import { CRAFT_LABEL, formatCondition, formatSockets, QUALITY_LABEL, range, t } from '../format';
import { PinnedNote } from './PinnedNote';

export interface RuleDraft {
  types: string[];
  qualities: Quality[];
  wanted: ModCondition[];
}

interface Props {
  mode: DisplayMode;
  rules: Rule[];
  draft: RuleDraft | null;
  onDraftConsumed(): void;
  onSave(rules: Rule[]): Promise<void>;
}

const ALL_QUALITIES: Quality[] = ['magic', 'rare', 'crafted', 'normal', 'superior', 'set', 'unique', 'runeword'];
const AFFIX_QUALITIES: AffixQuality[] = ['magic', 'rare', 'crafted', 'normal', 'superior'];
const CRAFTS = Object.keys(CRAFT_LABEL) as CraftFamily[];
const TIERS: Tier[] = ['S', 'A', 'B'];
const TIER_KO: Record<string, string> = { normal: '노멀', exceptional: '익셉셔널', elite: '엘리트' };

function newRuleId(rules: Rule[], base = 'rule'): string {
  let n = rules.length + 1;
  while (rules.some((r) => r.id === `${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** 대상 타입·등급 전체에서 이 조건 스탯이 가질 수 있는 범위 */
function possibleRange(rule: Rule, c: ModCondition): { min: number; max: number } | null {
  const qualities = (rule.target.qualities ?? AFFIX_QUALITIES).filter((q): q is AffixQuality =>
    AFFIX_QUALITIES.includes(q as AffixQuality),
  );
  return conditionRange(catalog, rule.target, qualities, c);
}

export function RuleEditor({ mode, rules, draft, onDraftConsumed, onSave }: Props) {
  const [selected, setSelected] = useState<string | null>(rules[0]?.id ?? null);
  const [edit, setEdit] = useState<Rule | null>(rules[0] ?? null);
  const [isNew, setIsNew] = useState(false);
  const [statQuery, setStatQuery] = useState('');
  const [typeQuery, setTypeQuery] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  // 감정 화면의 "규칙+" 로 넘어온 초안
  useEffect(() => {
    if (!draft) return;
    setEdit({
      id: newRuleId(rules),
      target: { types: draft.types.length ? draft.types : undefined, qualities: draft.qualities },
      wanted: draft.wanted,
      tier: 'B',
      patch: catalog.patch,
    });
    setSelected(null);
    setIsNew(true);
    onDraftConsumed();
  }, [draft, rules, onDraftConsumed]);

  const pick = (r: Rule) => {
    setSelected(r.id);
    setEdit(structuredClone(r));
    setIsNew(false);
    setStatus(null);
  };

  const startNew = () => {
    setEdit({ id: newRuleId(rules), target: { types: undefined }, wanted: [], tier: 'B', patch: catalog.patch });
    setSelected(null);
    setIsNew(true);
    setStatus(null);
  };

  const update = (f: (r: Rule) => void) => {
    if (!edit) return;
    const next = structuredClone(edit);
    f(next);
    setEdit(next);
  };

  const nextRules = useMemo(() => {
    if (!edit) return rules;
    return isNew ? [...rules, edit] : rules.map((r) => (r.id === selected ? edit : r));
  }, [edit, rules, isNew, selected]);

  const schema = useMemo(() => parseRules(cleanRules(nextRules)), [nextRules]);
  const issues = useMemo(() => (edit && schema.ok ? validateRule(catalog, cleanRule(edit)) : []), [edit, schema]);

  const eligibility = useMemo(() => {
    // 옵션 없이 소켓·방어력만 거는 규칙(예: 노멀 3소켓)도 베이스별로 걸러 보여 준다
    if (!edit || !edit.target.types) return [];
    if (edit.wanted.length === 0 && edit.sockets?.min === undefined && edit.defense === undefined) return [];
    // 가능한 베이스 먼저 (같은 판정 안에서는 원래 순서 = 노멀→익셉셔널→엘리트)
    return ruleBaseEligibility(catalog, cleanRule(edit)).sort((a, b) => Number(b.ok) - Number(a.ok));
  }, [edit]);

  const preview = useMemo(() => {
    if (!edit || edit.wanted.length === 0) return [];
    const rule = cleanRule(edit);
    const qualities = (rule.target.qualities ?? AFFIX_QUALITIES).filter((q): q is AffixQuality =>
      AFFIX_QUALITIES.includes(q as AffixQuality),
    );
    return (rule.target.types ?? []).flatMap((typeCode) =>
      qualities.map((quality) => ({ typeCode, quality, check: checkRule(catalog, rule, { typeCode, quality }) })),
    );
  }, [edit]);

  const statResults = useMemo(() => (statQuery.trim() ? searchStats(catalog, statQuery, 30) : []), [statQuery]);
  const typeResults = useMemo(
    () => (typeQuery.trim() ? searchItems(catalog, typeQuery, 20).filter((r) => r.kind === 'type') : []),
    [typeQuery],
  );

  const save = async () => {
    if (!schema.ok) return;
    try {
      await onSave(schema.rules);
      setSelected(edit!.id);
      setIsNew(false);
      setStatus('저장됨');
    } catch (e) {
      setStatus(String(e));
    }
  };

  const remove = async () => {
    if (!edit || isNew) return;
    if (!confirm(`규칙 "${edit.id}" 를 삭제할까요?`)) return;
    const rest = rules.filter((r) => r.id !== selected);
    await onSave(rest);
    setEdit(rest[0] ?? null);
    setSelected(rest[0]?.id ?? null);
  };

  return (
    <main className="layout">
      <section className="panel">
        <div className="toolbar">
          <h2 style={{ margin: 0, flex: 1 }}>규칙 {rules.length}</h2>
          <button onClick={startNew}>+ 새 규칙</button>
        </div>
        <ul className="list" style={{ maxHeight: 'calc(100vh - 160px)' }}>
          {rules.map((r) => (
            <li key={r.id} className={r.id === selected ? 'sel' : ''} onClick={() => pick(r)}>
              <span>
                <span className={`badge ${r.tier}`}>{r.tier}</span> {r.id}
              </span>
              <span className="tag">{(r.target.types ?? r.target.slots ?? []).join(',')}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        {!edit ? (
          <p className="muted">규칙을 고르거나 새로 만드세요.</p>
        ) : (
          <>
            <div className="toolbar">
              <h2 style={{ margin: 0, flex: 1 }}>{isNew ? '새 규칙' : edit.id}</h2>
              {status && <span className="tag">{status}</span>}
              {!isNew && <button onClick={remove}>삭제</button>}
              <button className="primary" disabled={!schema.ok} onClick={save}>저장</button>
            </div>

            <div className="row">
              <div className="field" style={{ flex: 1 }}>
                <label>id (소문자·숫자·하이픈)</label>
                <input value={edit.id} onChange={(e) => update((r) => void (r.id = e.target.value))} />
              </div>
              <div className="field">
                <label>등급</label>
                <select value={edit.tier} onChange={(e) => update((r) => void (r.tier = e.target.value as Tier))}>
                  {TIERS.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
            </div>

            <div className="field">
              <label>대상 아이템 종류</label>
              <div className="row">
                {(edit.target.types ?? []).map((code) => (
                  <span key={code} className="chip">
                    {t(typeLabel(catalog, code), mode)}
                    <button className="link" onClick={() => update((r) => {
                      const left = (r.target.types ?? []).filter((x) => x !== code);
                      r.target.types = left.length ? left : undefined;
                    })}>×</button>
                  </span>
                ))}
                <input placeholder="종류 추가 (예: 단검, 주얼)" value={typeQuery} onChange={(e) => setTypeQuery(e.target.value)} />
              </div>
              {typeResults.length > 0 && (
                <ul className="list">
                  {typeResults.map((r) => (
                    <li key={r.code} onClick={() => {
                      update((x) => { x.target.types = [...new Set([...(x.target.types ?? []), r.code])]; });
                      setTypeQuery('');
                    }}>
                      <span>{t(r.label, mode)}</span><span className="tag">{r.code}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="field">
              <label>등급(품질) — 비우면 전체</label>
              <div className="row">
                {ALL_QUALITIES.map((q) => (
                  <label key={q} className="row">
                    <input
                      type="checkbox"
                      checked={edit.target.qualities?.includes(q) ?? false}
                      onChange={(e) => update((r) => {
                        const cur = new Set(r.target.qualities ?? []);
                        if (e.target.checked) cur.add(q); else cur.delete(q);
                        r.target.qualities = cur.size ? ALL_QUALITIES.filter((x) => cur.has(x)) : undefined;
                        if (!cur.has('crafted')) r.target.crafts = undefined;
                      })}
                    />
                    {t(QUALITY_LABEL[q]!, mode)}
                  </label>
                ))}
              </div>
            </div>
            {edit.target.qualities?.includes('crafted') && (
              <div className="field">
                <label>크래프트 종류 — 비우면 전체</label>
                <div className="row">
                  {CRAFTS.map((f) => (
                    <label key={f} className="row">
                      <input
                        type="checkbox"
                        checked={edit.target.crafts?.includes(f) ?? false}
                        onChange={(e) => update((r) => {
                          const cur = new Set(r.target.crafts ?? []);
                          if (e.target.checked) cur.add(f); else cur.delete(f);
                          r.target.crafts = cur.size ? CRAFTS.filter((x) => cur.has(x)) : undefined;
                        })}
                      />
                      {t(CRAFT_LABEL[f], mode)}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <label className="row" style={{ marginBottom: 10 }}>
              <input
                type="checkbox"
                checked={edit.target.oneHanded === true}
                onChange={(e) => update((r) => { r.target.oneHanded = e.target.checked ? true : undefined; if (e.target.checked) r.target.twoHanded = undefined; })}
              />
              한손 무기만 (양손 무기·양손검 제외)
            </label>
            <label className="row" style={{ marginBottom: 10 }}>
              <input
                type="checkbox"
                checked={edit.target.twoHanded === true}
                onChange={(e) => update((r) => { r.target.twoHanded = e.target.checked ? true : undefined; if (e.target.checked) r.target.oneHanded = undefined; })}
              />
              양손 무기만 (양손검 포함)
            </label>
            <label className="row" style={{ marginBottom: 10 }}>
              <input
                type="checkbox"
                checked={edit.target.ethereal === true}
                onChange={(e) => update((r) => { r.target.ethereal = e.target.checked ? true : undefined; })}
              />
              에테리얼 (에테)
            </label>

            {(edit.target.types ?? []).flatMap((t) => notesFor(NOTES, catalog.typeChain(t))).map((n) => (
              <PinnedNote key={n.id} note={n.note} />
            ))}

            <h3>원하는 옵션 (모두 만족)</h3>
            {edit.wanted.map((c, i) => {
              const pr = possibleRange(cleanRule(edit), c);
              return (
                <div key={i} className="cond">
                  <div>
                    {t(statLabel(catalog, c.stat, c.param), mode)}
                    <div className="hint">
                      {c.stat}{c.param !== undefined ? ` / ${c.param}` : ''} · 가능 범위 {pr ? range(pr.min, pr.max) : <span className="warn">대상에 안 붙음</span>}
                    </div>
                  </div>
                  <input type="number" placeholder="최소" value={c.min ?? ''} onChange={(e) => update((r) => { r.wanted[i]!.min = e.target.value === '' ? undefined : Number(e.target.value); })} />
                  <input type="number" placeholder="최대" value={c.max ?? ''} onChange={(e) => update((r) => { r.wanted[i]!.max = e.target.value === '' ? undefined : Number(e.target.value); })} />
                  <button className="link" onClick={() => update((r) => void r.wanted.splice(i, 1))}>삭제</button>
                </div>
              );
            })}
            <div className="field">
              <input placeholder="옵션 검색해서 추가 (예: 공속, ㅅㅅ, 악마, fcr)" value={statQuery} onChange={(e) => setStatQuery(e.target.value)} />
              {statResults.length > 0 && (
                <ul className="list">
                  {statResults.map((s) => {
                    const cond: ModCondition = { stat: s.stat, ...(s.param !== undefined ? { param: s.param } : {}) };
                    const pr = possibleRange(cleanRule(edit), cond);
                    return (
                      <li key={`${s.stat}/${s.param ?? ''}`} onClick={() => {
                        update((r) => void r.wanted.push({ ...cond, ...(pr ? { min: pr.max } : {}) }));
                        setStatQuery('');
                      }}>
                        <span>{t(s.label, mode)}</span>
                        <span className="tag">{pr ? `가능 ${range(pr.min, pr.max)}` : (edit.target.types ? '대상에 안 붙음' : s.stat)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="field">
              <label>소켓 (최소, 비우면 무관)</label>
              <input type="number" min={1} max={6} value={edit.sockets?.min ?? ''} onChange={(e) => update((r) => {
                r.sockets = e.target.value === '' ? undefined : { min: Number(e.target.value) };
              })} />
            </div>

            <div className="field">
              <label>용도·별칭 (예: 본넥, 패캐마흡링, 슬픔)</label>
              <input value={edit.use ?? ''} onChange={(e) => update((r) => { r.use = e.target.value || undefined; })} />
            </div>

            <div className="field">
              <label>참고 (조건 외 정보만 — 조건·티어는 쓰지 않음)</label>
              <textarea rows={2} value={edit.note ?? ''} onChange={(e) => update((r) => { r.note = e.target.value || undefined; })} />
            </div>

            {edit.extras?.length ? (
              <div className="field">
                <label>추가 옵션 (필수에 이 중 하나가 더 붙은 조합 — 순위별){edit.extrasOnly ? ' · 필수만으로는 해당 없음' : ''}</label>
                <ul className="extras">
                  {edit.extras.map((g, gi) => (
                    <li key={gi}>
                      <b>{g.tier}</b>{' '}
                      {g.any
                        .map((raw) => {
                          const o = extraOption(raw);
                          const parts = (o.wanted ?? []).map((c) => formatCondition(c, mode));
                          if (o.sockets?.min !== undefined) parts.push(formatSockets(o.sockets, mode));
                          return parts.join(' + ') + (o.tier && o.tier !== g.tier ? ` (${o.tier})` : '');
                        })
                        .join(' / ')}
                    </li>
                  ))}
                </ul>
                <p className="hint">추가 옵션은 규칙 파일(JSON)의 extras 에서 고칩니다. 여기서 저장해도 그대로 유지됩니다.</p>
              </div>
            ) : null}

            <h3>검증</h3>
            {!schema.ok && (
              <ul className="issues">{schema.errors.map((e) => <li key={e} className="err">{e}</li>)}</ul>
            )}
            {schema.ok && issues.length === 0 && <p className="ok">문제 없음</p>}
            <ul className="issues">
              {issues.map((x, i) => <li key={i} className={x.level === 'error' ? 'err' : 'warn'}>{x.path}: {x.message}</li>)}
            </ul>

            <h3>미리보기 — 대상 아이템에서 성립하는가</h3>
            {preview.length === 0 && <p className="hint">종류와 옵션을 넣으면 종류×등급별로 성립 여부를 보여 줍니다.</p>}
            {preview.map(({ typeCode, quality, check }) => (
              <div key={`${typeCode}/${quality}`} className={`card ${check.ok ? 'ok' : 'no'}`}>
                {t(typeLabel(catalog, typeCode), mode)} · {t(QUALITY_LABEL[quality]!, mode)} —{' '}
                {check.ok ? (
                  <span className="ok">
                    가능: {check.assignment!.map((s) =>
                      s.kind === 'affix' ? t(s.affix.affix.name, mode) : s.kind === 'sum' ? s.parts.map((p) => t(p.affix.affix.name, mode)).join(' + ') : s.kind === 'craft' ? '고정 옵션' : `스태프 모드(${t(catalog.skill(s.skillId)!.name, mode)})`,
                    ).filter((v, i2, a) => a.indexOf(v) === i2).join(' + ')}
                    {check.socketsVia === 'larzuk' && ` + 소켓 ${edit.sockets?.min} (라르주크)`}
                    {check.socketsVia === 'normal' && ` + 소켓 ${edit.sockets?.min} (드랍 소켓/라르주크)`}
                  </span>
                ) : check.socketsOk === false ? (
                  <span className="err">소켓 {edit.sockets?.min}개 불가</span>
                ) : check.conflict ? (
                  <span className="warn">각각은 되지만 같이 못 붙음 (개수 제한/같은 그룹)</span>
                ) : (
                  <span className="err">불가: {check.unmet.map((i) => formatCondition(edit.wanted[i]!, mode)).join(', ')}</span>
                )}
              </div>
            ))}
            {eligibility.length > 0 && (
              <>
                <h3>
                  베이스별 — 가능 {eligibility.filter((e) => e.ok).length} / 전체 {eligibility.length}
                </h3>
                <table className="affixes">
                  <thead>
                    <tr><th>베이스</th><th>등급</th><th>판정</th></tr>
                  </thead>
                  <tbody>
                    {eligibility.map((e) => (
                      <tr key={`${e.base.code}/${e.quality}`} className={e.ok ? 'valuable' : ''}>
                        <td>
                          {t(e.base.name, mode)} <span className="tag">{TIER_KO[e.base.tier ?? ''] ?? ''} · 베이스 레벨 {e.base.level} · 소켓 {e.base.maxSockets}{e.base.reqStr ? ` · 요구 힘 ${e.base.reqStr}` : ''}</span>
                        </td>
                        <td>{t(QUALITY_LABEL[e.quality]!, mode)}</td>
                        <td>
                          {e.ok ? (
                            <span className="ok">{e.minItemLevel ? `가능 (아이템 레벨 ${e.minItemLevel}+)` : '가능'}</span>
                          ) : e.reason === 'ethereal' ? (
                            <span className="err">불가 — 에테리얼 불가 베이스</span>
                          ) : e.reason === 'excluded' ? (
                            <span className="err">불가 — 제외 종류</span>
                          ) : e.reason === 'craft' ? (
                            <span className="err">불가 — 이 베이스로 만드는 크래프트 레시피 없음</span>
                          ) : e.reason === 'hands' ? (
                            <span className="err">{edit.target.twoHanded ? '불가 — 한손 무기' : '불가 — 양손 무기'}</span>
                          ) : e.reason === 'sockets' ? (
                            <span className="err">불가 — 베이스 소켓 부족</span>
                          ) : (
                            <span className="err">불가 — 옵션 조합</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}

/** 편집 중 생긴 undefined 필드 제거 (스키마는 strict) */
function cleanRule(r: Rule): Rule {
  return JSON.parse(JSON.stringify(r)) as Rule;
}
function cleanRules(rs: Rule[]): unknown {
  return JSON.parse(JSON.stringify(rs));
}
