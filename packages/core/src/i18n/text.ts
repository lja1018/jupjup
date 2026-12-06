export type Locale = 'ko' | 'en';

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
