/**
 * 광패 = 직업별 필요 패캐. 아이템 감정과 별개인 정보 (사용자 2026-12-12, 워록은 2026-12-13).
 * 데이터는 fcr.json 한 곳 — note 는 사용자 글 그대로라 고치거나 줄이지 않는다. 설명이 없는 직업(워록)은 note 없음.
 */
import data from './fcr.json';

export interface FcrClass {
  /** 클래스 순번 (item_addclassskills 의 param, CLASS_NAMES 의 키) */
  class: number;
  /** 사용자가 부르는 이름 (바바·아마 …) */
  short: string;
  /** 광패로 치는 최소 패캐 */
  fcr: number;
  note?: string;
}

export interface FcrData {
  term: string;
  meaning: string;
  classes: FcrClass[];
}

export const FCR: FcrData = data;
