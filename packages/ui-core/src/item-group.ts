import { groupHits, notesFor, type HitFamily, type QuickGroup } from '@jupjup/core';
import { nameTone } from './card-style';
import { COMBO_TYPES, comboCard, comboCompare, comboUses, type ComboUse } from './combo-card';
import type { DefenseLines } from './defense-lines';
import { copyName, QUALITY_LABEL, t, type ConditionLine } from './format';
import { baseCount, compareCard, emptyCard, noteTexts, uniqueNotes } from './item-card';
import { ALONE, PAIR_TYPES, pairCard, pairRows, pairsOnly } from './pair-card';
import type { ItemParts } from './item-parts';
import type { EmptyState, ResultGroup, ResultItem, Row, Section } from './layout';
import { noteOutline, pinnedLines } from './note-lines';
import { createRuleCards } from './rule-cards';
import { createRuleGroups } from './rule-groups';
import { NO_RUNEWORD_RULE } from './runeword-base-empty';
import type { ScreenContext } from './screen-context';
import { NO_OPTIONS, UNREGISTERED, type ScreenEmpty } from './screen-empty';
import { traderieActions } from './traderie';

const withoutMark = <T extends { marked?: unknown }>({ marked: _, ...rest }: T) => rest;

/** 결과 묶음 하나 (아이템 × 등급) */
export function createItemGroup(ctx: ScreenContext, parts: ItemParts, defenses: DefenseLines, { inSubtypes }: ScreenEmpty) {
  const { catalog, rules, notes, mode, traderie, quick, fmt } = ctx;
  const { targetBases, itemImages, isEthereal, uniqueHead, fixedSection, setBonusSections } = parts;
  const { defenseHead } = defenses;
  const groups = createRuleGroups(ctx);
  const { mergeFamilies, combineUses, onlyOneLeft, nestUses } = groups;
  const { comboItem, familyItem } = createRuleCards(ctx, parts, defenses, groups);

  /** 아이템 × 등급 하나 */
  function itemGroup(g: QuickGroup): ResultGroup {
    const tier = fmt.baseTier(g.item);
    const quality = t(QUALITY_LABEL[g.quality]!, mode);
    // 매직으로만 나오는 종류(부적)는 등급이 하나뿐이라 안 보여 준다 (사용자 2026-12-13)
    const itemType = g.item.kind === 'type' ? g.item.code : g.item.typeCode;
    const magicOnly = g.quality === 'magic' && !!itemType && !!catalog.itemType(itemType)?.alwaysMagic && !catalog.itemType(itemType)?.canBeRare;
    const typeNotes = notesFor(notes, g.types, g.quality, g.unique ? [g.unique.key] : [], g.item.kind === 'base' && !!catalog.base(g.item.code)?.weapon?.twoHanded);
    const unused = typeNotes.some((n) => n.unused);
    // "매직 신발: 밸류 판별 규칙 미등록." 같은 메모는 UNREGISTERED 표시와 같은 말이라 뺀다 (메모 원문은 그대로)
    const pinned: Row[] = typeNotes.filter((n) => !/밸류 판별 규칙 미등록\.?$/.test(n.note)).map((n) => {
      const o = noteOutline(n.note);
      return { text: o.head, tone: 'pinned', ...(o.items.length ? { children: o.items.map((text) => ({ text })) } : {}) };
    });
    const sections: Section[] = [];
    if (g.unique?.setName) sections.push({ role: 'set', title: '세트', rows: [{ text: t(g.unique.setName, mode) }] });
    if (g.unique) sections.push(fixedSection(g.unique), ...setBonusSections(g.unique));
    const title = `${magicOnly ? '' : `${quality} `}${t(g.item.label, mode)}`;
    const listMode = mode === 'both' ? 'ko' : mode;
    const compareTitle = `${magicOnly ? '' : `${t(QUALITY_LABEL[g.quality]!, listMode)} `}${t(g.item.label, listMode)}`;
    const unknown = { title: g.unique ? t(g.unique.name, mode) : title, mark: UNREGISTERED };
    const empty: EmptyState | undefined = g.hits.length
      ? undefined
      : quick.runewordBase
        ? { ...unknown, description: NO_RUNEWORD_RULE, sections: pinned.length ? [{ role: 'notes', title: '참고', rows: pinned }] : [] }
        : {
            // 사용 안 함으로 확정했으면 성립 안 하는 규칙 수보다 그 안내가 먼저
            ...(unused
              ? { title: NO_OPTIONS, description: '사용하는 것 없음 (확정).' }
              : g.ruleCount
                ? { title: NO_OPTIONS, description: `규칙 ${g.ruleCount}개 중 성립하는 것 없음.` }
                : ((g.unique ? undefined : inSubtypes([g.item], g.quality)) ?? unknown)),
            sections: pinned.length ? [{ role: 'notes', title: '참고', rows: pinned }] : [],
          };
    const bases = targetBases(g, g.hits.map((h) => h.rule));
    const rulesOf = (fs: HitFamily[]) => fs.flatMap((f) => [...(f.root ? [f.root] : []), ...f.variants]).map((h) => h.rule);
    const families = nestUses(combineUses(mergeFamilies(groupHits(g.hits))), (fs) => targetBases(g, rulesOf(fs))).map(({ units, nested, order }) => ({ order, ...(units.length > 1 || onlyOneLeft(units[0]!) ? comboItem(g, units, pinned, tier) : familyItem(g, units[0]!, pinned, tier, nested)) }));
    const sources = families.flatMap((x) => x.sources.map((source, i) => ({ source, at: x.order[i]! }))).sort((a, b) => a.at - b.at).map((x) => x.source);
    // 부적·매직 주얼·매직 반지: 접미마다 한 줄씩 늘어놓지 않고 카드 한 장에 모두 (사용자 2026-12-28)
    const pairType = magicOnly || (g.quality === 'magic' && !!itemType && PAIR_TYPES.has(itemType));
    const pairs = pairType && families.length && pairsOnly(sources) ? pairRows(g.hits.map((h) => fmt.ruleConditions(h.rule, listMode, h.check).map((c) => (h.rule.popular ? { ...c, popular: true as const } : c))), listMode) : undefined;
    // 레어 주얼: 필수 + 조합 표 (사용자 2026-12-31)
    const combos = g.quality === 'rare' && !!itemType && COMBO_TYPES.has(itemType) && g.hits.length ? comboUses(g.hits.map((h) => ({ rule: h.rule, lines: fmt.ruleConditions(h.rule, listMode, h.check) })), rules, listMode) : undefined;
    if (empty) empty.card = emptyCard(g.unique ? { ...uniqueHead(g.unique), ...withoutMark(defenseHead(g, g.unique)), ethereal: isEthereal(g) } : { images: itemImages(g), ethereal: isEthereal(g), ...withoutMark(defenseHead(g)), names: [{ text: title, copy: copyName(g.item.label, mode), tone: nameTone(g.quality) }], details: [...(tier ? [tier] : []), ...(empty.mark ? [empty.mark] : [])] }, [empty.mark ? '' : empty.title, empty.description ?? ''].filter(Boolean), [...sections.filter((s) => s.role === 'fixed').map(bare).map(({ title: heading, ...s }): Section => (empty.mark ? s : { ...s, title: heading! })), ...sections.filter((s) => s.role === 'setBonus'), ...(empty.sections ?? [])]);
    const pairItem = (rows: NonNullable<typeof pairs>): ResultItem => {
      const shared = pinnedLines(pinned);
      const own = uniqueNotes([...shared, ...sources.flatMap(noteTexts)]).slice(shared.length);
      const card = pairCard(rows, itemImages(g), { text: t(g.item.label, listMode), tone: nameTone(g.quality), copy: copyName(g.item.label, mode) }, [...shared, ...own], listMode);
      const noteRows: Row[] = [...own.map((text) => ({ text })), ...pinned];
      return {
        key: `${g.item.code}:pairs`,
        title: compareTitle,
        accessories: [],
        detail: [{ role: 'core', rows: rows.map((r) => ({ text: r.alone ? ALONE : r.heads.map((c) => c.text).join(' · '), tags: r.options.map((o) => ({ text: o.map((c) => c.text).join(' + '), full: o.map((c) => c.full).join(' + '), copy: o.map((c) => c.name).join(' + '), tone: 'slot.all' as const })) })) }, ...(noteRows.length ? [{ role: 'notes' as const, title: '참고', rows: noteRows }] : [])],
        card,
        actions: [],
      };
    };
    const comboTableItem = (u: ComboUse): ResultItem => {
      const texts = (cs: ConditionLine[], k: 'text' | 'full' | 'name' = 'text') => cs.map((c) => c[k]).join(' + ');
      return {
        key: `${g.item.code}:combo:${u.use}`,
        title: u.use,
        ...(u.note ? { subtitle: u.note } : {}),
        accessories: [{ text: `${u.rows.reduce((n, r) => n + r.options.length, 0)}종`, full: '필수 옵션 조합 수', tone: 'muted' }],
        detail: [
          { role: 'use', title: '용도', rows: [{ text: u.use }, ...(u.note ? [{ text: u.note }] : [])] },
          { role: 'core', rows: u.rows.map((r) => ({ text: texts(r.head), tags: r.options.map((o) => ({ text: texts(o), full: texts(o, 'full'), copy: texts(o, 'name'), tone: 'slot.all' as const })) })) },
          ...(pinned.length ? [{ role: 'notes' as const, title: '참고', rows: pinned }] : []),
        ],
        card: comboCard(u, itemImages(g), nameTone(g.quality), copyName(g.item.label, mode), pinnedLines(pinned), listMode),
        actions: [{ id: 'copy', label: '핵심 옵션 복사', payload: u.rows.flatMap((r) => r.options.map((o) => texts([...r.head, ...o]))).join(' / ') }],
      };
    };
    const compare = combos
      ? combos.length > 1 && { count: `${combos.length}가지`, card: comboCompare(combos, compareTitle, nameTone(g.quality), listMode) }
      : families.length > 1 && !pairs && { count: `${sources.length}가지`, card: compareCard(sources, compareTitle, g.quality === 'magic', nameTone(g.quality), listMode, defenseHead(g, g.unique, g.hits.map((h) => h.rule), true).defense) };
    return {
      // 같은 베이스가 유니크 이름과 베이스로 함께 나올 수 있어(샤코) 세트·유니크는 그 아이템까지 적는다
      key: [g.item.kind, g.item.code, g.quality, ...(g.unique ? [g.unique.key] : [])].join(':'),
      kind: 'item',
      header: {
        // 묶음 제목도 병기 모드에서는 한글만 (사용자 2026-12-20)
        title: [`${t(g.item.label, listMode)}${bases ? ` ${baseCount(bases)}` : ''}`, ...(magicOnly ? [] : [t(QUALITY_LABEL[g.quality]!, listMode)])].join(' · '),
        ...(tier ? { subtitle: tier } : {}),
      },
      items: combos ? combos.map(comboTableItem) : pairs ? [pairItem(pairs)] : families.map((x) => x.item),
      ...(compare ? { compare: { title: '전체 비교', ...compare } } : {}),
      sections,
      ...(empty ? { empty } : {}),
      actions: g.unique ? traderieActions(g.unique, traderie, mode) : [],
    };
  }

  /** 요구 레벨을 카드 머리에 이미 적은 고정 옵션 */
  function bare({ note: _, ...s }: Section): Section {
    return s;
  }

  return itemGroup;
}
