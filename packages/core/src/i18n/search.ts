import type { LocalizedText } from './text';

const CHOSEONG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const;

const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;

/** 한글 음절을 초성으로 변환 (그 외 문자는 그대로) */
export function toChoseong(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0)!;
    if (code >= HANGUL_START && code <= HANGUL_END) {
      out += CHOSEONG[Math.floor((code - HANGUL_START) / 588)];
    } else {
      out += ch;
    }
  }
  return out;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, '');
}

/** 질의가 모두 자음(초성)으로만 이루어졌는지 */
function isChoseongQuery(q: string): boolean {
  return /^[ㄱ-ㅎ]+$/.test(q);
}

/**
 * 한글/영문/초성 매칭.
 * 추가 별칭(약어 등)은 aliases 로 넘긴다. (예: 'ias', '공속')
 */
export function matchesQuery(
  text: LocalizedText,
  query: string,
  aliases: readonly string[] = [],
): boolean {
  const q = normalize(query);
  if (!q) return true;

  const candidates = [text.ko, text.en, ...aliases].map(normalize);
  if (candidates.some((c) => c.includes(q))) return true;

  if (isChoseongQuery(q)) {
    return [text.ko, ...aliases].some((c) => toChoseong(normalize(c)).includes(q));
  }
  return false;
}
