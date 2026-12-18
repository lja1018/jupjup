/**
 * 잘못 친 검색어를 다루는 글자 도구: 한글 → 낱자, 영문 자판 → 한글, 낱자 단위 거리.
 * 이름 목록은 모른다 (그건 catalog/suggest.ts).
 */

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const HANGUL_START = 0xac00;

/** 한글 음절을 낱자로 푼다 ("모너크" → ㅁㅗㄴㅓㅋㅡ). 그 외 글자는 그대로 */
export function toJamo(input: string): string {
  return input.replace(/[가-힣]/g, (ch) => {
    const n = ch.charCodeAt(0) - HANGUL_START;
    return CHO[Math.floor(n / 588)]! + JUNG[Math.floor((n % 588) / 28)]! + JONG[n % 28]!;
  });
}

/** 두벌식 자판 */
const KEYS: Record<string, string> = {
  q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ',
  a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ',
  z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ',
  Q: 'ㅃ', W: 'ㅉ', E: 'ㄸ', R: 'ㄲ', T: 'ㅆ', O: 'ㅒ', P: 'ㅖ',
};
const COMPOUND: Record<string, string> = {
  ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ',
  ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ',
};
const SPLIT = new Map(Object.entries(COMPOUND).map(([pair, one]) => [one, pair]));

/** 자판을 누른 순서대로 푼 낱자. 겹홀소리·겹받침도 나눈다 ("과" → ㄱㅗㅏ) — 쓰다 만 글자가 앞부분인지 비교할 때 */
export function toKeystrokes(input: string): string {
  return [...toJamo(input)].map((c) => SPLIT.get(c) ?? c).join('');
}

const isVowel = (c: string | undefined): boolean => !!c && JUNG.includes(c);

/** 낱자 나열 → 음절. 음절이 되지 못하고 남는 낱자가 있으면 undefined */
function compose(jamo: string): string | undefined {
  let out = '';
  for (let i = 0; i < jamo.length; ) {
    const cho = CHO.indexOf(jamo[i]!);
    if (cho < 0 || !isVowel(jamo[i + 1])) return undefined;
    let vowel = jamo[i + 1]!;
    i += 2;
    const wide = COMPOUND[vowel + (jamo[i] ?? '')];
    if (wide) {
      vowel = wide;
      i++;
    }
    // 뒤에 모음이 오는 자음은 다음 음절의 첫소리
    let final = '';
    if (i < jamo.length && JONG.includes(jamo[i]!) && !isVowel(jamo[i + 1])) {
      final = jamo[i++]!;
      const pair = COMPOUND[final + (jamo[i] ?? '')];
      if (pair && !isVowel(jamo[i + 1])) {
        final = pair;
        i++;
      }
    }
    out += String.fromCharCode(HANGUL_START + cho * 588 + JUNG.indexOf(vowel) * 28 + JONG.indexOf(final));
  }
  return out;
}

/**
 * 영문 자판으로 친 한글을 되돌린다 ("ahsjzm" → 모너크, "매직 ahsjzm" → 매직 모너크).
 * 온전한 음절이 되지 않는 영문이 하나라도 있거나(cta·mf) 바뀐 글자가 두 음절이 안 되면 undefined — 영문 검색어로 본다
 */
export function fromEnglishKeys(input: string): string | undefined {
  let syllables = 0;
  let failed = false;
  const out = input.replace(/[a-z]+/gi, (run) => {
    const jamo = [...run].map((c) => KEYS[c] ?? KEYS[c.toLowerCase()]!).join('');
    const text = compose(jamo);
    if (text === undefined) failed = true;
    syllables += text?.length ?? 0;
    return text ?? run;
  });
  return failed || syllables < 2 ? undefined : out;
}

