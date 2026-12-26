import { oppositeMode, type DisplayMode } from '@jupjup/core';

/** 기본 언어(설정)와 언어 전환 — 플러그인 공용 문구. Raycast 설정 화면(package.json)은 코드를 못 읽어 같은 문구를 직접 적는다 */
export const LANGUAGE_SETTING = '기본 언어';
export const LANGUAGE_OPTIONS: { value: DisplayMode; title: string }[] = [
  { value: 'ko', title: '한글' },
  { value: 'both', title: '한글 (English)' },
  { value: 'en', title: 'English' },
];

/** 설정을 바꾼 적이 없을 때 (Raycast 는 package.json 의 default 도 같은 값) */
export const DEFAULT_LANGUAGE: DisplayMode = 'ko';

/** 저장된 값 → 표시 방식 (모르는 값이면 fallback) */
export function parseDisplayMode(value: unknown, fallback: DisplayMode = DEFAULT_LANGUAGE): DisplayMode {
  return LANGUAGE_OPTIONS.find((o) => o.value === value)?.value ?? fallback;
}

export interface LanguageSwitch {
  /** 전환했을 때의 표시 방식 */
  mode: DisplayMode;
  /** 반대 언어 이름 ("English" / "한글"). 데스크톱 버튼 글자 */
  language: string;
  /** 누르고 있는 동안 바뀌는 버튼의 설명 (데스크톱 툴팁) */
  hold: string;
  /** 누를 때마다 바뀌는 동작 (누르고 있기를 지원하지 않는 Raycast). */
  toggle: string;
}

/** 지금 표시에서 반대 언어로 바꾸는 버튼 */
export function languageSwitch(current: DisplayMode): LanguageSwitch {
  const mode = oppositeMode(current);
  const language = mode === 'en' ? 'English' : '한글';
  return { mode, language, hold: `누르고 있으면 ${language}로 보기`, toggle: `${language}로 보기` };
}
