import {
  appraise,
  baseCanBeEthereal,
  baseImages,
  baseDefenseRange,
  baseDefenseTable,
  groupHits,
  notesFor,
  possibleAffixes,
  requiredAffixColor,
  uniqueAlwaysEthereal,
  uniqueCanBeEthereal,
  uniqueDefense,
  runewordDefense,
  runewordMisfit,
  superiorDefenseRange,
  upgradeSteps,
  parseKeywords,
  QUALITY_KEYWORDS,
  isBlankQuery,
  searchAppraise,
  suggestQueries,
  termMeaning,
  aliasCraftRecipes,
  type AppraiseSearch,
  includesChoseong,
  isMixedChoseong,
  isRunewordName,
  searchUniques,
  squash,
  stripPunctuation,
  subtypesWithRules,
  typeImages,
  typeLabel,
  uniqueImages,
  type Catalog,
  type DisplayMode,
  type HitFamily,
  type ItemImage,
  type ItemQuality,
  type QuickGroup,
  type QuickResult,
  type Rule,
  type TypeNote,
} from '@jupjup/core';
import type { ItemBaseRecord, RunewordRecord, UniqueItemRecord } from '@jupjup/data';
import { copyName, createFormatter, QUALITY_LABEL, range, slotRows, slotRowTitle, t, type ConditionLine, type RunewordBase, type RunewordView, type SlotItem, type SlotRow } from './format';
import { baseCount, compareCard, emptyCard, itemCard, noteKey, noteTexts, picksOne, uniqueNotes, withoutShown, sectionBlocks, type CardHead, type CardSource } from './item-card';
import { combinedEmpty } from './combined-empty';
import { ITEM_NAME_MISSING, termEmpty } from './term-empty';
import { craftRecipeGroup } from './craft-recipes';
import { nameTone } from './card-style';
import { sunderCharmGroup } from './sunder-charms';
import { narrowResults, type NarrowBy } from './narrow';
import { withRuneGroups } from './rune-groups';
import { NO_RUNEWORD_RULE, runewordMissEmpty } from './runeword-base-empty';
import { combine, comboFamilies, looseCombos, sameUse, useOf } from './same-use';
import { AT_LEAST, PICK_ONE, tooltipRow } from './tooltip';
import { DEFAULT_TRADERIE_FILTER, traderieActions, type TraderieFilter } from './traderie';
import type { Action, AppraiseScreen, CardBlock, CardLine, EmptyState, ResultGroup, ResultItem, Row, Section, Tag, Tone } from './layout';

export interface AppraiseInput {
  /** 키워드 한 줄 ("매직 모너크", "죽숨") */
  query: string;
  rules: Rule[];
  /** 아이템 종류 공통 설명 (notes.json) */
  notes: TypeNote[];
  mode: DisplayMode;
  /** 이미 계산한 searchAppraise 결과 (없으면 여기서 계산) */
  search?: AppraiseSearch;
  /** 트레더리 판매 목록 조건 (설정, 없으면 전체) */
  traderie?: TraderieFilter;
  /** 결과가 너무 많을 때 좁히는 기준 (설정, 없으면 등급). false = 좁히는 줄 없이 */
  narrowBy?: NarrowBy | false;
}

const withoutMark = <T extends { marked?: unknown }>({ marked: _, ...rest }: T) => rest;

/** 참고 문장을 항목으로 ("A. B." → ["A", "B"]) */
export function noteLines(note?: string): string[] {
  return (note ?? '').split(/(?<=[.])\s+/).map((x) => x.replace(/\.$/, '').trim()).filter(Boolean);
}

/**
 * 목록형 메모 "제목 — 가 / 나 / 다" → 제목 + 항목 (한 줄로 이어 쓰면 읽기 어려워서 줄을 나눈다).
 * 그 꼴이 아니면 items 가 비고 head = 메모 그대로. 끝 마침표는 뺀다
 */
export function noteOutline(note: string): { head: string; items: string[] } {
  const text = note.trim().replace(/\.$/, '');
  const i = text.indexOf(' — ');
  const items = i < 0 ? [] : text.slice(i + 3).split(' / ').map((x) => x.trim()).filter(Boolean);
  return items.length > 1 ? { head: text.slice(0, i).trim(), items } : { head: text, items: [] };
}

/** 레어·크래프트: 접두·접미 여러 개라 종류 구분 안 함 (매직은 1/1 이라 구분 의미 있음) */
const BY_SLOT_OFF = new Set(['rare', 'crafted']);

/** 옵션이 붙기 전 베이스의 방어력 (방어력 화면과 같은 말). 규칙의 방어 조건 '방어력 867 이상'·'최종 방어' 와 구분 */
const BASE_DEFENSE = '베이스 방어력';
const NO_OPTIONS = '쓸모있는 옵션 없음';
/** 규칙이 0개 = 아직 모름. 규칙이 성립하지 않거나(NO_OPTIONS) 사용 안 함으로 확정된 것(TypeNote.unused)과 다르다. 안내 문장 없이 작은 표시만 (사용자 2026-12-20) */
const UNREGISTERED = '기준 없음';

/** 등급만 썼을 때 예로 들 아이템 (그 등급에 성립하는 규칙이 있는 것) */
const EXAMPLE_ITEM: Record<ItemQuality, string> = { magic: '모너크', rare: '반지', crafted: '장갑', normal: '모너크', superior: '모너크', set: '장갑', unique: '장갑' };

/** 등급·에테 단어만 있고 아이템 이름이 없는 검색어("매직", "에테")의 안내. 그런 검색어가 아니면 undefined */
function itemNameMissing(query: string): EmptyState | undefined {
  const { quality, ethereal, text } = parseKeywords(stripPunctuation(query));
  if (text || (!quality && !ethereal)) return undefined;
  const example = quality ? `${QUALITY_KEYWORDS[quality][0]} ${EXAMPLE_ITEM[quality]}` : '에테 콜로서스 블레이드';
  return { title: ITEM_NAME_MISSING, description: `예: ${example}` };
}

