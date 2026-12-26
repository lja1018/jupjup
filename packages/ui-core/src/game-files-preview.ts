/** 게임 파일 미리보기: `.txt` = 표, `.json` = 글자, `.sprite` = 그림. 나머지는 이름·크기만 */
export type PreviewKind = 'table' | 'text' | 'sprite';

/** 표·그림은 통째로 받아야 해서 큰 것은 보여 주지 않는다 */
const WHOLE_LIMIT = 16 * 1024 * 1024;
/** 글자는 앞부분만 (json 하나가 19MB 인 것도 있다) */
export const TEXT_PREVIEW_BYTES = 64 * 1024;
const TABLE_ROW_LIMIT = 200;

export const PREVIEW_TEXT = {
  loading: '받는 중',
  failed: '미리 볼 수 없습니다',
  unsupported: '이 종류는 미리보기가 없습니다. 꺼내서 다른 프로그램으로 열어 주세요',
  tooLarge: '너무 커서 미리 볼 수 없습니다. 꺼내서 열어 주세요',
  cut: '앞부분만 보입니다. 전체는 꺼내서 열어 주세요',
  searchRows: '행 찾기',
  noRows: '맞는 행이 없습니다',
} as const;

export function previewKind(path: string, size: number): PreviewKind | { reason: string } {
  const ext = path.slice(path.lastIndexOf('.') + 1);
  if (ext === 'json') return 'text';
  if (ext !== 'txt' && ext !== 'sprite') return { reason: PREVIEW_TEXT.unsupported };
  if (size > WHOLE_LIMIT) return { reason: PREVIEW_TEXT.tooLarge };
  return ext === 'txt' ? 'table' : 'sprite';
}

/** 행은 볼 때 나눈다 — 칸마다 글자를 만들어 두면 큰 표에서 Raycast 메모리를 많이 쓴다 */
export interface PreviewTable {
  columns: string[];
  lines: string[];
}

/** 탭으로 나눈 표. 탭이 없는 `.txt` 는 표가 아니다 (undefined → 글자로 보여 준다) */
export function parsePreviewTable(text: string): PreviewTable | undefined {
  const [head = '', ...lines] = text.replace(/^\ufeff/, '').split(/\r?\n/);
  if (!head.includes('\t')) return undefined;
  return { columns: head.split('\t'), lines: lines.filter((l) => l.trim()) };
}

export interface PreviewRows {
  rows: { key: number; cells: string[] }[];
  title: string;
}

/** 띄어 쓴 낱말이 모두 들어간 행 */
export function previewRows({ lines }: PreviewTable, query: string): PreviewRows {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const rows: PreviewRows['rows'] = [];
  let found = 0;
  lines.forEach((line, key) => {
    if (words.length) {
      const lower = line.toLowerCase();
      if (!words.every((w) => lower.includes(w))) return;
    }
    if (found++ < TABLE_ROW_LIMIT) rows.push({ key, cells: line.split('\t') });
  });
  const n = found.toLocaleString('en-US');
  return { rows, title: found > rows.length ? `${n}행 중 ${rows.length}행` : `${n}행` };
}

export const spriteInfo = (s: { width: number; height: number; frames: number }) => `${s.width}×${s.height}${s.frames > 1 ? ` · 그림 ${s.frames}장` : ''}`;
