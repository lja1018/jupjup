import { squash, type LocalizedText } from './text';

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

const normalize = squash;

/** 질의가 모두 자음(초성)으로만 이루어졌는지 */
function isChoseongQuery(q: string): boolean {
  return /^[ㄱ-ㅎ]+$/.test(q);
}

/** 초성과 완성된 글자가 섞였는지 ("ㅁㄴ크", "모너ㅋ") */
export function isMixedChoseong(query: string): boolean {
  return /[ㄱ-ㅎ]/.test(query) && /[^ㄱ-ㅎ\s]/.test(query);
}

/** 초성이 든 검색어(모두 초성이거나 섞인 것)가 이름의 일부인지. 자음은 그 자리 글자의 초성과, 나머지는 글자 그대로 비교. 둘 다 squash 한 값 */
export function includesChoseong(name: string, q: string): boolean {
  if (!/[ㄱ-ㅎ]/.test(q)) return false;
  const initials = toChoseong(name);
  if (isChoseongQuery(q)) return initials.includes(q);
  const pattern = toChoseong(q);
  for (let at = initials.indexOf(pattern); at >= 0; at = initials.indexOf(pattern, at + 1)) {
    if ([...q].every((c, i) => /[ㄱ-ㅎ]/.test(c) || name[at + i] === c)) return true;
  }
  return false;
}

/**
 * 영문 이름의 일부인지. 띄어쓰기는 무시하지만("colossusbl"), 낱말 중간에서 시작해 다음 낱말로 넘어가는 것은 뺀다
 * — 영문 약어가 엉뚱한 이름에 걸린다 ("cta" → Runi[c Ta]lons)
 */
function includesEnglish(name: string, q: string): boolean {
  const words = name.split(/[\s\u00a0]+/).map(normalize);
  return words.some((w, i) => w.includes(q) || words.slice(i).join('').startsWith(q));
}

/**
 * 한글/영문/초성 매칭. 초성은 완성된 글자와 섞어 써도 된다 ("모너ㅋ").
 * 추가 별칭(약어 등)은 aliases 로 넘긴다. (예: 'ias', '공속')
 */
export function matchesQuery(
  text: LocalizedText,
  query: string,
  aliases: readonly string[] = [],
): boolean {
  const q = normalize(query);
  if (!q) return true;

  if ([text.ko, ...aliases].some((c) => normalize(c).includes(q)) || includesEnglish(text.en, q)) return true;

  return /[ㄱ-ㅎ]/.test(q) && [text.ko, ...aliases].some((c) => includesChoseong(normalize(c), q));
}
