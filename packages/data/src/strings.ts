import type { LocalizedString } from './schema.ts';
import { stripBom } from './tsv.ts';

/** D2R data/local/lng/strings/*.json 의 한 항목 */
export interface RawStringEntry {
  id: number;
  Key: string;
  enUS?: string;
  koKR?: string;
  [locale: string]: unknown;
}

/**
 * 빌드에 포함할 문자열 파일 (로드 순서 = 우선순위 낮은 → 높은).
 * 같은 키가 여러 파일에 있으면 뒤 파일이 이긴다 (게임의 테이블 덮어쓰기와 동일한 방향).
 */
export const STRING_FILES = [
  'item-gems',
  'item-names',
  'item-nameaffixes',
  'item-runes',
  'item-modifiers',
  'skills',
] as const;

/** 보스·슈퍼유니크와 지역 이름 (drops.json 에만 쓰고 strings.json 에는 넣지 않는다) */
export const DROP_STRING_FILES = ['levels', 'npcs', 'monsters'] as const;

export type StringFileName = (typeof STRING_FILES)[number];

export interface StringTable {
  get(key: string): LocalizedString | undefined;
  entries(): [string, LocalizedString][];
  /** 덮어쓰기 된 키 (경고용) */
  overridden: { key: string; from: string; to: string }[];
}

export function parseStringFile(text: string): RawStringEntry[] {
  const data: unknown = JSON.parse(stripBom(text));
  if (!Array.isArray(data)) throw new Error('strings file is not a JSON array');
  return data.filter(
    (e): e is RawStringEntry =>
      typeof e === 'object' && e !== null && typeof (e as { Key?: unknown }).Key === 'string',
  );
}

export function buildStringTable(files: { name: string; entries: RawStringEntry[] }[]): StringTable {
  const map = new Map<string, { value: LocalizedString; source: string }>();
  const overridden: StringTable['overridden'] = [];
  for (const file of files) {
    for (const e of file.entries) {
      const value: LocalizedString = {
        ko: typeof e.koKR === 'string' ? e.koKR : '',
        en: typeof e.enUS === 'string' ? e.enUS : '',
      };
      const prev = map.get(e.Key);
      if (prev && prev.source !== file.name) {
        overridden.push({ key: e.Key, from: prev.source, to: file.name });
      }
      map.set(e.Key, { value, source: file.name });
    }
  }
  return {
    get: (key) => map.get(key)?.value,
    entries: () =>
      [...map.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, v.value]),
    overridden,
  };
}

/** 색상 코드(ÿcX / ÿcX)와 성별 태그([ms] 등) 제거 — 이름 표시용 */
export function cleanName(text: string): string {
  return text
    .replace(/ÿc./g, '')
    .replace(/^\[[a-z]{2}\]/, '')
    .trim();
}
