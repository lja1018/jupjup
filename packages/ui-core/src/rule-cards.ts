import type { DisplayMode, HitFamily, QuickGroup, Rule } from '@jupjup/core';
import type { UniqueItemRecord } from '@jupjup/data';
import type { DefenseLines } from './defense-lines';
import { copyName, slotRows, slotRowTitle, t, type ConditionLine, type SlotItem, type SlotRow } from './format';
import { itemCard, noteKey, ruleCard, noteTexts, picksOne, sectionBlocks, uniqueNotes, withoutShown, type CardHead, type CardSource } from './item-card';
import { nameTone } from './card-style';
import type { ItemParts } from './item-parts';
import { withoutColorNote } from './labels';
import type { ResultItem, Row, Section, Tag, Tone } from './layout';
import { pinnedLines } from './note-lines';
import { USE_WORDS, type NestedCard, type RuleGroups } from './rule-groups';
import { combine, comboFamilies, looseCombos, useOf } from './same-use';
import type { ScreenContext } from './screen-context';
import { listText, splitAutoSums } from './slot-table';
import { PICK_ONE } from './tooltip';
import { traderieActions } from './traderie';

/** 레어·크래프트: 접두·접미 여러 개라 종류 구분 안 함 (매직은 1/1 이라 구분 의미 있음) */
const BY_SLOT_OFF = new Set(['rare', 'crafted']);

