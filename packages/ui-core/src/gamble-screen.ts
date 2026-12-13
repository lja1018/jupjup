import { displayText, gambleQualityChances, gambleTypeCode, searchGamble, typeLabel, type Catalog, type DisplayMode } from '@jupjup/core';
import { QUALITY_LABEL } from './format';
import type { EmptyState, Row } from './layout';

/**
 * 도박 정보 화면: 등급 확률 + 살 수 있는 베이스 목록. 확률은 등급 확률만 보인다 (사용자 결정 2026-12-13).
 * 감정과 별개인 정보 전용 화면 — 규칙(packages/rules)을 쓰지 않는다 (사용자 결정 2026-12-12).
 */
export interface GambleScreen {
  /** 등급 확률: text = 등급, value = 확률, aside = "2,000번에 1번" */
  quality: Row[];
  /** 살 수 있는 베이스, 아이템 종류별 */
  groups: { key: string; title: string; items: { key: string; title: string }[] }[];
  /** "121종" 또는 검색 결과 "3/121종" */
  count: string;
  /** groups 가 비었을 때 */
  empty?: EmptyState;
}

/** 플러그인이 직접 쓰는 공통 문구 */
export const GAMBLE_TEXT = {
  title: '도박',
  placeholder: '써클릿, 장갑, 모너크 …',
  quality: '등급 확률',
  bases: '살 수 있는 베이스',
} as const;

export function gambleScreen(catalog: Catalog, input: { query: string; mode: DisplayMode }): GambleScreen {
  const { query, mode } = input;
  // 난이도 셋의 값이 같아서 나누지 않는다 (같은지는 gamble-screen.real.test.ts 가 확인)
  const odds = catalog.data.gamble?.odds[0];
  const chances = odds && gambleQualityChances(odds);
  const quality: Row[] = chances
    ? (['unique', 'set', 'rare', 'magic'] as const).map((q) => ({
        text: displayText(QUALITY_LABEL[q]!, mode === 'en' ? 'en' : 'ko'),
        value: `${Number((chances[q] * 100).toFixed(2))}%`,
        ...(q === 'magic' ? {} : { aside: `${Math.round(1 / chances[q]).toLocaleString('en-US')}번에 1번` }),
        tone: `quality.${q}` as const,
      }))
    : [];

  const found = searchGamble(catalog, query);
  const total = searchGamble(catalog, '').length;
  const groups = new Map<string, GambleScreen['groups'][number]>();
  for (const base of found) {
    const type = gambleTypeCode(catalog, base);
    const group = groups.get(type) ?? { key: type, title: displayText(typeLabel(catalog, type), mode), items: [] };
    groups.set(type, group);
    group.items.push({ key: base.code, title: displayText(base.name, mode) });
  }

  return {
    quality,
    groups: [...groups.values()],
    count: found.length === total ? `${total}종` : `${found.length}/${total}종`,
    ...(groups.size ? {} : { empty: { title: '도박 목록에 없습니다' } }),
  };
}