/** 감정 화면: 키워드 → 룬워드 + 아이템 × 등급별 규칙 묶음 + 크래프트 조합법 */
export function appraiseScreen(catalog: Catalog, input: AppraiseInput): AppraiseScreen {
  const { query, rules, notes, mode, traderie = DEFAULT_TRADERIE_FILTER, narrowBy = 'quality' } = input;
  if (isBlankQuery(query)) {
    return { query, groups: [], empty: { title: '등급 + 아이템을 입력하세요', description: '예: 매직 모너크 · 레어 반지 · 노멀 에테 콜로서스 블레이드 · 유니크 장갑 · 블러드 벨트 · 상악벨트' } };
  }
  const fmt = createFormatter(catalog);
  const search = input.search ?? searchAppraise(catalog, rules, query);
  const { quick, crafts, sunders, runes } = search;
  const runewords = search.runewords.slice(0, 8);

  let groups: ResultGroup[] = quick.groups.map(itemGroup);
  // 줄임말로 찾은 크래프트("상악 벨트")는 그 조합법도 뒤에
  const recipes = crafts.recipes.length ? crafts.recipes : aliasCraftRecipes(catalog, quick);
  if (recipes.length) groups[crafts.exact && crafts.recipes.length ? 'unshift' : 'push'](craftRecipeGroup(catalog, recipes, mode));
  // 룬워드는 이름·약어가 정확히 맞거나 베이스와 함께 썼으면("수수 아칸") 맨 앞, 일부만 맞으면 다른 결과 뒤 ("오브" → 오브가 먼저, 핸드 오브 저스티스는 그 뒤)
  if (runewords.length) {
    const first = !!quick.runewordBase || runewords.some((rw) => isRunewordName(rw, search.input)) || startsRuneword();
    groups[first ? 'unshift' : 'push']({ key: 'runewords', kind: 'runewords', header: { title: '룬워드', tags: [] }, items: runewords.map(runeword), sections: [], actions: [] });
  }
  // 파괴참은 이름·별칭을 다 썼으면 맨 앞, 일부만 맞으면 뒤
  if (sunders.charms.length) groups[sunders.exact ? 'unshift' : 'push'](sunderCharmGroup(catalog, sunders, mode, traderie));
  if (runes) groups = withRuneGroups(catalog, runes, groups, runeword, mode);
  // 규칙 묶음이 아닌 결과(룬워드·룬·조합법)의 카드는 상세 섹션을 그대로 옮긴다
  groups = groups.map((g) => ({ ...g, items: g.items.map((x) => (x.card ? x : { ...x, card: { blocks: sectionBlocks(x.detail) } })) }));

  const empty: EmptyState | undefined = groups.length
    ? undefined
    : crafts.missing
      ? { title: '조합법 없음', description: `"${query.trim()}" — 이 계열로 만들 수 없는 아이템입니다` }
      : quick.items.length === 0 && runewords.length === 0
        ? (itemNameMissing(query) ?? { ...(knownTerm() ?? { title: '찾는 아이템이 없습니다', description: `"${quick.query.text}"` }), ...suggestions() })
        : quick.runewordBase?.miss
          ? { ...runewordMissEmpty(catalog, quick.runewordBase.miss, mode), ...suggestions() }
          : quick.combined
            ? { ...combinedEmpty(quick.combined, quick, mode), ...suggestions() }
            : anyKnown()
              ? { title: NO_OPTIONS, description: ['이 아이템은 어떤 등급에서도 규칙에 걸리지 않습니다', ...onlyBaseDefense()].join(' · ') }
              : (inSubtypes(quick.items) ?? { title: quick.items.slice(0, 3).map((i) => t(i.label, mode)).join(' · '), description: [UNREGISTERED, ...onlyBaseDefense()].join(' · ') });
  const narrow = !narrowBy || quick.query.quality
    ? undefined
    : narrowResults(narrowBy, query, quick.query.ethereal, groups, quick.groups, (q) => appraiseScreen(catalog, { query: q, rules, notes, mode, traderie, narrowBy: false }));
  return { query, ...(narrow ? { narrow } : {}), groups, ...(empty ? { empty } : {}) };

  /** 옵션 은어면 "찾는 아이템이 없습니다" 대신 그 뜻 */
  function knownTerm(): EmptyState | undefined {
    const meaning = termMeaning(catalog, rules, query);
    return meaning && termEmpty(meaning, quick.query.quality, mode);
  }

  function suggestions(): Pick<EmptyState, 'suggestions'> {
    const found = suggestQueries(catalog, rules, query);
    return found.length ? { suggestions: found.map((q) => ({ id: 'search', label: `혹시: ${q}`, payload: q })) } : {};
  }

  /**
   * 다른 결과가 이름 일부만 맞은 세트·유니크뿐이고, 검색어가 룬워드 정식 이름의 앞부분인지.
   * 이때는 입력하다 만 룬워드 이름으로 보고 룬워드를 앞에 둔다 ("수수" → 수수께끼 먼저, 나즈의 수수께끼는 그 뒤)
   */
  function startsRuneword(): boolean {
    const q = squash(search.input);
    return (
      groups.length === quick.groups.length &&
      quick.groups.every((g) => g.unique) &&
      runewords.some((rw) => [rw.name.ko, rw.name.en].some((n) => squash(n).startsWith(q) || (isMixedChoseong(q) && includesChoseong(squash(n).slice(0, q.length), q)))) &&
      !searchUniques(catalog, quick.query.text, undefined, { exactOnly: true }).length
    );
  }

  function runeword(rw: RunewordRecord): ResultItem {
    const v = fmt.runewordView(rw, rules, mode);
    const item = runewordItem(v, fmt.formatSockets({ min: v.sockets }, mode), traderieActions(rw, traderie, mode));
    const table = runewordTable(rw);
    if (!table) return item;
    const at = item.detail.findIndex((x) => x.role === 'sockets') + 1;
    return { ...item, card: { blocks: [...sectionBlocks(item.detail.slice(0, at)), table, ...sectionBlocks(item.detail.slice(at))] } };
  }

  /** 찾은 아이템 중 어떤 등급이든 규칙이 있거나 사용 안 함이 확정된 것이 있는지 */
  function anyKnown(): boolean {
    return quick.items.some((item) =>
      (Object.keys(QUALITY_KEYWORDS) as ItemQuality[]).some((quality) => {
        const res = appraise(catalog, rules, { ...(item.kind === 'base' ? { baseCode: item.code } : { typeCode: item.code }), quality });
        return res.rules.length > 0 || notesFor(notes, res.possible.types, quality).some((n) => n.unused);
      }),
    );
  }

  /** 그 종류에는 규칙이 없지만 하위 종류에는 있을 때 ("방어구") — 규칙이 없다고 하지 않고 검색할 이름을 알려 준다 */
  function inSubtypes(items: QuickResult['items'], quality?: ItemQuality): EmptyState | undefined {
    const found = items.flatMap((i) => (i.kind === 'type' ? subtypesWithRules(catalog, rules, i.code, quality && [quality]) : []));
    if (!found.length) return undefined;
    const names = [...new Set(found.map((i) => t(i.label, mode)))];
    return { title: '더 좁은 종류로 검색하세요', description: `규칙이 있는 종류: ${names.join(' · ')}` };
  }

  /** 아이템 × 등급 하나 */
  function itemGroup(g: QuickGroup): ResultGroup {
    const tier = fmt.baseTier(g.item);
    const quality = t(QUALITY_LABEL[g.quality]!, mode);
    // 매직으로만 나오는 종류(부적)는 등급이 하나뿐이라 안 보여 준다 (사용자 2026-12-13)
    const itemType = g.item.kind === 'type' ? g.item.code : g.item.typeCode;
    const magicOnly = g.quality === 'magic' && !!itemType && !!catalog.itemType(itemType)?.alwaysMagic && !catalog.itemType(itemType)?.canBeRare;
    const typeNotes = notesFor(notes, g.types, g.quality, g.unique ? [g.unique.key] : []);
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
    const families = combineUses(mergeFamilies(groupHits(g.hits))).map((units) => (units.length > 1 || onlyOneLeft(units[0]!) ? comboItem(g, units, pinned, tier) : familyItem(g, units[0]!, pinned, title, tier)));
    if (empty) empty.card = emptyCard(g.unique ? { ...uniqueHead(g.unique), ...withoutMark(defenseHead(g, g.unique)), ethereal: isEthereal(g) } : { images: itemImages(g), ethereal: isEthereal(g), ...withoutMark(defenseHead(g)), names: [{ text: title, copy: copyName(g.item.label, mode), tone: nameTone(g.quality) }], details: [...(tier ? [tier] : []), ...(empty.mark ? [empty.mark] : [])] }, [empty.mark ? '' : empty.title, empty.description ?? ''].filter(Boolean), [...sections.filter((s) => s.role === 'fixed').map(bare).map(({ title: heading, ...s }): Section => (empty.mark ? s : { ...s, title: heading! })), ...sections.filter((s) => s.role === 'setBonus'), ...(empty.sections ?? [])]);
    return {
      // 같은 베이스가 유니크 이름과 베이스로 함께 나올 수 있어(샤코) 세트·유니크는 그 아이템까지 적는다
      key: [g.item.kind, g.item.code, g.quality, ...(g.unique ? [g.unique.key] : [])].join(':'),
      kind: 'item',
      header: {
        // 묶음 제목도 병기 모드에서는 한글만 (사용자 2026-12-20)
        title: [`${t(g.item.label, listMode)}${bases ? ` ${baseCount(bases)}` : ''}`, ...(magicOnly ? [] : [t(QUALITY_LABEL[g.quality]!, listMode)])].join(' · '),
        ...(tier ? { subtitle: tier } : {}),
        tags: [
          { text: t(g.item.label, mode), tone: 'name', copy: copyName(g.item.label, mode) },
          ...(magicOnly ? [] : [{ text: quality, tone: `quality.${g.quality}` as const }]),
          ...(tier ? [{ text: tier, tone: 'plain' as const }] : []),
        ],
      },
      items: families.map((x) => x.item),
      ...(families.length > 1 ? { compare: { title: '전체 비교', count: `${families.length}가지`, card: compareCard(families.map((x) => x.source), compareTitle, g.quality === 'magic', nameTone(g.quality), defenseHead(g, g.unique, g.hits.map((h) => h.rule), true).defense) } } : {}),
      sections,
      ...(empty ? { empty } : {}),
      actions: [{ id: 'select', label: '전체 옵션 보기', payload: { item: g.item, quality: g.quality } }, ...(g.unique ? traderieActions(g.unique, traderie, mode) : [])],
    };
  }

  /**
   * 종류로 묶인 규칙들이 정한 베이스 이름 ("아마존 활" → 그랜드 메이트런 보우, 메이트리어컬 보우). 병기 모드에서도 한글만.
   * 베이스를 정하지 않은 규칙이 섞였거나 규칙마다 다르면 undefined — 합쳐 적으면 틀린 말이 된다
   */
  function targetBases(g: QuickGroup, targets: Rule[]): string[] | undefined {
    if (g.unique || g.item.kind !== 'type') return undefined;
    // 이름이 같은 종류(클로 h2h·h2h2)는 한 묶음으로 합쳐져 있다
    const sameName = (code: string) => code === g.item.code || (!!g.item.label.ko && typeLabel(catalog, code).ko === g.item.label.ko);
    const lists = targets.map((r) => (r.target.bases ?? []).flatMap((c) => catalog.base(c) ?? []).filter((b) => [...catalog.baseTypes(b)].some(sameName)));
    const key = (bases: ItemBaseRecord[]) => bases.map((b) => b.code).sort().join();
    const [first] = lists;
    if (!first?.length || lists.some((x) => key(x) !== key(first))) return undefined;
    return first.map((b) => t(b.name, mode === 'both' ? 'ko' : mode));
  }

  /** 베이스가 정해졌거나 베이스가 하나뿐인 종류(반지·부적 …)의 그림. "매직 단검"처럼 종류만 정해졌으면 없다. 매직은 필수 접사가 바꾸는 색으로 */
  function itemImages(g: QuickGroup, rule?: Rule): ItemImage[] {
    const find = (color?: string) => (g.item.kind === 'base' ? baseImages(catalog, g.item.code, color) : typeImages(catalog, g.item.code, color));
    if (g.quality !== 'magic' || !rule || !find().length) return find();
    const possible = possibleAffixes(catalog, { ...(g.item.kind === 'base' ? { baseCode: g.item.code } : { typeCode: g.item.code }), quality: g.quality });
    return find(requiredAffixColor(possible, rule.wanted));
  }

  /** 그림을 에테로 보여 줄지: 늘 에테인 유니크, 검색어에 에테를 썼을 때, (세트·유니크가 아니면) 규칙이 에테를 요구할 때. 에테가 될 수 없는 것(반지, 파괴 불가 유니크 …)은 아니다 */
  function isEthereal(g: QuickGroup, rules: Rule[] = []): boolean {
    const base = g.item.kind === 'base' ? catalog.base(g.item.code) : undefined;
    return (!g.unique && rules.length > 0 && rules.every((r) => r.target.ethereal)) || (g.unique ? asksEthereal(g.unique) : quick.query.ethereal && !!base && baseCanBeEthereal(base));
  }

  /** 카드 머리: 세트·유니크 이름 → 베이스·(방어력)·요구 레벨 한 줄. 세트 이름은 쓰지 않는다 (사용자 2026-12-24) */
  function uniqueHead(u: UniqueItemRecord): CardHead {
    const base = catalog.base(u.baseCode)?.name;
    return {
      images: uniqueImages(catalog, u),
      names: [{ text: t(u.name, mode), copy: copyName(u.name, mode), tone: u.kind }],
      ...(base ? { base: { text: t(base, mode), copy: copyName(base, mode) } } : {}),
      level: u.levelReq,
    };
  }
  /** 검색어에 에테를 썼거나 늘 에테인 유니크인지. 규칙이 에테를 요구하는 것만으로는 아니다 — 보통 방어력을 알 수 없게 된다 (사용자 2026-12-24) */
  function asksEthereal(u: UniqueItemRecord): boolean {
    return uniqueAlwaysEthereal(u) || (quick.query.ethereal && uniqueCanBeEthereal(catalog, u));
  }
  /**
   * 카드 머리의 방어력. 세트·유니크 = 그 아이템의 표시 방어력, 그 밖에는 옵션이 붙기 전 값이라 '베이스 방어력' 으로 적는다.
   * 업글할 수 있거나(노멀·익셉셔널의 세트·유니크·레어) 규칙이 에테를 요구하는 세트·유니크면 원래·업글 × 보통·에테 표로. 종류로만 찾았거나 방어구가 아니면 없다.
   * inline = 표 없이 한 줄로 (표가 이미 있는 전체 비교). marked = 규칙의 방어·에테 기준을 표나 줄에 함께 적었는지 (세트·유니크)
   */
  function defenseHead(g: QuickGroup, unique?: UniqueItemRecord, rules: Rule[] = [], inline = false): Pick<CardHead, 'defense' | 'defenses'> & { marked?: true } {
    const needsEthereal = rules.length > 0 && rules.every((r) => r.target.ethereal);
    const base = unique ? catalog.base(unique.baseCode) : g.item.kind === 'base' && g.quality !== 'set' && g.quality !== 'unique' ? catalog.base(g.item.code) : undefined;
    if (!base?.armor) return {};
    const canEthereal = unique ? uniqueCanBeEthereal(catalog, unique) : baseCanBeEthereal(base);
    const steps = unique || g.quality === 'rare' ? upgradeSteps(catalog, base.code) : [];
    const tiers = [base, ...steps];
    const valueOf = (to: ItemBaseRecord, ethereal: boolean) => (unique ? uniqueDefense(catalog, unique, { ethereal, ...(to === base ? {} : { upgradedTo: to.code }) }) : baseDefenseRange(to, ethereal))!;
    /** 규칙의 방어 기준 중 이 칸(베이스 × 에테)에 해당하는 것 */
    const criteria = (to: ItemBaseRecord, ethereal: boolean): string => {
      const mins = !unique || inline ? [] : rules.flatMap(({ defense, target }) => (defense && !!target.ethereal === ethereal && (defense.upgraded ? tiers.at(-1) : base) === to ? [defense.min] : []));
      return mins.length ? ` (${[...new Set(mins)].sort((a, b) => a - b).map((x) => `${x}${AT_LEAST}`).join(' · ')})` : '';
    };
    const marked = unique ? { marked: true as const } : {};
    if (!inline && (steps.length || (unique && ((needsEthereal && canEthereal) || criteria(base, false).includes('·'))))) {
      const columns = canEthereal ? [false, true] : [false];
      // 단계마다 한 줄: "방어 39~47 · 에테 58~70" / "업글 미러드 부츠 59~68 · …" (사용자 2026-12-24: 표는 자리를 많이 차지한다)
      const line = (to: ItemBaseRecord): CardLine => {
        const label = to === base ? (unique ? '방어' : BASE_DEFENSE) : `업글 ${t(to.name, mode === 'both' ? 'ko' : mode)}`;
        const spans = columns.flatMap((ethereal) => {
          const d = valueOf(to, ethereal);
          const own = criteria(to, ethereal);
          const title = ethereal ? ` · ${fmt.formatEthereal('ko', true)}${unique && needsEthereal && to === base ? ' (필수)' : ''} ` : `${label} `;
          return [{ text: title, tone: 'hint' as const }, { text: `${range(d.min, d.max)}${own}`, tone: own ? ('name' as const) : ('text' as const) }];
        });
        return { text: spans.map((x) => x.text).join(''), tone: 'hint', spans, ...(to === base ? {} : { copy: copyName(to.name, mode) }) };
      };
      return { defenses: tiers.map(line), ...marked };
    }
    const ethereal = unique ? asksEthereal(unique) : quick.query.ethereal && canEthereal;
    const { defense } = defenseLine(valueOf(base, ethereal), unique ? '방어' : BASE_DEFENSE, ethereal);
    // 규칙이 에테를 요구하는 베이스: 보통 값 뒤에 에테 값도
    const extra = !unique && !ethereal && needsEthereal && canEthereal ? ` · ${defenseLine(valueOf(base, true), '', true).defense!.text}` : criteria(base, ethereal);
    return { defense: { ...defense!, text: `${defense!.text}${extra}` }, ...marked };
  }
  /** 룬워드를 이 베이스로 완성했을 때의 방어력 (베이스 방어력이 최소~최대일 때). superior = 상급 방상 % */
  function runewordRange(rw: RunewordRecord, base: ItemBaseRecord, ethereal: boolean, superior = 0): string {
    const opts = { ethereal, ...(superior ? { superior } : {}) };
    const top = runewordDefense(catalog, rw, base, opts)!;
    return range(runewordDefense(catalog, rw, base, { ...opts, baseDefense: top.baseRange.min })!.min, top.max);
  }
  /** 룬워드 + 베이스로 찾았을 때("수수 아칸") 룬워드 카드의 완성 방어력 표 */
  function runewordTable(rw: RunewordRecord): CardBlock | undefined {
    const bases = (quick.runewordBase ? quick.items : []).flatMap((i) => {
      const b = i.kind === 'base' ? catalog.base(i.code) : undefined;
      return b?.armor && !runewordMisfit(catalog, rw, b) ? [b] : [];
    });
    if (!bases.length) return undefined;
    const ethereal = bases.some(baseCanBeEthereal);
    const superior = superiorDefenseRange(catalog).max;
    const row = (label: string, b: ItemBaseRecord, sup = 0): CardLine[] => [
      { text: label, tone: 'hint' },
      { text: runewordRange(rw, b, false, sup), tone: 'text' },
      ...(ethereal ? [{ text: baseCanBeEthereal(b) ? runewordRange(rw, b, true, sup) : '', tone: 'text' as const }] : []),
    ];
    return { kind: 'table', head: ['완성 방어력', '보통', ...(ethereal ? [fmt.formatEthereal('ko', true)] : [])], rows: bases.flatMap((b) => [row(t(b.name, mode === 'both' ? 'ko' : mode), b), row(`상급 방상 ${superior}%`, b, superior)]) };
  }
  /** 룬워드 + 베이스로 찾았을 때 베이스 카드의 완성 방어력: "수수께끼 방어 1160~1299". 규칙이 상급 방상을 요구하면 그 값으로 */
  function completedDefense(g: QuickGroup, rules: Rule[]): string[] {
    const [rw, ...others] = quick.runewordBase?.runewords ?? [];
    const base = g.item.kind === 'base' ? catalog.base(g.item.code) : undefined;
    if (!rw || others.length || !base?.armor || runewordMisfit(catalog, rw, base)) return [];
    const superior = g.quality === 'superior' ? (rules[0]?.wanted.find((c) => c.stat === 'item_armor_percent')?.min ?? 0) : 0;
    const eth = isEthereal(g, rules);
    return [`${t(rw.name, mode === 'both' ? 'ko' : mode)} ${defenseText(runewordRange(rw, base, eth, superior), eth)}`];
  }
  function defenseText(value: string, ethereal: boolean, label = '방어', m = mode): string {
    const eth = ethereal ? fmt.formatEthereal(m, true) : '';
    return m === 'en' ? `${fmt.formatDefense(value, m)}${eth && ` (${eth})`}` : [eth, label, value].filter(Boolean).join(' ');
  }
  /** "방어 98~141", "에테 방어 147~211". 베이스 이름·레벨과 한 줄에 들어가게 짧게. 영어는 공식 문구 */
  function defenseLine(d: { min: number; max: number } | undefined, label: string, ethereal = false): { defense?: CardLine } {
    if (!d) return {};
    const text = (m: DisplayMode) => defenseText(range(d.min, d.max), ethereal, label, m);
    return { defense: { text: text(mode), tone: 'text', ...(mode === 'both' ? { full: text('en') } : {}) } };
  }
  /** 결과 묶음 없이 안내만 나올 때: 찾은 것이 방어구 베이스 하나면 그 방어력 */
  function onlyBaseDefense(): string[] {
    const [item, ...rest] = quick.items;
    const base = item?.kind === 'base' && !rest.length ? catalog.base(item.code) : undefined;
    const ethereal = quick.query.ethereal && !!base && baseCanBeEthereal(base);
    const { defense } = defenseLine(base && baseDefenseRange(base, ethereal), BASE_DEFENSE, ethereal);
    return defense ? [defense.text] : [];
  }
  /** 세트 보너스: 이 아이템에만 붙는 것 → 세트 전체 */
  function setBonusSections(u: UniqueItemRecord): Section[] {
    const { own, whole } = fmt.setBonusRows(u, mode);
    return [
      ...(own.length ? [{ role: 'setBonus' as const, title: '세트 보너스 (이 아이템)', look: 'inline' as const, rows: own }] : []),
      ...(whole.length ? [{ role: 'setBonus' as const, title: '세트 보너스 (전체)', rows: whole }] : []),
    ];
  }
  /** 요구 레벨을 카드 머리에 이미 적은 고정 옵션 */
  function bare({ note: _, ...s }: Section): Section {
    return s;
  }

  /**
   * 최종 방어표: 방어 조건이 있는 규칙을 종류로 찾았을 때, 대상 베이스마다 조건을 모두 갖췄을 때의 최대 방어 (높은 순).
   * 기준 미달 베이스는 muted. 베이스 하나로 찾았으면 표 없이 조건 태그의 정확한 명칭("이 아이템 최대 N")으로 충분
   */
  function defenseSection(g: QuickGroup, rule?: Rule): Section | undefined {
    if (!rule?.defense || g.quality === 'set' || g.quality === 'unique' || g.item.kind !== 'type') return undefined;
    const table = baseDefenseTable(catalog, rule, { typeCode: g.item.code, quality: g.quality });
    if (table.length < 2) return undefined;
    const min = rule.defense.min;
    return {
      role: 'defense',
      title: '최종 방어',
      note: `조건을 모두 갖췄을 때 · 기준 ${min}${AT_LEAST}`,
      look: 'table',
      rows: table.map((x) => {
        const b = catalog.base(x.code);
        return { text: b ? t(b.name, mode) : x.code, value: String(x.defense), ...(x.defense < min ? { tone: 'muted' as const } : {}) };
      }),
    };
  }

  function fixedSection(u: UniqueItemRecord): Section {
    return { role: 'fixed', title: '고정 옵션', note: `Lv${u.levelReq}`, look: 'tooltip', rows: fmt.uniqueOptions(u, mode).map(tooltipRow) };
  }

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

  /** 전체 비교 표의 글자: 병기 모드여도 한글만 — 영문까지 쓰면 칸이 여러 줄로 접힌다 (사용자 2026-12-20). 영문은 정확한 명칭(full)과 용도별 카드에 남는다 */
  function koreanOnly(source: CardSource, fs: HitFamily[]): CardSource {
    const ko = groupLines(fs, 'ko');
    const full = new Map([...source.core, ...source.extras.flat()].map((c) => [c.name, c.full]));
    const keep = (c: ConditionLine): ConditionLine => ({ ...c, full: full.get(c.name) ?? c.full });
    const item = ko.core.find((c) => c.item)?.text;
    return { ...source, ...(item ? { item } : {}), core: ko.core.map(keep), extras: ko.extras.map((x) => x.map(keep)) };
  }

  /** 규칙 묶음 하나: 제목 = 용도(없으면 핵심 조건), 상세 = 용도 → 필수 → 추가 옵션 → 참고 → 고정 옵션(종류로 찾은 세트·유니크) */
  /**
   * 조건 하나만 다르고 용도·선호·메모가 같은 묶음끼리 (규칙이 접두마다 따로 적힌 것: 전투 기술 3 / 팔라딘 기술 2 + 천상의 주먹 3).
   * 따로 두면 목록·카드·비교표에 같은 내용이 두 번씩 나와서 한 묶음으로 보이고, 다른 조건은 "A 또는 B" 하나로 쓴다 (사용자 2026-12-24)
   */
  function mergeFamilies(families: HitFamily[]): HitFamily[][] {
    const groups: { fs: HitFamily[]; at?: number }[] = [];
    for (const f of families) {
      const target = groups.find((x) => {
        const at = differingAt(x.fs[0]!, f);
        return at !== undefined && (x.at === undefined || x.at === at);
      });
      if (target) {
        target.at = differingAt(target.fs[0]!, f);
        target.fs.push(f);
      } else groups.push({ fs: [f] });
    }
    return groups.map((x) => x.fs);
  }
  /** 두 묶음이 핵심 조건 한 자리만 다르면 그 자리 */
  function differingAt(a: HitFamily, b: HitFamily): number | undefined {
    const use = (f: HitFamily) => f.root?.rule.use ?? f.variants[0]?.rule.use;
    if (use(a) !== use(b) || !a.root !== !b.root) return undefined;
    const [la, lb] = [fmt.familyLines(a, mode), fmt.familyLines(b, mode)];
    const texts = (cs: ConditionLine[][]) => cs.map((x) => x.map((c) => c.text).join(' + ')).join('\n');
    // 공통 조건이 있어야 (핵심이 옵션 하나뿐인 부적 '피 (35)'·'삥 (22)' 은 서로 다른 아이템이라 합치지 않는다)
    if (la.split || lb.split || la.core.length < 2 || la.core.length !== lb.core.length || texts(la.extras) !== texts(lb.extras) || JSON.stringify(la.notes) !== JSON.stringify(lb.notes)) return undefined;
    const diff = la.core.flatMap((c, i) => (c.text === lb.core[i]!.text ? [] : [i]));
    return diff.length === 1 && !la.core[diff[0]!]!.item && !la.core[diff[0]!]!.sockets ? diff[0] : undefined;
  }
  /** 합친 묶음의 줄: 첫 묶음 그대로에 다른 자리만 "A 또는 B" */
  function groupLines(fs: HitFamily[], m: DisplayMode): ReturnType<typeof fmt.familyLines> {
    const [first, ...rest] = fs.map((f) => fmt.familyLines(f, m));
    if (!rest.length) return first!;
    const at = differingAt(fs[0]!, fs[1]!)!;
    const alts = [first!, ...rest].map((l) => l.core[at]!);
    const join = (k: 'text' | 'full' | 'name') => alts.map((c) => c[k]).join(' 또는 ');
    const either: ConditionLine = { ...alts[0]!, text: join('text'), full: join('full'), name: join('name'), game: alts.flatMap((c, i) => c.game.map((x) => (i ? `또는 ${x}` : x))), unmet: false };
    return { ...first!, core: first!.core.map((c, i) => (i === at ? either : c)) };
  }

  /** 용도가 같은 묶음(mergeFamilies 의 결과 = 비교표의 한 줄)끼리 카드 한 장으로 (same-use.ts) */
  function combineUses(units: HitFamily[][]): HitFamily[][][] {
    const linesOf = (f: HitFamily) => fmt.familyLines(f, mode);
    const groups: HitFamily[][][] = [];
    for (const unit of units) {
      const target = groups.find((x) => x.flat().every((a) => unit.every((b) => sameUse(a, b, linesOf))));
      if (target) target.push(unit);
      else groups.push([unit]);
    }
    return groups;
  }

  /** '다음 중 하나' 의 후보가 수치만 달라 하나만 남는 묶음인지 — 고르는 상자가 필요 없다 */
  function onlyOneLeft([f, ...others]: HitFamily[]): boolean {
    return !!f && !others.length && !f.root && !!useOf(f) && looseCombos(comboFamilies(f), (x) => fmt.familyLines(x, mode)).length === 1;
  }

  /** 합친 카드: 용도 → 공통 필수 → 다음 중 하나(조합마다 한 줄) → 공통 선호 → 일부 조합의 선호 → 메모 */
  function comboItem(g: QuickGroup, units: HitFamily[][], pinned: Row[], tier?: string): { item: ResultItem; source: CardSource } {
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

    // 조합마다 필수 접두가 달라 그림 색이 갈리면 원래 색으로
    const images = families.map((f) => itemImages(g, f.root!.rule));
    const oneLook = images.every((x) => JSON.stringify(x) === JSON.stringify(images[0]));
    const { marked: _, ...defenseInfo } = defenseHead(g, undefined, rules);
    const bases = targetBases(g, rules);
    const head: CardHead = {
      images: oneLook ? images[0]! : itemImages(g),
      ethereal: isEthereal(g, rules),
      names: [{ text: `${t(g.item.label, mode)}${tier ? ` · ${tier}` : ''}`, copy: copyName(g.item.label, mode), tone: nameTone(g.quality) }],
      use: c.use,
      ...(bases ? { bases } : {}),
      details: completedDefense(g, rules),
      ...defenseInfo,
    };
    const listMode = mode === 'both' ? 'ko' : mode;
    const shared = mode === 'both' ? combine(families, listMode, linesOf).core : c.core;
    return {
      source,
      item: {
        key: families[0]!.root!.rule.id,
        title: c.use,
        subtitle: [...shared.map((x) => x.text), ...(c.combos.length ? [PICK_ONE] : [])].join(' + '),
        tooltip: [...c.core.map((x) => x.full), ...(c.combos.length ? [c.combos.map((x) => comboText(x, 'full')).join(' 또는 ')] : [])].join(' + '),
        accessories: c.combos.length ? [{ text: `${c.combos.length}종`, full: '필수 옵션 조합 수', tone: 'muted' }] : [],
        detail,
        card: itemCard(source, head, typeNotes),
        actions: [{ id: 'copy', label: '핵심 옵션 복사', payload: (c.combos.length ? c.combos : [[]]).map((x) => comboText([...c.core, ...x])).join(' / ') }],
      },
    };
  }

  /** 종류 공통 메모를 문장마다 한 줄로 */
  function pinnedLines(pinned: Row[]): string[] {
    return uniqueNotes(pinned.flatMap((r) => [...noteLines(r.text), ...(r.children ?? []).map((x) => x.text)]));
  }

  function familyItem(g: QuickGroup, fs: HitFamily[], pinned: Row[], groupTitle: string, tier?: string): { item: ResultItem; source: CardSource } {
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
    const listText = mode === 'both' ? [...lines.core.filter((c) => c.item), ...groupLines(fs, 'ko').core.filter((c) => !c.item)].map((c) => c.text).join(' + ') : coreText;
    const subtitle = [use ? listText : '', f.root ? '' : '+ 다음 중 하나'].filter(Boolean).join(' ');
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
    const uses = [...new Set(all.map((h) => h.rule.use).filter((u): u is string => !!u))];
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

    const n = f.variants.length;
    const itemName = lines.core.find((c) => c.item)?.text;
    const source: CardSource = { ...(use ? { use } : {}), ...(itemName ? { item: itemName } : {}), core: lines.core, extras: lines.extras, rooted, notes: lines.notes };
    // 세트·유니크 하나면 게임 툴팁처럼 그 아이템의 이름·베이스·고정 옵션. 여러 개면 아이템마다 이름을 제목으로
    const shown = g.unique ? [g.unique] : uniques;
    const only = shown.length === 1 ? shown[0]! : undefined;
    const label = { text: `${use || itemName ? t(g.item.label, mode) : groupTitle}${tier ? ` · ${tier}` : ''}`, copy: copyName(g.item.label, mode), tone: nameTone(g.quality) };
    const named: CardHead = only ? uniqueHead(only) : { ...(shown.length ? {} : { images: itemImages(g, f.root?.rule) }), names: [label] };
    const { marked, ...defenseInfo } = defenseHead(g, only, all.map((h) => h.rule));
    named.ethereal = only ? asksEthereal(only) : isEthereal(g, all.map((h) => h.rule));
    Object.assign(named, defenseInfo);
    const bases = shown.length ? undefined : targetBases(g, all.map((h) => h.rule));
    if (bases) named.bases = bases;
    if (!only) named.details = completedDefense(g, all.map((h) => h.rule));
    const head: CardHead = use ? { ...named, use } : named;
    // 세트·유니크 하나면 필수는 그 옵션·방어력 옆에 표시하고, 합칠 수 없는 조건만 따로
    const ownLines = (cs: ConditionLine[]) => cs.filter((c) => !(marked && c.kind));
    const merged = only && fs.length === 1 ? fmt.markedOptions(only, ownLines(lines.core).filter((c) => !c.item), rooted ? lines.extras.map(ownLines).filter((x) => x.length) : [], mode) : undefined;
    const ownCore = merged?.core ?? lines.core;
    const ownExtras = merged ? (rooted ? merged.extras : lines.extras.map(ownLines).filter((x) => x.length)) : lines.extras;
    const fixed = only
      ? // 게임 툴팁처럼 제목 없이 바로 옵션
        [{ role: 'fixed' as const, look: 'tooltip' as const, rows: merged?.rows ?? fixedSection(only).rows }, ...setBonusSections(only)]
      : uniques.map((u): Section => ({ ...fixedSection(u), title: t(u.name, mode), note: [defenseHead(g, u, [], true).defense?.text, `Lv${u.levelReq}`].filter(Boolean).join(' · ') }));
    const cardSource: CardSource = { ...source, core: ownCore, extras: ownExtras, ...(mode === 'both' && !merged && picksOne(source) ? { extras: koreanOnly(source, fs).extras } : {}) };
    const item: ResultItem = {
      key: (f.root ?? f.variants[0]!).rule.id,
      title: use ?? listText,
      ...(subtitle ? { subtitle } : {}),
      tooltip: lines.core.map((c) => c.full).join(' + '),
      // 대표 규칙 + 추가 조합 수(+7)는 안 보인다 (선호 옵션은 상세에서 중복 없이 보여 줌)
      accessories: n && !f.root ? [{ text: `${lines.extras.length}종`, full: '함께 필요한 옵션 후보 수', tone: 'muted' }] : [],
      detail,
      // 이어 쓰는 후보는 비교 표처럼 병기 모드여도 한글만
      card: itemCard(cardSource, head, typeNotes, sectionBlocks([...(defense ? [defense] : []), ...fixed]), !!only),
      actions: [{ id: 'copy', label: '핵심 옵션 복사', payload: coreText }, ...uniques.flatMap((u) => traderieActions(u, traderie, mode, true))],
    };
    return { item, source: mode === 'both' ? koreanOnly(source, fs) : source };
  }
}

