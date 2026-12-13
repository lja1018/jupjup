import type { LocalizedString } from '../schema.ts';
import { cleanName, type StringTable } from '../strings.ts';

export interface TransformContext {
  strings: StringTable;
  warnings: string[];
  warn(message: string): void;
  /** 이름용: 색상 코드 제거. 키가 없으면 경고 후 en=fallback */
  name(key: string, fallback: string, where: string): LocalizedString;
  /** 템플릿용: 원문 유지. 키가 없으면 경고 후 undefined */
  text(key: string, where: string): LocalizedString | undefined;
}

export function createContext(strings: StringTable): TransformContext {
  const warnings: string[] = [];
  const warn = (m: string) => {
    warnings.push(m);
  };
  return {
    strings,
    warnings,
    warn,
    name(key, fallback, where) {
      const s = key ? strings.get(key) : undefined;
      if (!s) {
        warn(`${where}: 문자열 키 없음 "${key}" → 영문 "${fallback}" 사용`);
        return { ko: '', en: fallback };
      }
      return { ko: cleanName(s.ko), en: cleanName(s.en) || fallback };
    },
    text(key, where) {
      const s = strings.get(key);
      if (!s) warn(`${where}: 문자열 키 없음 "${key}"`);
      return s;
    },
  };
}
