import {
  appraise,
  flattenStats,
  notValuableFor,
  notesFor,
  quickAppraise,
  searchRunewords,
  groupHits,
  type TypeNote,
  type NotValuableEntry,
  searchItems,
  typeLabel,
  type AffixQuality,
  type ItemQuality,
  uniqueDefense,
  uniqueStats,
  uniquesFor,
  type DisplayMode,
  type ItemSearchResult,
  type ModCondition,
  type PossibleAffix,
  type Rule,
} from '@jupjup/core';
import { QUALITY_COLOR, slotRows, slotRowTitle, type SlotRow } from '@jupjup/ui-core';
import { useEffect, useMemo, useState } from 'react';
import notValuableJson from '../../../../packages/rules/not-valuable.json';
import notesJson from '../../../../packages/rules/notes.json';
import { catalog } from '../data';

const NOT_VALUABLE = notValuableJson as NotValuableEntry[];
const NOTES = notesJson as TypeNote[];
import { COLOR_LABEL, formatCondition, formatMods, formatStat, QUALITY_LABEL, baseTier, familyLines, ruleConditions, ruleHow, runewordView, t, uniqueOptions } from '../format';

export interface RuleDraft {
  types: string[];
  qualities: ItemQuality[];
  wanted: ModCondition[];
}

interface Props {
  mode: DisplayMode;
  rules: Rule[];
  onCreateRule(draft: RuleDraft): void;
}

const QUALITIES: ItemQuality[] = ['magic', 'rare', 'crafted', 'normal', 'superior', 'set', 'unique'];

