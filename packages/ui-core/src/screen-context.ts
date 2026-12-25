import type { Catalog, DisplayMode, QuickResult, Rule, TypeNote } from '@jupjup/core';
import type { Formatter } from './format';
import type { TraderieFilter } from './traderie';

/** 감정 화면 하나를 만드는 동안 바뀌지 않는 것 — 화면 조각을 만드는 파일들이 함께 쓴다 */
export interface ScreenContext {
  catalog: Catalog;
  rules: Rule[];
  notes: TypeNote[];
  mode: DisplayMode;
  traderie: TraderieFilter;
  /** 검색어로 찾은 아이템 × 등급 */
  quick: QuickResult;
  fmt: Formatter;
}