/** 소리·자판이 가까워 자주 바꿔 치는 낱자. 바꿔 쓴 값을 반으로 친다 */
const SIMILAR = ['ㄱㄲㅋ', 'ㄷㄸㅌ', 'ㅂㅃㅍ', 'ㅅㅆ', 'ㅈㅉㅊ', 'ㅐㅔㅒㅖ', 'ㅙㅚㅞ', 'ㅏㅓ', 'ㅏㅑ', 'ㅓㅕ', 'ㅗㅜ', 'ㅗㅛ', 'ㅜㅠ', 'ㅡㅓ', 'ㅡㅜ'];
/** 낱자 쌍 → 바꿔 쓴 값. 이름 수천 개와 비교하므로 한글 낱자(U+3131~)끼리는 표로 */
const JAMO_START = 0x3131;
const JAMO_COUNT = 64;
const SWAP = new Float64Array(JAMO_COUNT * JAMO_COUNT).fill(1);
for (let i = 0; i < JAMO_COUNT; i++) SWAP[i * JAMO_COUNT + i] = 0;
for (const g of SIMILAR) {
  for (const a of g) for (const b of g) if (a !== b) SWAP[(a.charCodeAt(0) - JAMO_START) * JAMO_COUNT + b.charCodeAt(0) - JAMO_START] = 0.5;
}
function swapCost(a: number, b: number): number {
  if (a === b) return 0;
  const i = a - JAMO_START;
  const j = b - JAMO_START;
  return i >= 0 && i < JAMO_COUNT && j >= 0 && j < JAMO_COUNT ? SWAP[i * JAMO_COUNT + j]! : 1;
}
/** 소리 없는 첫소리 ㅇ 은 있고 없고가 반 ("몬아크" = "모나크"). 받침 ㅇ 은 소리가 나므로 다른 낱자와 같다 ("라팅" ≠ "라티") */
const SILENT = 'ㅇ'.charCodeAt(0);
const gapCost = (s: string, i: number): number => (s.charCodeAt(i) === SILENT && isVowel(s[i + 1]) ? 0.5 : 1);

export interface TypoDistance {
  /** 전체끼리의 거리 */
  full: number;
  /** 이름의 앞부분과의 거리 (이름을 쓰다 만 검색어) */
  prefix: number;
}

const FAR: TypoDistance = { full: Infinity, prefix: Infinity };

/**
 * 낱자로 푼 검색어와 이름의 거리 (빠짐·더함·바꿈·이웃한 글자의 자리 바꿈).
 * 둘 다 limit 을 넘는 것이 분명해지면 중간에 그만둔다 (넘은 쪽은 Infinity)
 */
export function typoDistance(query: string, name: string, limit: number): TypoDistance {
  const n = query.length;
  let before = new Float64Array(n + 1);
  let prev = new Float64Array(n + 1);
  let row = new Float64Array(n + 1);
  const queryGap = Array.from(query, (_, j) => gapCost(query, j));
  for (let j = 1; j <= n; j++) prev[j] = prev[j - 1]! + queryGap[j - 1]!;
  let prefix = prev[n]!;
  let prevBest = 0;
  let above = -1;
  for (let i = 1; i <= name.length; i++) {
    const c = name.charCodeAt(i - 1);
    const gap = gapCost(name, i - 1);
    let best = (row[0] = prev[0]! + gap);
    let left = -1;
    for (let j = 1; j <= n; j++) {
      const q = query.charCodeAt(j - 1);
      let d = prev[j - 1]! + swapCost(q, c);
      const skipName = prev[j]! + gap;
      if (skipName < d) d = skipName;
      const skipQuery = row[j - 1]! + queryGap[j - 1]!;
      if (skipQuery < d) d = skipQuery;
      if (q === above && left === c) d = Math.min(d, before[j - 2]! + 1);
      row[j] = d;
      if (d < best) best = d;
      left = q;
    }
    if (row[n]! < prefix) prefix = row[n]!;
    // 자리 바꿈은 두 줄 앞을 쓰므로 한 줄 더 본다
    if (best > limit && prevBest > limit) return prefix <= limit ? { full: Infinity, prefix } : FAR;
    [before, prev, row] = [prev, row, before];
    prevBest = best;
    above = c;
  }
  return { full: prev[n]!, prefix };
}
