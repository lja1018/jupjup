/**
 * D2 excel .txt 파서.
 * - 탭 구분, CRLF/LF 모두 허용, UTF-8 BOM 제거
 * - 칸 전체가 큰따옴표로 감싸이면 벗긴다 (`"110, Previously Ladder Only"` → `110, Previously Ladder Only`, 안의 `""` → `"`).
 *   엑셀이 쉼표 든 칸을 저장할 때 붙이는 따옴표. 칸 안에 탭·줄바꿈은 없어 줄·탭 단위로 나눠도 된다
 * - 첫 줄이 헤더. 헤더 키는 소문자로 정규화한다 (D2R 패치마다 대소문자가 섞여 있음)
 * - 중복 헤더는 두 번째부터 `name#2`, `name#3` 으로 구분
 */

export type TsvRow = Readonly<Record<string, string>>;

export interface TsvTable {
  /** 원본 헤더 (대소문자 유지) */
  headers: string[];
  /** 정규화된 키 (소문자, 중복은 #n) — headers 와 같은 순서 */
  keys: string[];
  rows: TsvRow[];
}

export function parseTsv(text: string): TsvTable {
  const lines = stripBom(text).split(/\r?\n/);
  const headerLine = lines.shift();
  if (headerLine === undefined || headerLine.trim() === '') {
    return { headers: [], keys: [], rows: [] };
  }
  const headers = headerLine.split('\t');
  const seen = new Map<string, number>();
  const keys = headers.map((h) => {
    const base = h.trim().toLowerCase();
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });

  const rows: TsvRow[] = [];
  for (const line of lines) {
    if (line.trim() === '') continue;
    const cells = line.split('\t');
    const row: Record<string, string> = {};
    keys.forEach((k, i) => {
      if (k === '') return;
      row[k] = unquote((cells[i] ?? '').trim());
    });
    rows.push(row);
  }
  return { headers, keys, rows };
}

/** `"a,b"` → `a,b` (칸 전체를 감싼 따옴표만, `""` 는 `"` 하나로) */
function unquote(cell: string): string {
  return cell.length >= 2 && cell.startsWith('"') && cell.endsWith('"') ? cell.slice(1, -1).replace(/""/g, '"') : cell;
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

// ---- 셀 읽기 도우미 (키는 소문자로 넘긴다) ----

export function str(row: TsvRow, key: string): string {
  return row[key] ?? '';
}

/** 빈 칸이면 undefined */
export function optStr(row: TsvRow, key: string): string | undefined {
  const v = row[key];
  return v ? v : undefined;
}

/** 빈 칸/숫자 아님이면 undefined */
export function optInt(row: TsvRow, key: string): number | undefined {
  const v = row[key];
  if (!v) return undefined;
  const n = Number.parseInt(v, 10);
  return Number.isNaN(n) ? undefined : n;
}

export function int(row: TsvRow, key: string, fallback = 0): number {
  return optInt(row, key) ?? fallback;
}

export function bool(row: TsvRow, key: string): boolean {
  return int(row, key) !== 0;
}

/** `prefix1`, `prefix2` … 처럼 번호가 붙은 열들의 값 (빈 칸 제외, 번호 순) */
export function numbered(table: TsvTable, row: TsvRow, pattern: RegExp): string[] {
  return table.keys
    .map((k) => ({ k, m: pattern.exec(k) }))
    .filter((x): x is { k: string; m: RegExpExecArray } => x.m !== null)
    .sort((a, b) => Number(a.m[1]) - Number(b.m[1]))
    .map((x) => str(row, x.k))
    .filter((v) => v !== '');
}

/** "Expansion" 구분 행, 빈 행 등 데이터가 아닌 행인지 */
export function isSeparatorRow(row: TsvRow, keyColumn: string): boolean {
  const v = str(row, keyColumn);
  return v === '' || v.toLowerCase() === 'expansion';
}
