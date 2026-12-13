/** "v1.2.3-beta.1+build" → 숫자 셋 + 시험판 표시. 버전 형태가 아니면 null */
function parseVersion(text: string): { core: number[]; pre: string[] } | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text.trim());
  return m ? { core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4]?.split('.') ?? [] } : null;
}

/** 시험판 표시 한 칸 비교: 숫자끼리는 크기, 숫자 < 글자, 글자끼리는 사전 순 */
function comparePre(a: string, b: string): number {
  const [na, nb] = [/^\d+$/.test(a), /^\d+$/.test(b)];
  if (na && nb) return Number(a) - Number(b);
  if (na !== nb) return na ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** candidate 가 current 보다 새 버전인지 (SemVer 순서). 둘 중 하나라도 버전 형태가 아니면 false */
export function isNewerVersion(candidate: string, current: string): boolean {
  const [a, b] = [parseVersion(candidate), parseVersion(current)];
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a.core[i] !== b.core[i]) return a.core[i]! > b.core[i]!;
  // 같은 번호면 정식 > 시험판
  if (!a.pre.length || !b.pre.length) return !a.pre.length && b.pre.length > 0;
  for (let i = 0; i < Math.min(a.pre.length, b.pre.length); i++) {
    const d = comparePre(a.pre[i]!, b.pre[i]!);
    if (d) return d > 0;
  }
  return a.pre.length > b.pre.length;
}
