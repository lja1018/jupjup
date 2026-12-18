import {
  appraise,
  flattenStats,
  notValuableFor,
  notesFor,
  RECORD_IDLE_MS,
  searchAppraise,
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
import { appraiseScreen, copyName, favoriteToggle, historySections, traderieActions, type ResultGroup, type TraderieFilter } from '@jupjup/ui-core';
import { PinnedNote } from './PinnedNote';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import notValuableJson from '../../../../packages/rules/not-valuable.json';
import notesJson from '../../../../packages/rules/notes.json';
import { catalog } from '../data';

const NOT_VALUABLE = notValuableJson as NotValuableEntry[];
const NOTES = notesJson as TypeNote[];
import { COLOR_LABEL, CRAFT_LABEL, formatCondition, formatDefense, formatEthereal, formatMods, formatSockets, formatStats, modNames, QUALITY_LABEL, baseTier, statNames, t, uniqueSummary } from '../format';
import { Copyable } from '../Copyable';
import { FavoriteButton, HistoryList, historyStore } from '../history';
import { CraftCard, ItemCard, OpenLinks, QualityBadge, RuneCard, RunewordCard } from './ResultCards';

export interface RuleDraft {
  types: string[];
  qualities: ItemQuality[];
  wanted: ModCondition[];
}

interface Props {
  mode: DisplayMode;
  rules: Rule[];
  /** 트레더리 판매 목록 조건 (상단 설정) */
  traderie: TraderieFilter;
  /** 있을 때만 '규칙+' 버튼을 보인다 (지금은 규칙 편집기를 노출하지 않아 넘기지 않음) */
  onCreateRule?: (draft: RuleDraft) => void;
}

const QUALITIES: ItemQuality[] = ['magic', 'rare', 'crafted', 'normal', 'superior', 'set', 'unique'];

export function AppraiseView({ mode, rules, traderie, onCreateRule }: Props) {
  const [query, setQuery] = useState('');
  const [item, setItem] = useState<ItemSearchResult | null>(null);
  const [quality, setQuality] = useState<ItemQuality>('magic');
  const [ilvl, setIlvl] = useState('');
  const [onlyValuable, setOnlyValuable] = useState(false);

  // 키워드 한 줄 ("매직 모너크"): 등급·에테 단어를 떼고 아이템을 찾아 쓸모있는 옵션만
  const search = useMemo(() => searchAppraise(catalog, rules, query), [query, rules]);
  const { quick } = search;
  // 화면 구성 (룬워드 → 아이템 × 등급별 규칙 묶음) — Raycast 와 같은 레이아웃
  const screen = useMemo(() => appraiseScreen(catalog, { query, rules, notes: NOTES, mode, search, traderie }), [query, rules, mode, search, traderie]);
  const history = useSyncExternalStore(historyStore.subscribe, historyStore.get);
  const input = useRef<HTMLInputElement>(null);
  const hasResults = screen.groups.length > 0;
  const toggle = favoriteToggle(history, query, hasResults);
  useEffect(() => {
    if (!query.trim()) return historyStore.endTyping();
    if (!hasResults) return;
    const id = setTimeout(() => historyStore.record(query, 'idle'), RECORD_IDLE_MS);
    return () => clearTimeout(id);
  }, [query, hasResults]);
  const found = useMemo(() => (quick.items.length ? searchItems(catalog, quick.query.text) : []), [quick]);
  useEffect(() => {
    if (quick.query.quality) setQuality(quick.query.quality);
    // 결과가 하나뿐이면 그 등급으로 ("강타장" → 크래프트 장갑)
    else if (quick.items.length === 1 && quick.groups.length === 1) setQuality(quick.groups[0]!.quality);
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

  // 세트·유니크 베이스를 골랐으면 그 베이스의 아이템 — 특정 아이템 설명(자해의 가지 등)용
  const uniqueKeys = item?.kind === 'base' && (quality === 'set' || quality === 'unique') ? uniquesFor(catalog, { baseCode: item.code }, quality).map((u) => u.key) : [];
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
          <Copyable text={copyName(p.affix.name, mode)}>{t(p.affix.name, mode)}</Copyable>
          {p.affix.transformColor && (
            <div className="tag" title={p.affix.transformColor}>
              🎨 {COLOR_LABEL[p.affix.transformColor] ?? p.affix.transformColor}
            </div>
          )}
        </td>
        <td>
          <Copyable text={modNames(p.mods, mode)}>{formatMods(p.mods, mode)}</Copyable>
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
          {onCreateRule && (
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
          )}
        </td>
      </tr>
    );
  };

  /** 결과 묶음 하나 → 카드 */
  const groupCards = (g: ResultGroup) => {
    if (g.kind === 'item') {
      const sel = g.actions.some((a) => a.id === 'select' && item?.kind === a.payload.item.kind && item.code === a.payload.item.code && quality === a.payload.quality);
      return (
        <ItemCard
          group={g}
          selected={sel}
          onSelect={(s) => {
            setItem(s.item);
            setQuality(s.quality);
          }}
        />
      );
    }
    const Card = { runes: RuneCard, runewords: RunewordCard, crafts: CraftCard }[g.kind];
    return (
      <>
        {/* 룬워드 이름으로 찾은 묶음은 카드만으로 알아볼 수 있어 제목을 안 붙인다 */}
        {(g.kind === 'crafts' || g.header.subtitle) && (
          <h3>
            {g.header.title} {g.header.subtitle}
          </h3>
        )}
        {g.empty && <p className="muted">{g.empty.description}</p>}
        {g.items.map((x) => (
          <Card key={x.key} item={x} />
        ))}
      </>
    );
  };

  return (
    <main className="layout">
      <section className="panel">
        <h2>감정할 아이템</h2>
        <div className="field">
          <label>등급 + 아이템 (예: 매직 모너크, 레어 반지, 노멀 에테 콜로서스 블레이드)</label>
          <div className="search-line">
            <input ref={input} autoFocus placeholder="매직 모너크" value={query} onChange={(e) => setQuery(e.target.value)} />
            {toggle && <FavoriteButton {...toggle} />}
          </div>
        </div>
        {!query.trim() && (
          <HistoryList
            sections={historySections(history)}
            onPick={(q) => {
              setQuery(q);
              input.current?.focus();
            }}
          />
        )}
        {/* 묶음 순서는 ui-core 가 정한다 */}
        {screen.groups.map((g) => (
          <div key={g.key} className="quick" onClick={() => historyStore.record(query, 'used')}>
            {groupCards(g)}
          </div>
        ))}
        {screen.empty && query.trim() && quick.items.length === 0 && (
          <p className="muted">
            {screen.empty.title} {screen.empty.description}
          </p>
        )}
        {screen.empty?.suggestions && (
          <div className="row">
            {screen.empty.suggestions.map((a) => (
              <button key={a.payload} onClick={() => setQuery(a.payload)}>
                {a.label}
              </button>
            ))}
          </div>
        )}
        {quick.groups.length === 0 && quick.query.text && quick.items.length > 0 && (
          <p className="muted">{screen.empty?.title ?? '쓸모있는 옵션 없음'} — 아래에서 아이템을 골라 전체 옵션을 볼 수 있습니다.</p>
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
              <Copyable text={copyName(item!.label, mode)}>{t(item!.label, mode)}</Copyable>
              <QualityBadge quality={quality} text={t(QUALITY_LABEL[quality]!, mode)} />
              {baseTier(item!) && <span className="slot">{baseTier(item!)}</span>}
              {result.possible.affixLevel !== undefined && <span className="tag"> (alvl {result.possible.affixLevel})</span>}
            </h2>
            {result.possible.notes.map((n) => (
              <p key={n} className="warn">{n}</p>
            ))}
            {notesFor(NOTES, result.possible.types, quality, uniqueKeys).map((n) => (
              <PinnedNote key={n.id} note={n.note} />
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
                  {rule.target.crafts && <span> + {rule.target.crafts.map((f) => t(CRAFT_LABEL[f], mode)).join('/')}</span>}
                  {rule.target.ethereal && <span title={formatEthereal(mode)}> + {formatEthereal(mode, true)}</span>}
                  {rule.defense && (
                    <span className={check.uniques?.some((u) => u.defenseOk) === false ? 'err' : ''}>
                      {' '}+ {formatDefense(`${rule.defense.min}+`, mode)}{rule.defense.upgraded ? ' (업그레이드 후)' : ''}
                      {check.uniques?.map((u) => u.defense && ` [${u.defense.min}~${u.defense.max}]`)}
                    </span>
                  )}
                  {rule.sockets?.min !== undefined && (
                    <span className={check.socketsOk === false ? 'err' : ''}>
                      {' '}+ {formatSockets(rule.sockets, mode)}{check.socketsVia === 'larzuk' ? ' (라르주크)' : check.socketsVia === 'normal' ? ' (드랍 소켓/라르주크)' : ''}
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
                      <b><Copyable text={copyName(u.name, mode)}>{t(u.name, mode)}</Copyable></b>
                      {u.setName && <span className="tag"> ({t(u.setName, mode)})</span>}{' '}
                      <span className="muted">{t(catalog.base(u.baseCode)?.name ?? { ko: u.baseCode, en: u.baseCode }, mode)} · 요구 레벨 {u.levelReq}</span>
                      <OpenLinks actions={traderieActions(u, traderie, mode)} />
                      <div className="hint"><Copyable text={statNames(uniqueStats(catalog, u), mode)}>{uniqueSummary(u, mode)}</Copyable></div>
                      {d && (
                        <div className="hint">
                          {formatDefense(`${d.min}~${d.max}`, mode)}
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
                          <td className="name"><Copyable text={copyName(sk.name, mode)}>{t(sk.name, mode)}</Copyable></td>
                          <td>
                            트리 {sk.tree} · 요구 레벨 {sk.reqLevel}
                            {valuable && <div className="tag ok">규칙: {valuable.join(', ')}</div>}
                          </td>
                          <td />
                          <td>
                            {onCreateRule && (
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
                            )}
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
