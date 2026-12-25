import {
  aliasCraftRecipes,
  includesChoseong,
  isBlankQuery,
  isMixedChoseong,
  isRunewordName,
  searchAppraise,
  searchUniques,
  squash,
  type AppraiseSearch,
  type Catalog,
  type DisplayMode,
  type Rule,
  type TypeNote,
} from '@jupjup/core';
import type { RunewordRecord } from '@jupjup/data';
import { craftRecipeGroup } from './craft-recipes';
import { createDefenseLines } from './defense-lines';
import { createFormatter } from './format';
import { sectionBlocks } from './item-card';
import { createItemGroup } from './item-group';
import { createItemParts } from './item-parts';
import type { AppraiseScreen, ResultGroup, ResultItem } from './layout';
import { narrowResults, type NarrowBy } from './narrow';
import { withRuneGroups } from './rune-groups';
import { runewordItem } from './runeword-item';
import type { ScreenContext } from './screen-context';
import { createScreenEmpty } from './screen-empty';
import { sunderCharmGroup } from './sunder-charms';
import { DEFAULT_TRADERIE_FILTER, traderieActions, type TraderieFilter } from './traderie';

export { noteLines, noteOutline } from './note-lines';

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

/** 감정 화면: 키워드 → 룬워드 + 아이템 × 등급별 규칙 묶음 + 크래프트 조합법 */
export function appraiseScreen(catalog: Catalog, input: AppraiseInput): AppraiseScreen {
  const { query, rules, notes, mode, traderie = DEFAULT_TRADERIE_FILTER, narrowBy = 'quality' } = input;
  if (isBlankQuery(query)) {
    return { query, groups: [], empty: { title: '등급 + 아이템을 입력하세요', description: '예: 매직 모너크 · 레어 반지 · 노멀 에테 콜로서스 블레이드 · 유니크 장갑 · 블러드 벨트 · 상악벨트' } };
  }
  const search = input.search ?? searchAppraise(catalog, rules, query);
  const { quick, crafts, sunders, runes } = search;
  const runewords = search.runewords.slice(0, 8);
  const fmt = createFormatter(catalog);
  const ctx: ScreenContext = { catalog, rules, notes, mode, traderie, quick, fmt };
  const parts = createItemParts(ctx);
  const defenses = createDefenseLines(ctx, parts);
  const empties = createScreenEmpty(ctx, query, defenses);

  let groups: ResultGroup[] = quick.groups.map(createItemGroup(ctx, parts, defenses, empties));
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

  const empty = groups.length ? undefined : empties.noResults(search);
  const narrow = !narrowBy || quick.query.quality
    ? undefined
    : narrowResults(narrowBy, query, quick.query.ethereal, groups, quick.groups, (q) => appraiseScreen(catalog, { query: q, rules, notes, mode, traderie, narrowBy: false }));
  return { query, ...(narrow ? { narrow } : {}), groups, ...(empty ? { empty } : {}) };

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
    const table = defenses.runewordTable(rw);
    if (!table) return item;
    const at = item.detail.findIndex((x) => x.role === 'sockets') + 1;
    return { ...item, card: { blocks: [...sectionBlocks(item.detail.slice(0, at)), table, ...sectionBlocks(item.detail.slice(at))] } };
  }
}