export function AppraiseView({ mode, rules, onCreateRule }: Props) {
  const [query, setQuery] = useState('');
  const [item, setItem] = useState<ItemSearchResult | null>(null);
  const [quality, setQuality] = useState<ItemQuality>('magic');
  const [ilvl, setIlvl] = useState('');
  const [onlyValuable, setOnlyValuable] = useState(false);

  // 키워드 한 줄 ("매직 모너크"): 등급·에테 단어를 떼고 아이템을 찾아 쓸모있는 옵션만
  const quick = useMemo(() => quickAppraise(catalog, rules, query), [query, rules]);
  const runewords = useMemo(() => searchRunewords(catalog, query).slice(0, 8).map((rw) => runewordView(rw, rules, mode)), [query, rules, mode]);
  const found = useMemo(() => (quick.query.text ? searchItems(catalog, quick.query.text) : []), [quick.query.text]);
  useEffect(() => {
    if (quick.query.quality) setQuality(quick.query.quality);
    if (quick.items.length === 1) setItem(quick.items[0]!);
  }, [quick]);

  const result = useMemo(() => {
    if (!item) return null;
    const itemLevel = ilvl ? Number(ilvl) : undefined;
    return appraise(catalog, rules, {
      ...(item.kind === 'base' ? { baseCode: item.code } : { typeCode: item.code }),
      quality,
      ...(itemLevel ? { itemLevel } : {}),
    });
  }, [item, quality, ilvl, rules]);

  const ruleTypes = item ? [item.kind === 'base' ? item.typeCode! : item.code] : [];

  const affixRow = (p: PossibleAffix) => {
    const valuable = result?.valuableAffixes.get(p.affix.id);
    if (onlyValuable && !valuable) return null;
    const stats = flattenStats(p.mods);
    const notes = result
      ? stats.flatMap((s) => notValuableFor(NOT_VALUABLE, result.possible.types, quality, s.stat, s.param))
      : [];
    return (
      <tr key={p.affix.id} className={valuable ? 'valuable' : ''}>
        <td className="name">
          {t(p.affix.name, mode)}
          {p.affix.transformColor && (
            <div className="tag" title={p.affix.transformColor}>
              🎨 {COLOR_LABEL[p.affix.transformColor] ?? p.affix.transformColor}
            </div>
          )}
        </td>
        <td>
          {formatMods(p.mods, mode)}
          {valuable && <div className="tag ok">규칙: {valuable.join(', ')}</div>}
          {notes.map((n) => (
            <div key={n.id} className="tag muted">값어치 없음: {n.reason}</div>
          ))}
        </td>
        <td className="lvl">
          alvl {p.affix.level}
          {p.affix.maxLevel ? `~${p.affix.maxLevel}` : ''}
          {p.itemLevel && <div>ilvl {p.itemLevel.min}+</div>}
        </td>
        <td>
          <button
            className="link"
            title="이 옵션으로 규칙 만들기"
            onClick={() =>
              onCreateRule({
                types: ruleTypes,
                qualities: [quality],
                wanted: stats.map((s) => ({
                  stat: s.stat,
                  min: s.max,
                  ...(s.param !== undefined ? { param: s.param } : {}),
                })),
              })
            }
          >
            규칙+
          </button>
        </td>
      </tr>
    );
  };

  return (
    <main className="layout">
      <section className="panel">
        <h2>감정할 아이템</h2>
        <div className="field">
          <label>등급 + 아이템 (예: 매직 모너크, 레어 반지, 노멀 에테 콜로서스 블레이드)</label>
          <input autoFocus placeholder="매직 모너크" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {runewords.length > 0 && (
          <div className="quick">
            {runewords.map((v) => (
              <div key={v.name} className="card runeword">
                <b>{v.name}</b> <span className="slot larzuk">{v.sockets}소켓</span>{' '}
                {v.types.map((x) => (
                  <span key={x} className="slot prefix">{x}</span>
                ))}
                {v.excluded.map((x) => (
                  <span key={x} className="slot">{x} 제외</span>
                ))}
                {v.patch && <span className="muted"> · {v.patch}</span>}
                <div className="runes">{v.runes.join(' · ')}</div>
                <ul className="opts">
                  {v.options.map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ul>
                <div className="muted">뼈대</div>
                {v.bases.length ? (
                  <ul className="opts">
                    {v.bases.map((b, i) => (
                      <li key={i} title={[b.full, b.note].filter(Boolean).join('\n')}>
                        <b>{[b.item, b.quality].filter(Boolean).join(' · ')}</b> — {b.conditions.join(' + ')}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="muted">등록된 뼈대 규칙 없음 — {v.types.join('·')} {v.sockets}소켓이면 가능</div>
                )}
              </div>
            ))}
          </div>
        )}
        {quick.groups.length > 0 && (
          <div className="quick">
            {quick.groups.map((g) => {
              const sel = item?.kind === g.item.kind && item.code === g.item.code && quality === g.quality;
              return (
                <div
                  key={`${g.item.kind}:${g.item.code}:${g.quality}`}
                  className={`card ${sel ? 'sel' : ''}`}
                  onClick={() => {
                    setItem(g.item);
                    setQuality(g.quality);
                  }}
                >
                  <b>
                    {t(g.item.label, mode)}
                  </b>
                  <QualityBadge quality={g.quality} mode={mode} />
                  {baseTier(g.item) && <span className="slot">{baseTier(g.item)}</span>}
                  {g.unique?.setName && <span className="muted"> · {t(g.unique.setName, mode)}</span>}
                  {g.hits.length === 0 && <div className="muted">쓸모있는 옵션 없음</div>}
                  {g.unique && (
                    <ul className="opts" title="고정 옵션">
                      {uniqueOptions(g.unique, mode).map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  )}
                  {groupHits(g.hits).map((f) => {
                    const { core, extras } = familyLines(f, mode);
                    const bySlot = g.quality !== 'rare' && g.quality !== 'crafted';
                    const all = [...(f.root ? [f.root] : []), ...f.variants];
                    const use = all.find((h) => h.rule.use)?.rule.use;
                    return (
                      <div key={all[0]!.rule.id} className="family" title={[...new Set(all.map((h) => h.rule.note).filter(Boolean))].join('\n')}>
                        {use && <b>{use}</b>}
                        <SlotRows part="core" rooted={!!f.root} rows={slotRows(core.map((c) => [c]), { bySlot })} />
                        <SlotRows part="extra" rooted={!!f.root} rows={slotRows(extras, { bySlot })} />
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
        {quick.groups.length === 0 && quick.query.text && quick.items.length > 0 && (
          <p className="muted">쓸모있는 옵션 없음 — 아래에서 아이템을 골라 전체 옵션을 볼 수 있습니다.</p>
        )}
        {found.length > 0 && quick.groups.length === 0 && (
          <ul className="list">
            {found.map((f) => (
              <li
                key={`${f.kind}:${f.code}`}
                className={item?.kind === f.kind && item.code === f.code ? 'sel' : ''}
                onClick={() => setItem(f)}
              >
                <span>{t(f.label, mode)}</span>
                <span className="tag">
                  {f.kind === 'type' ? '종류' : t(typeLabel(catalog, f.typeCode!), mode)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="field" style={{ marginTop: 12 }}>
          <label>등급</label>
          <div className="row">
            {QUALITIES.map((q) => (
              <label key={q} className="row">
                <input type="radio" checked={quality === q} onChange={() => setQuality(q)} /> {t(QUALITY_LABEL[q]!, mode)}
              </label>
            ))}
          </div>
        </div>
        <div className="field">
          <label>아이템 레벨 (ilvl, 선택 — 베이스를 골랐을 때만 적용)</label>
          <input type="number" min={1} max={99} value={ilvl} onChange={(e) => setIlvl(e.target.value)} />
        </div>
        <label className="row">
          <input type="checkbox" checked={onlyValuable} onChange={(e) => setOnlyValuable(e.target.checked)} /> 규칙에 걸리는 옵션만
        </label>
      </section>

      <section className="panel">
        {!result ? (
          <p className="muted">왼쪽에서 아이템을 고르면 붙을 수 있는 옵션과 돈 되는 조합을 보여 줍니다.</p>
        ) : (
          <>
            <h2>
              {t(item!.label, mode)}
              <QualityBadge quality={quality} mode={mode} />
              {baseTier(item!) && <span className="slot">{baseTier(item!)}</span>}
              {result.possible.affixLevel !== undefined && <span className="tag"> (alvl {result.possible.affixLevel})</span>}
            </h2>
            {result.possible.notes.map((n) => (
              <p key={n} className="warn">{n}</p>
            ))}
            {notesFor(NOTES, result.possible.types, quality).map((n) => (
              <p key={n.id} className="hint">📌 {n.note}</p>
            ))}

            <h3>규칙 판정</h3>
            {result.rules.length === 0 && <p className="muted">이 아이템에 해당하는 규칙이 없습니다.</p>}
            {result.rules.map(({ rule, check }) => (
              <div key={rule.id} className={`card ${check.ok ? 'ok' : 'no'}`}>
                <span className={`badge ${rule.tier}`}>{rule.tier}</span> <b>{rule.id}</b>{' '}
                {check.ok ? <span className="ok">가능</span> : check.conflict ? <span className="warn">조건끼리 같이 못 붙음</span> : <span className="err">불가</span>}
                <div className="hint">
                  {rule.wanted.map((c, i) => (
                    <span key={i} className={check.unmet.includes(i) ? 'err' : ''}>
                      {i > 0 && ' + '}
                      {formatCondition(c, mode)}
                    </span>
                  ))}
                  {rule.target.items && <span>[{rule.target.items.map((k) => t(catalog.text(k) ?? { ko: k, en: k }, mode)).join(', ')}] </span>}
                  {rule.target.ethereal && <span title="에테리얼"> + 에테</span>}
                  {rule.defense && (
                    <span className={check.uniques?.some((u) => u.defenseOk) === false ? 'err' : ''}>
                      {' '}+ 방어 {rule.defense.min}+{rule.defense.upgraded ? ' (업그레이드 후)' : ''}
                      {check.uniques?.map((u) => u.defense && ` [${u.defense.min}~${u.defense.max}]`)}
                    </span>
                  )}
                  {rule.sockets?.min !== undefined && (
                    <span className={check.socketsOk === false ? 'err' : ''}>
                      {' '}+ {rule.sockets.orNone ? '노솟 또는 ' : ''}{rule.sockets.min}{rule.sockets.max !== undefined && rule.sockets.max !== rule.sockets.min ? `~${rule.sockets.max}` : ''}소켓{check.socketsVia === 'larzuk' ? ' (라르주크)' : check.socketsVia === 'normal' ? ' (드랍 소켓/라르주크)' : ''}
                    </span>
                  )}
                </div>
                {rule.use && <div className="hint">용도: {rule.use}</div>}
                {rule.note && <div className="hint">{rule.note}</div>}
              </div>
            ))}

            {(quality === 'set' || quality === 'unique') && (
              <>
                <h3>{t(QUALITY_LABEL[quality]!, mode)} 아이템 (고정 옵션 · 굴림 범위)</h3>
                {uniquesFor(catalog, item!.kind === 'base' ? { baseCode: item!.code } : { typeCode: item!.code }, quality).map((u) => {
                  const d = uniqueDefense(catalog, u);
                  const up = uniqueDefense(catalog, u, { upgraded: true });
                  const eth = uniqueDefense(catalog, u, { upgraded: true, ethereal: true });
                  return (
                    <div key={u.id} className="card">
                      <b>{t(u.name, mode)}</b>
                      {u.setName && <span className="tag"> ({t(u.setName, mode)})</span>}{' '}
                      <span className="muted">{t(catalog.base(u.baseCode)?.name ?? { ko: u.baseCode, en: u.baseCode }, mode)} · 요구 레벨 {u.levelReq}</span>
                      <div className="hint">{uniqueStats(catalog, u).map((s) => formatStat(s, mode)).join(', ')}</div>
                      {d && (
                        <div className="hint">
                          방어 {d.min}~{d.max}
                          {up && up.baseCode !== u.baseCode && ` · 업그레이드(${t(catalog.base(up.baseCode)!.name, mode)}) ${up.min}~${up.max}`}
                          {eth && ` · 에테+업글 ${eth.min}~${eth.max}`}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            <h3>
              접두사 {result.possible.prefixes.length} · 접미사 {result.possible.suffixes.length} · 최대 접두{' '}
              {result.possible.limits.prefix}/접미 {result.possible.limits.suffix}/합계 {result.possible.limits.total}
            </h3>
            <table className="affixes">
              <thead>
                <tr><th>접두사</th><th>옵션</th><th>레벨</th><th /></tr>
              </thead>
              <tbody>{result.possible.prefixes.map(affixRow)}</tbody>
              <thead>
                <tr><th>접미사</th><th>옵션</th><th>레벨</th><th /></tr>
              </thead>
              <tbody>{result.possible.suffixes.map(affixRow)}</tbody>
              {result.possible.autoMods.length > 0 && (
                <>
                  <thead>
                    <tr><th>오토 모드 (택1, 별도)</th><th>옵션</th><th>레벨</th><th /></tr>
                  </thead>
                  <tbody>{result.possible.autoMods.map(affixRow)}</tbody>
                </>
              )}
            </table>

            {result.possible.staffMods && (
              <>
                <h3>
                  스태프 모드 (클래스 스킬 +{result.possible.staffMods.level.min}~{result.possible.staffMods.level.max}, 최대{' '}
                  {result.possible.staffMods.maxCount}개)
                </h3>
                <table className="affixes">
                  <tbody>
                    {result.possible.staffMods.skills.map((sk) => {
                      const valuable = result.valuableSkills.get(sk.id);
                      if (onlyValuable && !valuable) return null;
                      return (
                        <tr key={sk.id} className={valuable ? 'valuable' : ''}>
                          <td className="name">{t(sk.name, mode)}</td>
                          <td>
                            트리 {sk.tree} · 요구 레벨 {sk.reqLevel}
                            {valuable && <div className="tag ok">규칙: {valuable.join(', ')}</div>}
                          </td>
                          <td />
                          <td>
                            <button
                              className="link"
                              onClick={() =>
                                onCreateRule({
                                  types: ruleTypes,
                                  qualities: [quality],
                                  wanted: [{ stat: 'item_singleskill', param: sk.id, min: 3 }],
                                })
                              }
                            >
                              규칙+
                            </button>
                          </td>
                        </tr>
                      );
                    })}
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

/** 등급 뱃지 — 게임 아이템 이름 색 (매직 파랑, 레어 노랑, 세트 초록, 유니크 황토, 일반 흰색) */
function QualityBadge({ quality, mode }: { quality: string; mode: DisplayMode }) {
  const c = QUALITY_COLOR[quality];
  return (
    <span className="slot quality" style={c ? ({ '--q-light': c.light, '--q-dark': c.dark } as React.CSSProperties) : undefined}>
      {t(QUALITY_LABEL[quality]!, mode)}
    </span>
  );
}

/** 접사 종류별 한 줄: "핵심 [접미] a · b" (레어는 종류 없이 한 줄) */
function SlotRows({ part, rooted, rows }: { part: 'core' | 'extra'; rooted: boolean; rows: SlotRow[] }) {
  return (
    <>
      {rows.map((r) => (
        <div key={r.slot} className="slotrow">
          <span className={`muted rowtitle ${r.slot}`}>{slotRowTitle(r, part, rooted)}</span>{' '}
          {r.items.map((x, i) => (
            <span key={x.text} title={x.full} className={x.element ? `el ${x.element}` : undefined}>
              {i > 0 && ' · '}
              {x.text}
            </span>
          ))}
        </div>
      ))}
    </>
  );
}
