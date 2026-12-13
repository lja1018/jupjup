export type Locale = 'ko' | 'en';

/**
 * 공백 정리. 게임 공식 문자열에는 줄바꿈 없는 공백(U+00A0, 예: "정신\u00a0결계")이 섞여 있어
 * 문자열을 비교할 때(검색·별칭·OCR 역매칭)는 반드시 이 함수들을 거친다. 표시용 원문은 그대로 둔다.
 */
const SPACES = /[\s\u00a0\u2007\u202f\u200b]+/g;
/** 모든 공백 종류 → 일반 공백 하나, 앞뒤 공백 제거 */
export function normalizeSpaces(s: string): string {
  return s.replace(SPACES, ' ').trim();
}
/** 비교용 키: 소문자 + 공백 전부 제거 ("정신 결계" = "정신결계" = "정신\u00a0결계") */
export function squash(s: string): string {
  return s.toLowerCase().replace(SPACES, '');
}

/** 모든 고유명사는 한/영 텍스트를 함께 가진다 */
export interface LocalizedText {
  ko: string;
  en: string;
}

/**
 * 표시 방식
 * - ko: 한글만
 * - both: 한글 (English)
 * - en: English
 */
export type DisplayMode = 'ko' | 'both' | 'en';

/** 언어 전환 버튼을 누르는 동안의 반대 언어. 한글이 섞인 표시(ko·both)의 반대는 영어, 영어의 반대는 한글 */
export function oppositeMode(mode: DisplayMode): DisplayMode {
  return mode === 'en' ? 'ko' : 'en';
}

export function displayText(text: LocalizedText, mode: DisplayMode): string {
  switch (mode) {
    case 'ko':
      return text.ko || text.en;
    case 'en':
      return text.en || text.ko;
    case 'both':
      if (!text.ko) return text.en;
      if (!text.en || text.ko === text.en) return text.ko;
      return `${text.ko} (${text.en})`;
  }
}
