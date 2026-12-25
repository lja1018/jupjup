import { CRAFT_FAMILY_NAMES, displayText, type CraftFamily, type DisplayMode, type LocalizedText } from '@jupjup/core';

/** 카탈로그 없이 쓰는 표시 이름 (등급·크래프트 계열·색·베이스 등급)과 언어 고르기 */

export const t = (text: LocalizedText, mode: DisplayMode): string => displayText(text, mode);

export function range(min: number, max: number): string {
  return min === max ? `${min}` : `${min}~${max}`;
}

export const QUALITY_LABEL: Record<string, LocalizedText> = {
  magic: { ko: '매직', en: 'Magic' },
  rare: { ko: '레어', en: 'Rare' },
  crafted: { ko: '크래프트', en: 'Crafted' },
  normal: { ko: '노멀', en: 'Normal' },
  superior: { ko: '상급', en: 'Superior' },
  set: { ko: '세트', en: 'Set' },
  unique: { ko: '유니크', en: 'Unique' },
  runeword: { ko: '룬워드', en: 'Runeword' },
};

/** 복사할 이름: 병기 없이 한 언어만 (영어 표시면 영어, 아니면 한글) */
export const copyName = (x: LocalizedText, mode: DisplayMode) => (mode === 'en' ? x.en || x.ko : x.ko || x.en);

/** 크래프트 종류 */
export const CRAFT_LABEL: Record<CraftFamily, LocalizedText> = CRAFT_FAMILY_NAMES;

/** 접사 transformcolor 코드 → 색 이름. 게임 데이터 colors.txt 의 영문 이름 그대로 (화면 언어와 무관, 번역하지 않음) */
export const COLOR_LABEL: Record<string, string> = {
  whit: 'White', lgry: 'Light Grey', dgry: 'Dark Grey', blac: 'Black',
  lblu: 'Light Blue', dblu: 'Dark Blue', cblu: 'Crystal Blue',
  lred: 'Light Red', dred: 'Dark Red', cred: 'Crystal Red',
  lgrn: 'Light Green', dgrn: 'Dark Green', cgrn: 'Crystal Green',
  lyel: 'Light Yellow', dyel: 'Dark Yellow', lgld: 'Light Gold', dgld: 'Dark Gold',
  lpur: 'Light Purple', dpur: 'Dark Purple', oran: 'Orange', bwht: 'Bright White',
};

/** 문구에서 색 이름 덧붙임을 뺀 것: "라흡 (Crystal Red)" → "라흡" (색 이름을 묶음 앞에 한 번만 쓸 때) */
export const withoutColorNote = (text: string) => Object.values(COLOR_LABEL).reduce((s, x) => s.replaceAll(` (${x})`, ''), text);

/** transformcolor 코드 → 태그 색. 이름과 비슷한 색으로, 배경에서 읽히게 밝기를 맞춘 것 (검정은 어두운 화면에서 회색) */
export const ITEM_COLOR: Record<string, { light: string; dark: string }> = {
  whit: { light: '#767676', dark: '#F2F2F2' },
  lgry: { light: '#7A7A7A', dark: '#C8C8C8' },
  dgry: { light: '#505050', dark: '#9A9A9A' },
  blac: { light: '#111111', dark: '#8C8C8C' },
  lblu: { light: '#3A7FC4', dark: '#9CCBFF' },
  dblu: { light: '#1C2FA0', dark: '#6F86FF' },
  cblu: { light: '#00869C', dark: '#45E0F5' },
  lred: { light: '#D0504A', dark: '#FF9C94' },
  dred: { light: '#8B1010', dark: '#E25048' },
  cred: { light: '#D6103F', dark: '#FF5C85' },
  lgrn: { light: '#3C8F3C', dark: '#9BE89B' },
  dgrn: { light: '#14601F', dark: '#4DAF57' },
  cgrn: { light: '#008A68', dark: '#45EDBB' },
  lyel: { light: '#8F7F00', dark: '#FFF48A' },
  dyel: { light: '#7D6B00', dark: '#E3C800' },
  lgld: { light: '#97732A', dark: '#F2D795' },
  dgld: { light: '#80550A', dark: '#CC9630' },
  lpur: { light: '#8E5BC4', dark: '#D3AEFF' },
  dpur: { light: '#5A1E96', dark: '#A66BEB' },
  oran: { light: '#B85400', dark: '#FF9A4D' },
  bwht: { light: '#6B6B6B', dark: '#FFFFFF' },
};

/** 등급 색 (게임 아이템 이름 색 — 밝은 화면에선 읽히게 진하게) */
export const QUALITY_COLOR: Record<string, { light: string; dark: string }> = {
  normal: { light: '#6B6B6B', dark: '#FFFFFF' },
  superior: { light: '#6B6B6B', dark: '#FFFFFF' },
  magic: { light: '#3A3AD6', dark: '#6969FF' },
  rare: { light: '#A89200', dark: '#FFFF64' },
  crafted: { light: '#C26E00', dark: '#FFA800' },
  set: { light: '#159A15', dark: '#00FF00' },
  unique: { light: '#8C7440', dark: '#C7B377' },
};

export const BASE_TIER_LABEL: Record<'normal' | 'exceptional' | 'elite', string> = {
  normal: '일반',
  exceptional: '익셉셔널',
  elite: '엘리트',
};