/** 결과 한 줄(규칙 묶음 하나 또는 용도가 같은 묶음 여럿)의 목록 글자·상세·카드 */
export function createRuleCards({ catalog, mode, traderie, fmt }: ScreenContext, parts: ItemParts, defenses: DefenseLines, { groupLines, koreanOnly }: RuleGroups) {
  const { targetBases, itemImages, affixNames, isEthereal, uniqueHead, asksEthereal, fixedSection, setBonusSections } = parts;
  const { defenseHead, completedDefense, defenseSection } = defenses;

  /** 부위·베이스로 찾은 세트·유니크("유니크 장갑"): 규칙이 가리키는 아이템들. 이름으로 찾았으면 그룹에 이미 있어서 비운다 */
  function familyUniques(g: QuickGroup, rules: Rule[]): UniqueItemRecord[] {
    if (g.unique) return [];
    const keys = new Set(rules.flatMap((r) => r.target.items ?? []));
    return [...keys].flatMap((key) => catalog.data.uniques?.find((x) => x.key === key && x.kind === g.quality) ?? []);
  }

  /** 옵션 태그의 색: 바뀌는 아이템 색 → 속성 → 출처 종류 */
  function tagTone(x: SlotItem, r: SlotRow): Tone {
    return x.itemColor ? `itemColor.${x.itemColor}` : x.element ? `element.${x.element}` : `slot.${r.slot}`;
  }

  /** 표에 쓰는 언어: 병기 모드여도 한글만 — 영문은 정확한 명칭(full)에 (사용자 2026-12-20, 목록·비교표와 같음) */
  const tableMode = mode === 'both' ? 'ko' : mode;
  const tableOptions = (g: QuickGroup) => {
    const affixName = affixNames(g);
    return { mode: tableMode, quality: g.quality, ...(affixName ? { affixName } : {}) };
  };

  /** 합친 규칙마다 필수 접두가 달라 그림 색이 갈리면 원래 색으로 */
  function sameLook(g: QuickGroup, rules: (Rule | undefined)[]) {
    const images = rules.map((r) => itemImages(g, r));
    return images.every((x) => JSON.stringify(x) === JSON.stringify(images[0])) ? images[0]! : itemImages(g);
  }

  /** 합친 카드: 용도 → 공통 필수 → 다음 중 하나(조합마다 한 줄) → 공통 선호 → 일부 조합의 선호 → 메모 */
  function comboItem(g: QuickGroup, units: HitFamily[][], pinned: Row[], tier?: string): { item: ResultItem; sources: CardSource[] } {
    const families = units.flat().flatMap(comboFamilies);
    const typeNotes = pinnedLines(pinned);
    const linesOf = (f: HitFamily, m: DisplayMode) => {
      const l = fmt.familyLines(f, m);
      return { ...l, notes: withoutShown(l.notes, typeNotes) };
    };
    const c = combine(families, mode, linesOf);
    const rules = families.flatMap((f) => [f.root!, ...f.variants]).map((h) => h.rule);
    const comboText = (x: ConditionLine[], k: 'text' | 'full' = 'text') => x.map((y) => y[k]).join(' + ');
    // 비교표에도 뺀 조합은 쓰지 않는다
    const loose = looseCombos(families, (f) => fmt.familyLines(f, mode)).map((f) => f.root!.rule.id);
    const orderOf = (f: HitFamily) => Math.min(...comboFamilies(f).map((x) => loose.indexOf(x.root!.rule.id)).filter((i) => i >= 0));
    const shownUnits = units
      .map((fs) => fs.filter((f) => orderOf(f) < Infinity))
      .filter((fs) => fs.length)
      .sort((a, b) => orderOf(a[0]!) - orderOf(b[0]!));
    const parts = c.byClass
      ? c.combos.map((x): CardSource => ({ use: c.use, core: [...c.core, ...x], extras: c.extras, rooted: true, notes: [] }))
      : shownUnits.map((fs): CardSource => {
          const l = groupLines(fs, mode);
          const s: CardSource = { use: c.use, core: l.core, extras: l.extras, rooted: !!fs[0]!.root, notes: l.notes };
          return mode === 'both' ? koreanOnly(s, fs) : s;
        });
    const source: CardSource = { ...c, rooted: true, parts };

    const tag = (x: ConditionLine[]): Tag => ({ text: comboText(x), full: comboText(x, 'full'), copy: x.map((y) => y.name).join(' + '), tone: 'slot.all' });
    const notes: Row[] = [...noteTexts(source).map((text) => ({ text })), ...pinned];
    const detail: Section[] = [
      { role: 'use', title: '용도', rows: [...new Set(rules.flatMap((r) => r.use ?? []))].map((text) => ({ text })) },
      { role: 'core', rows: [...(c.core.length ? [{ text: '필수', tags: c.core.map((x) => tag([x])) }] : []), ...(c.combos.length ? [{ text: PICK_ONE, tags: c.combos.map(tag) }] : [])] },
      ...(c.extras.length || c.comboExtras.length
        ? [{ role: 'extras' as const, rows: [...(c.extras.length ? [{ text: '선호', tags: c.extras.map(tag) }] : []), ...c.comboExtras.map((x) => ({ text: `선호 (${x.of})`, tags: x.extras.map(tag) }))] }]
        : []),
      ...(notes.length ? [{ role: 'notes' as const, title: '참고', rows: notes }] : []),
    ];

    const { marked: _, ...defenseInfo } = defenseHead(g, undefined, rules);
    const bases = targetBases(g, rules);
    const head: CardHead = {
      images: sameLook(g, families.map((f) => f.root!.rule)),
      ethereal: isEthereal(g, rules),
      names: [{ text: `${t(g.item.label, mode)}${tier ? ` · ${tier}` : ''}`, copy: copyName(g.item.label, mode), tone: nameTone(g.quality) }],
      use: c.use,
      ...(bases ? { bases } : {}),
      details: completedDefense(g, rules),
      ...defenseInfo,
    };
    const korean = mode === 'both' ? combine(families, 'ko', linesOf) : undefined;
    const shared = (korean ?? c).core;
    const tableSource: CardSource = korean
      ? { ...source, core: korean.core.map((x, i) => ({ ...x, full: c.core[i]?.full ?? x.full })), extras: korean.extras.map((x, i) => x.map((y, j) => ({ ...y, full: c.extras[i]?.[j]?.full ?? y.full }))) }
      : source;
    return {
      sources: [source],
      item: {
        key: families[0]!.root!.rule.id,
        title: c.use,
        subtitle: [...shared.map((x) => listText(x, mode)), ...(c.combos.length ? [PICK_ONE] : [])].join(' + '),
        tooltip: [...c.core.map((x) => x.full), ...(c.combos.length ? [c.combos.map((x) => comboText(x, 'full')).join(' 또는 ')] : [])].join(' + '),
        accessories: c.combos.length ? [{ text: `${c.combos.length}종`, full: '필수 옵션 조합 수', tone: 'muted' }] : [],
        detail,
        card: ruleCard(tableSource, head, typeNotes, [], tableOptions(g)),
        actions: [{ id: 'copy', label: '핵심 옵션 복사', payload: (c.combos.length ? c.combos : [[]]).map((x) => comboText([...c.core, ...x])).join(' / ') }],
      },
    };
  }

  /** 규칙 묶음 하나: 제목 = 용도(없으면 핵심 조건), 상세 = 용도 → 필수 → 추가 옵션 → 참고 → 고정 옵션(종류로 찾은 세트·유니크) */
  function familyItem(g: QuickGroup, fs: HitFamily[], pinned: Row[], tier?: string, others: NestedCard['nested'] = []): { item: ResultItem; sources: CardSource[] } {
    const f = fs[0]!;
    const typeNotes = pinnedLines(pinned);
    const allLines = groupLines(fs, mode);
    // 카드 전체에 해당하는 문장이 있으면 옵션에 붙은 같은 문장은 뺀다
    const own: CardSource['notes'] = withoutShown(allLines.notes, typeNotes);
    const whole = own.filter((n) => !n.of).map((n) => n.text);
    const lines = { ...allLines, notes: [...uniqueNotes(whole).map((text): CardSource['notes'][number] => ({ text })), ...withoutShown(own.filter((n) => n.of), whole)] };
    const coreText = lines.core.map((c) => c.text).join(' + ');
    const use = f.root?.rule.use ?? f.variants[0]?.rule.use;
    // 목록의 옵션 글자는 비교 표처럼 병기 모드여도 한글만 (사용자 2026-12-20). 아이템 이름은 병기 그대로
    const listTitle = (mode === 'both' ? [...lines.core.filter((c) => c.item), ...groupLines(fs, 'ko').core.filter((c) => !c.item)] : lines.core).map((c) => listText(c, mode)).join(' + ');
    // 색 이름은 카드의 색 열에만
    const subtitle = [use ? withoutColorNote(listTitle) : '', f.root ? '' : '+ 다음 중 하나'].filter(Boolean).join(' ');
    const all = fs.flatMap((x) => [...(x.root ? [x.root] : []), ...x.variants]);
    const bySlot = !BY_SLOT_OFF.has(g.quality);
    const rooted = !!f.root;
    const slotLines = (rows: SlotRow[], part: 'core' | 'extra'): Row[] =>
      rows.map((r) => ({
        text: slotRowTitle(r, part, rooted),
        tone: `slot.${r.slot}`,
        tags: r.items.map((x): Tag => ({ text: x.text, full: x.full, copy: x.name, tone: tagTone(x, r) })),
      }));

    const detail: Section[] = [];
    // 필수까지 같은 용도는 이름에 함께 (원한 · 혼돈), 이미 있는 말은 빼고
    const title = use && [use, ...new Set(others.filter((x) => x.equal).flatMap((x) => useOf(x.fs[0]!)!.split(USE_WORDS)).filter((x) => !use.split(USE_WORDS).includes(x)))].join(' · ');
    const uses = [...new Set([...all.map((h) => h.rule.use), ...others.map((x) => useOf(x.fs[0]!))].filter((u): u is string => !!u))];
    if (uses.length) detail.push({ role: 'use', title: '용도', rows: uses.map((text) => ({ text })) });
    // 필수는 한 줄: [방상 200] [내회] [라르주크 2소켓] [에테].
    // 접두·접미는 글자 대신 affix 로 (자주 나와서 매번 쓰면 길다), 드문 종류(크래프트 고정·오토·상급·라르주크)는 앞에 글자로.
    // 스태프 모드는 스킬 이름만으로 알 수 있어서 글자 없이, 출처는 정확한 명칭(full)에만 (사용자 2026-12-21).
    // 여러 접사를 더한 조건(combo)은 글자 없이 — 대신 아래에 접사별 줄을 붙인다
    const coreRows = slotRows(lines.core.map((c) => [c]), { bySlot });
    const coreTags = coreRows.flatMap((r) => {
      const affix = r.slot === 'prefix' || r.slot === 'suffix' ? r.slot : undefined;
      const prefix = r.label && !affix && r.slot !== 'combo' && r.slot !== 'staff' ? `${r.label} ` : '';
      return r.items.map((x): Tag => ({
        text: `${prefix}${x.text}`,
        full: r.label ? `${r.label}: ${x.full}` : x.full,
        copy: x.name,
        tone: tagTone(x, r),
        ...(affix ? { affix } : {}),
      }));
    });
    const core: Row[] = coreTags.length ? [{ text: '필수', ...(coreRows.length === 1 ? { tone: `slot.${coreRows[0]!.slot}` as const } : {}), tags: coreTags }] : [];
    // 필수가 가중 합계 하나뿐이고 메모(계산법)가 있으면 필수 줄은 생략 — 공식은 부제, 풀이는 참고에 이미 있다 (전투링)
    const root = f.root?.rule;
    const weightedOnly = !!root?.note && lines.core.length === 1 && root.wanted.length === 1 && !!root.wanted[0]!.sumWeights;
    // 두 접사를 더한 수치(라뎀 99)는 어느 접사에서 얼마씩 오는지: "접두 [라뎀 (71)]" / "접미 [라뎀 (28)]"
    if (bySlot && lines.split) core.push(...slotLines(slotRows(lines.split.map((c) => [c])), 'core').map((r) => ({ ...r, text: r.text.replace(/^필수 /, '') })));
    if (core.length && !weightedOnly) detail.push({ role: 'core', rows: core });
    const extras = slotLines(slotRows(lines.extras, { bySlot }), 'extra');
    if (extras.length) detail.push({ role: 'extras', rows: extras });
    // 일부 조합에만 있는 메모는 조합 이름 아래로. 같은 문장은 한 번만, 해당하는 조합을 모두 적는다 ("파레 30 · 라레 30" → 레지는 파레·라레 선호)
    const noteRows: Row[] = lines.notes.filter((n) => !n.of).map((n) => ({ text: n.text }));
    const ofsOf = new Map<string, { text: string; ofs: string[] }>();
    for (const n of lines.notes) {
      if (!n.of) continue;
      const x = ofsOf.get(noteKey(n.text)) ?? ofsOf.set(noteKey(n.text), { text: n.text, ofs: [] }).get(noteKey(n.text))!;
      x.ofs.push(n.of.replace(/^★ /, ''));
    }
    const byOwners = new Map<string, Row[]>();
    for (const { text, ofs } of ofsOf.values()) {
      const owners = ofs.join(' · ');
      (byOwners.get(owners) ?? byOwners.set(owners, []).get(owners)!).push({ text });
    }
    for (const [text, children] of byOwners) noteRows.push({ text, children });
    noteRows.push(...pinned);
    if (noteRows.length) detail.push({ role: 'notes', title: '참고', rows: noteRows });
    const defense = defenseSection(g, all.find((h) => h.rule.defense)?.rule);
    if (defense) detail.push(defense);

    const uniques = familyUniques(g, all.map((h) => h.rule));
    detail.push(...uniques.map(fixedSection));

    const itemName = lines.core.find((c) => c.item)?.text;
    const source: CardSource = { ...(use ? { use } : {}), ...(itemName ? { item: itemName } : {}), core: lines.core, extras: lines.extras, rooted, notes: lines.notes };
    // 세트·유니크 하나면 게임 툴팁처럼 그 아이템의 이름·베이스·고정 옵션. 여러 개면 아이템마다 이름을 제목으로
    const shown = g.unique ? [g.unique] : uniques;
    const only = shown.length === 1 ? shown[0]! : undefined;
    const label = { text: `${t(g.item.label, mode)}${tier ? ` · ${tier}` : ''}`, copy: copyName(g.item.label, mode), tone: nameTone(g.quality) };
    const named: CardHead = only ? uniqueHead(only) : { ...(shown.length ? {} : { images: sameLook(g, fs.map((x) => x.root?.rule)) }), names: [label] };
    const { marked, ...defenseInfo } = defenseHead(g, only, all.map((h) => h.rule));
    named.ethereal = only ? asksEthereal(only) : isEthereal(g, all.map((h) => h.rule));
    Object.assign(named, defenseInfo);
    const bases = shown.length ? undefined : targetBases(g, all.map((h) => h.rule));
    if (bases) named.bases = bases;
    if (!only) named.details = completedDefense(g, all.map((h) => h.rule));
    const head: CardHead = title ? { ...named, use: title } : named;
    // 세트·유니크 하나면 필수는 그 옵션·방어력 옆에 표시하고, 합칠 수 없는 조건만 따로
    const ownLines = (cs: ConditionLine[]) => cs.filter((c) => !(marked && c.kind));
    const merged = only && fs.length === 1 ? fmt.markedOptions(only, ownLines(lines.core).filter((c) => !c.item), rooted ? lines.extras.map(ownLines).filter((x) => x.length) : [], mode) : undefined;
    const ownCore = merged?.core ?? lines.core;
    const ownExtras = merged ? (rooted ? merged.extras : lines.extras.map(ownLines).filter((x) => x.length)) : lines.extras;
    const fixed = only
      ? // 게임 툴팁처럼 제목 없이 바로 옵션
        [{ role: 'fixed' as const, look: 'tooltip' as const, rows: merged?.rows ?? fixedSection(only).rows }, ...setBonusSections(only)]
      : uniques.map((u): Section => ({ ...fixedSection(u), title: t(u.name, mode), note: [defenseHead(g, u, [], true).defense?.text, `Lv${u.levelReq}`].filter(Boolean).join(' · ') }));
    /** 다른 용도의 줄 (비교표·표에는 병기 모드여도 한글만) */
    const nested = others.map(({ fs: own, bases: narrower, equal }) => {
      const l = groupLines(own, mode);
      const s: CardSource = { use: useOf(own[0]!)!, core: l.core, extras: l.extras, rooted: true, notes: withoutShown(l.notes, typeNotes) };
      return { source: mode === 'both' ? koreanOnly(s, own) : s, ...(narrower ? { bases: narrower } : {}), ...(equal ? { equal } : {}) };
    });
    const isUnique = !!only || uniques.length > 0 || !!g.unique;
    const cardSource: CardSource = { ...source, core: ownCore, extras: ownExtras, ...(mode === 'both' && !merged && picksOne(source) ? (({ extras, notes }) => ({ extras, notes }))(koreanOnly(source, fs)) : {}) };
    const tableSource: CardSource = mode === 'both' ? { ...source, ...koreanOnly(source, fs) } : source;
    const tableCore = g.quality === 'magic' ? splitAutoSums(tableSource.core, groupLines(fs, tableMode).split) : tableSource.core;
    const item: ResultItem = {
      key: (f.root ?? f.variants[0]!).rule.id,
      // 필수까지 같은 용도는 목록 제목에 함께 (원한 · 혼돈)
      title: title ?? listTitle,
      ...(subtitle ? { subtitle } : {}),
      tooltip: lines.core.map((c) => c.full).join(' + '),
      // 대표 규칙 + 추가 조합 수(+7)는 안 보인다 (선호 옵션은 상세에서 중복 없이 보여 줌)
      accessories: lines.extras.length && !f.root ? [{ text: `${lines.extras.length}종`, full: '함께 필요한 옵션 후보 수', tone: 'muted' }] : others.length ? [{ text: `+${others.length}`, full: `다른 용도 ${others.length}가지: ${others.map((x) => useOf(x.fs[0]!)).join(', ')}`, tone: 'muted' }] : [],
      detail,
      // 이어 쓰는 후보는 비교 표처럼 병기 모드여도 한글만
      card: isUnique
        ? itemCard(cardSource, head, typeNotes, sectionBlocks([...(defense ? [defense] : []), ...fixed]), !!only)
        : ruleCard({ ...tableSource, core: tableCore, ...(nested.length ? { nested } : {}) }, head, typeNotes, sectionBlocks(defense ? [defense] : []), tableOptions(g)),
      actions: [{ id: 'copy', label: '핵심 옵션 복사', payload: coreText }, ...uniques.flatMap((u) => traderieActions(u, traderie, mode, true))],
    };
    return { item, sources: [mode === 'both' ? koreanOnly(source, fs) : source, ...nested.map((x) => x.source)] };
  }

  return { comboItem, familyItem };
}