/** 뼈대를 등급까지 통틀어 조건이 같은 베이스끼리 묶는다 (사용자 2026-12-24: 베이스마다 쓰면 같은 조건이 되풀이된다). members = 등급마다 하나 */
function sameBases(bases: RunewordBase[], asideOf: (use?: string) => string | undefined): { items: string[]; members: RunewordBase[] }[] {
  const byItem = new Map<string, RunewordBase[]>();
  for (const b of bases) byItem.set(b.item, [...(byItem.get(b.item) ?? []), b]);
  const groups = new Map<string, { items: string[]; members: RunewordBase[] }>();
  for (const [item, members] of byItem) {
    // 화면에 보이는 글자가 모두 같을 때만
    const texts = (cs: ConditionLine[]) => cs.map((c) => [c.text, c.full]);
    const key = JSON.stringify(members.map(({ quality, rules }) => [quality, rules.map((r) => [texts(r.core), r.picks.map(texts), asideOf(r.use)])]));
    const g = groups.get(key) ?? groups.set(key, { items: [], members }).get(key)!;
    g.items.push(...item.split('/'));
  }
  return [...groups.values()];
}

/** 룬워드 하나: 룬·소켓·종류·추가 패치·옵션·뼈대 */
function runewordItem(v: RunewordView, sockets: string, links: Action[]): ResultItem {
  const runes = v.runes.join(' ');
  /** 이 룬워드 이름이 아닌 용도만 덧붙인다 ("고뇌") */
  const asideOf = (use?: string) => (use && !use.includes(v.name) ? use : undefined);
  const detail: Section[] = [
    { role: 'name', rows: [{ text: '룬워드', value: v.name, copy: v.copyName, tone: 'quality.unique' }] },
    { role: 'runes', rows: [{ text: '룬', tags: v.runes.map((text, i) => ({ text, tone: 'rune', copy: v.runeNames[i]! })) }] },
    {
      role: 'sockets',
      rows: [
        {
          text: '소켓 · 종류',
          tags: [
            { text: sockets, tone: 'socket' },
            ...v.types.map((text): Tag => ({ text, tone: 'itemType' })),
            ...v.excluded.map((x): Tag => ({ text: `${x} 제외`, tone: 'muted' })),
          ],
        },
      ],
    },
    // 제목 줄 없이 간격만 (사용자 2026-12-24)
    { role: 'options', look: 'tooltip', rows: v.options.map(tooltipRow) },
    {
      role: 'bases',
      title: '뼈대',
      // 조건이 같은 베이스끼리 필수만 (규칙마다 한 줄 "상급 증뎀 15 + 5소켓", 고를 후보가 있으면 그 아래). 선호·메모는 그 베이스를 찾았을 때의 아이템 카드에서 (사용자 2026-12-24)
      rows: sameBases(v.bases, asideOf).map(({ items, members }): Row => {
        const tag = (cs: ConditionLine[]): Tag => ({ text: cs.map((c) => c.text).join(' + '), full: cs.map((c) => c.full).join(' + '), copy: cs.map((c) => c.name).join(' + '), tone: 'slot.all' });
        return {
          text: items.join(', '),
          tags: items.map((text): Tag => ({ text, tone: 'plain' })),
          children: members.flatMap((b) =>
            b.rules.map((r): Row => ({
              text: '필수',
              value: [b.quality, r.core.map((c) => c.text).join(' + ') || '조건 없음'].filter(Boolean).join(' '),
              full: r.core.map((c) => c.full).join(' + '),
              ...(asideOf(r.use) ? { aside: r.use! } : {}),
              ...(r.picks.length ? { tags: r.picks.map(tag) } : {}),
            })),
          ),
        };
      }),
      empty: `${v.types.join('·')}${v.excluded.length ? `(${v.excluded.join('·')} 제외)` : ''} ${v.sockets}소켓이면 가능`,
    },
  ];
  return {
    key: v.key, // 언어를 바꿔도 같은 줄 (목록 선택 위치 유지)
    title: v.name,
    tooltip: `${v.name} — ${runes}`,
    accessories: [{ text: `${v.sockets}솟`, full: runes, tone: 'muted' }],
    detail,
    actions: [{ id: 'copy', label: '룬 순서 복사', payload: runes }, ...links],
  };
}
