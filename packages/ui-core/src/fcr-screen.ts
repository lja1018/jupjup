import { CLASS_NAMES, displayText, FCR, type DisplayMode } from '@jupjup/core';

/** 광패(직업별 필요 패캐) 정보 화면. 정보만 보여 주고 감정 결과와는 섞지 않는다 */
export interface FcrScreen {
  title: string;
  /** 광패가 무엇인지 */
  description: string;
  rows: FcrRow[];
}

export interface FcrRow {
  key: string;
  /** 부르는 이름 "바바" (영어 표시면 "Barbarian") */
  title: string;
  /** 정식 직업 이름 "바바리안 (Barbarian)". 제목과 같으면 없음 */
  fullName?: string;
  /** "패캐 15" */
  value: string;
  /** 사용자 설명 원문 (없는 직업도 있음) — 잘리지 않게 그린다 */
  note?: string;
  /** 검색어 (한글·영문 이름) */
  keywords: string[];
}

/** 플러그인이 직접 쓰는 공통 문구 */
export const FCR_TEXT = { title: FCR.term, classHeader: '직업', valueHeader: '필요 패캐', noteHeader: '설명' } as const;

export function fcrScreen(mode: DisplayMode): FcrScreen {
  return {
    title: FCR_TEXT.title,
    description: FCR.meaning,
    rows: FCR.classes.map((c) => {
      const name = CLASS_NAMES[c.class]!;
      const title = mode === 'en' ? name.en : c.short;
      const fullName = displayText(name, mode);
      return {
        key: String(c.class),
        title,
        ...(fullName !== title ? { fullName } : {}),
        value: `패캐 ${c.fcr}`,
        ...(c.note ? { note: c.note } : {}),
        keywords: [c.short, name.ko, name.en, String(c.fcr)],
      };
    }),
  };
}
