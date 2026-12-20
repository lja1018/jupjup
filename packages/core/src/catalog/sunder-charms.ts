import type { SunderCharmRecord, UniqueItemRecord } from '@jupjup/data';
import { matchesQuery, toChoseong } from '../i18n/search';
import { squash } from '../i18n/text';
import { TERMS } from '../rules/terms';
import type { Catalog } from './catalog';
import { parseKeywords } from './quick';

/**
 * 파괴참(Sunder Charm) 조합법 검색 ("파괴참" → 6종, "추위의 파열" · "냉파참" · "콜드 파괴참" → 그 하나).
 * 조합법은 사실 정보라 규칙(가치)과 무관하다.
 */
export interface SunderCharm {
  recipe: SunderCharmRecord;
  /** 재료 = 잠복하는 파괴참 */
  latent: UniqueItemRecord;
  /** 결과 = 새로워진 파괴참 */
  renewed: UniqueItemRecord;
  /** 검색 별칭 (terms.json sunders) */
  aliases: string[];
}

/** 파괴참 전체를 부르는 이름 */
const FAMILY = '파괴참';

const memo = new WeakMap<Catalog, SunderCharm[]>();

export function sunderCharms(catalog: Catalog): SunderCharm[] {
  let all = memo.get(catalog);
  if (!all) {
    const unique = (key: string) => catalog.data.uniques?.find((u) => u.kind === 'unique' && u.key === key);
    all = (catalog.data.sunderCharms ?? []).flatMap((recipe) => {
      const latent = unique(recipe.input);
      const renewed = unique(recipe.output);
      return latent && renewed ? [{ recipe, latent, renewed, aliases: TERMS.sunders[recipe.input] ?? [] }] : [];
    });
    memo.set(catalog, all);
  }
  return all;
}

export interface SunderSearchResult {
  charms: SunderCharm[];
  /** 이름·별칭을 다 썼는지 (파괴참을 찾는 것이 분명함 → 화면 맨 앞) */
  exact: boolean;
  /** 검색어가 한쪽 이름만 가리킬 때 ("잠복하는 추위의 파열"). 없으면 둘 다 */
  only?: 'latent' | 'renewed';
}

/** 띄어 쓴 낱말의 순서를 무시한 값 ("파괴참 콜드" = "콜드 파괴참") */
const anyOrder = (text: string) => text.trim().split(/\s+/).map(squash).sort().join(' ');

export function searchSunderCharms(catalog: Catalog, input: string): SunderSearchResult {
  const found = searchText(catalog, input);
  if (found.charms.length) return { ...found, ...onlySide(found.charms, input) };
  // "유니크 파괴참". 그 밖의 등급 낱말은 떼지 않는다 — "매직 파괴참" 의 매직은 속성이다
  const { quality, text } = parseKeywords(input);
  return quality === 'unique' ? searchText(catalog, text) : found;
}

function onlySide(charms: SunderCharm[], input: string): Pick<SunderSearchResult, 'only'> {
  const latent = charms.some((c) => matchesQuery(c.latent.name, input));
  const renewed = charms.some((c) => matchesQuery(c.renewed.name, input));
  return latent === renewed ? {} : { only: latent ? 'latent' : 'renewed' };
}

function searchText(catalog: Catalog, input: string): SunderSearchResult {
  const all = sunderCharms(catalog);
  const q = squash(input);
  if (q.length < 2) return { charms: [], exact: false };
  if (q === FAMILY || q === toChoseong(FAMILY)) return { charms: all, exact: true };

  // "추위의 파열" 처럼 "잠복하는"·"새로워진" 을 뺀 이름도 정식 이름으로 본다 (두 이름에 공통인 뒷부분)
  const isName = (c: SunderCharm) =>
    (['ko', 'en'] as const).some((lang) => {
      const names = [c.latent.name[lang], c.renewed.name[lang]];
      return names.some((n) => squash(n) === q) || names.every((n) => squash(n.split(/\s+/).slice(1).join(' ')) === q);
    });
  const isAlias = (c: SunderCharm) => c.aliases.some((a) => squash(a) === q || toChoseong(squash(a)) === q || anyOrder(a) === anyOrder(input));
  const exact = all.filter((c) => isName(c) || isAlias(c));
  if (exact.length) return { charms: exact, exact: true };

  // 쓰다 만 이름. 속성 낱말만 쓴 것("파이어")은 파괴참을 찾는 것이 아니다
  const isPartial = (c: SunderCharm) =>
    matchesQuery(c.latent.name, input) ||
    matchesQuery(c.renewed.name, input) ||
    [FAMILY, ...c.aliases].some((a) => squash(a).startsWith(q) && (!/\s/.test(a) || q.includes('파괴')));
  return { charms: all.filter(isPartial), exact: false };
}
