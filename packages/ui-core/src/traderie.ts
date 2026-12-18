import type { DisplayMode, LocalizedText } from '@jupjup/core';
import { t } from './format';
import type { Action } from './layout';

/**
 * 트레더리(traderie.com) 판매 목록 주소 — 고정 옵션 아이템(세트·유니크·룬워드)만.
 * 앱은 트레더리에 요청하지 않는다 (자동 접근을 거절하는 사이트) — 주소만 만들고, 사용자가 누르면 각 플러그인이 브라우저로 연다.
 * 주소 형식·예외는 검색 엔진에 나온 실제 주소 기준 (2026-12-13, TODO.md)
 */
const PRODUCT_URL = 'https://traderie.com/diablo2resurrected/product/';

/** 판매 목록을 거르는 조건 (설정에 저장). 'all' = 주소에 조건을 붙이지 않음 */
export interface TraderieFilter {
  ladder: 'all' | 'ladder' | 'non-ladder';
  mode: 'all' | 'softcore' | 'hardcore';
}
export const DEFAULT_TRADERIE_FILTER: TraderieFilter = { ladder: 'all', mode: 'all' };

/** 설정 문구. Raycast 설정 화면(package.json)은 코드를 못 읽어 같은 문구를 직접 적는다 (traderie.real.test.ts 가 대조) */
export const TRADERIE_SETTINGS: { [K in keyof TraderieFilter]: { title: string; options: { value: TraderieFilter[K]; title: string }[] } } = {
  ladder: {
    title: '트레더리 래더',
    options: [
      { value: 'all', title: '전체' },
      { value: 'ladder', title: '래더' },
      { value: 'non-ladder', title: '비래더' },
    ],
  },
  mode: {
    title: '트레더리 모드',
    options: [
      { value: 'all', title: '전체' },
      { value: 'softcore', title: '소프트코어' },
      { value: 'hardcore', title: '하드코어' },
    ],
  },
};

/** 저장된 값 → 조건 (모르는 값은 전체) */
export function parseTraderieFilter(saved: unknown): TraderieFilter {
  const raw = (typeof saved === 'object' && saved !== null ? saved : {}) as Record<string, unknown>;
  return {
    ladder: TRADERIE_SETTINGS.ladder.options.find((o) => o.value === raw.ladder)?.value ?? 'all',
    mode: TRADERIE_SETTINGS.mode.options.find((o) => o.value === raw.mode)?.value ?? 'all',
  };
}

/** 영문 이름 → 주소 조각: 소문자, 작은따옴표 제거, 나머지 기호·공백은 '-' ("Trang-Oul's Claws" → trang-ouls-claws) */
export function traderieSlug(nameEn: string): string {
  return nameEn.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function traderieUrl(slug: string, filter: TraderieFilter): string {
  const query = [
    ...(filter.mode === 'all' ? [] : [`prop_Mode=${filter.mode}`]),
    ...(filter.ladder === 'all' ? [] : [`prop_Ladder=${filter.ladder === 'ladder'}`]),
  ].join('&');
  return `${PRODUCT_URL}${slug}${query ? `?${query}` : ''}`;
}

/** 이름대로 만든 주소가 아닌 아이템 (게임 데이터 키 → 트레더리 페이지). label = 한 아이템이 여러 페이지로 나뉠 때의 구분 */
const PAGES: Record<string, { slug: string; label?: LocalizedText }[]> = {
  // 룬워드와 이름이 같다 (룬워드는 Runeword17)
  'Crescent Moon': [{ slug: 'crescent-moon-amulet' }],
  // swordguard 는 "[old]" 페이지
  Swordguard: [{ slug: 'swordguard-unique' }],
  // 속성 × 발동 조건마다 따로
  'Rainbow Facet': (
    [
      ['fire', '화염', 'Fire'],
      ['lightning', '번개', 'Lightning'],
      ['cold', '냉기', 'Cold'],
      ['poison', '독', 'Poison'],
    ] as const
  ).flatMap(([slug, ko, en]) => [
    { slug: `rainbow-facet-${slug}-death`, label: { ko: `${ko} · 사망`, en: `${en} Death` } },
    { slug: `rainbow-facet-${slug}-level-up`, label: { ko: `${ko} · 레벨업`, en: `${en} Level-up` } },
  ]),
};

/**
 * 아이템 → 판매 목록을 여는 동작 (보통 하나). 주소는 화면 언어와 상관없이 영문 이름으로 만든다.
 * named = 문구에 아이템 이름을 넣는다 (부위로 찾아 어느 아이템인지 따로 적어야 할 때)
 */
export function traderieActions(item: { key: string; name: LocalizedText }, filter: TraderieFilter, mode: DisplayMode, named = false): Extract<Action, { id: 'open' }>[] {
  const pages = PAGES[item.key] ?? [{ slug: traderieSlug(item.name.en), label: undefined }];
  return pages.map(({ slug, label }) => {
    const what = [...(named ? [t(item.name, mode)] : []), ...(label ? [t(label, mode)] : [])].join(' ');
    return { id: 'open', label: what ? `트레더리: ${what}` : '트레더리에서 보기', payload: traderieUrl(slug, filter) };
  });
}
