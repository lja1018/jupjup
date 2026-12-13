import {
  displayText,
  gambleItemLevels,
  gambleQualityChances,
  gambleResults,
  gambleTierRange,
  gambleTypeCode,
  MAX_LEVEL,
  searchGamble,
  typeLabel,
  type Catalog,
  type DisplayMode,
} from '@jupjup/core';
import { BASE_TIER_LABEL, QUALITY_LABEL, range } from './format';
import type { EmptyState, Row } from './layout';

/**
 * 도박 정보 화면: 등급 확률·결과 ilvl(공통) + 살 수 있는 베이스마다 승급 확률.
 * 감정과 별개인 정보 전용 화면 — 규칙(packages/rules)을 쓰지 않는다 (사용자 결정 2026-12-12).
 */
export interface GambleInfo {
  key: 'level' | 'quality';
  title: string;
  /** text = 항목, value = 값, aside = 보조 */
  rows: Row[];
}

/** 나올 수 있는 단계 하나 */
export interface GambleResult {
  tier: 'normal' | 'exceptional' | 'elite';
  tierLabel: string;
  name: string;
  /** 이 단계가 나올 확률 ("56.8~64.9%"). 레벨이 모자라면 "ilvl 85부터" */
  chance: string;
  /** 지금 레벨에서 나올 수 있는지 */
  possible: boolean;
  /** 베이스 qlvl */
  baseLevel: number;
}

export interface GambleItem {
  key: string;
  title: string;
  /** 일반 → 익셉셔널 → 엘리트. 반지·목걸이처럼 단계가 없으면 빔 */
  results: GambleResult[];
}

export interface GambleScreen {
  characterLevel: number;
  info: GambleInfo[];
  /** 아이템 종류별 */
  groups: { key: string; title: string; items: GambleItem[] }[];
  /** 살 수 있는 베이스 "121종" 또는 검색 결과 "3/121종" */
  count: string;
  /** 미확인 근거 안내 */
  caution: string;
  /** groups 가 비었을 때 */
  empty?: EmptyState;
}

/** 플러그인이 직접 쓰는 공통 문구 */
export const GAMBLE_TEXT = {
  title: '도박',
  placeholder: '90 써클릿, 장갑, 모너크 … (숫자 = 캐릭터 레벨)',
  base: '살 베이스',
  noTier: '단계 없음',
} as const;

const CAUTION = '⚠️ 미확인: 결과 ilvl 범위, 승급 확률 공식, 매직 확률(나머지로 계산)은 게임 데이터가 아닌 커뮤니티 자료 기준입니다';

/** 0.6493 → "64.93" (소수 둘째 자리까지, 0 이 아닌데 0 으로 보이지 않게) */
function percent(p: number): string {
  const v = p * 100;
  return v > 0 && v < 0.01 ? '0.01 미만' : `${Number(v.toFixed(2))}`;
}

function percentRange({ min, max }: { min: number; max: number }): string {
  const [a, b] = [percent(min), percent(max)];
  return a === b ? `${a}%` : `${a}~${b}%`;
}

export function gambleScreen(catalog: Catalog, input: { query: string; mode: DisplayMode }): GambleScreen {
  const { query, mode } = input;
  const found = searchGamble(catalog, query);
  const characterLevel = found.characterLevel ?? MAX_LEVEL;
  const total = searchGamble(catalog, '').bases.length;
  const count = found.bases.length === total ? `${total}종` : `${found.bases.length}/${total}종`;
  // 난이도 셋의 값이 같아서 나누지 않는다 (같은지는 gamble-screen.real.test.ts 가 확인)
  const odds = catalog.data.gamble?.odds[0];
  if (!odds) {
    return { characterLevel, info: [], groups: [], count, caution: CAUTION, empty: { title: '도박 데이터가 없습니다' } };
  }

  const levels = gambleItemLevels(characterLevel);
  const quality = gambleQualityChances(odds);
  const info: GambleInfo[] = [
    {
      key: 'level',
      title: '결과 아이템 레벨',
      rows: [{
        text: `캐릭터 레벨 ${characterLevel}`,
        value: `ilvl ${range(levels.min, levels.max)}`,
        ...(found.characterLevel === undefined ? { aside: '검색창에 숫자를 적으면 바뀜' } : {}),
      }],
    },
    {
      key: 'quality',
      title: '등급 확률 (모든 난이도 같음)',
      rows: (['unique', 'set', 'rare', 'magic'] as const).map((q) => ({
        text: displayText(QUALITY_LABEL[q]!, mode === 'en' ? 'en' : 'ko'),
        value: `${percent(quality[q])}%`,
        ...(q === 'magic' ? {} : { aside: `${Math.round(1 / quality[q]).toLocaleString('en-US')}번에 1번` }),
        tone: `quality.${q}` as const,
      })),
    },
  ];

  const groups = new Map<string, GambleScreen['groups'][number]>();
  for (const base of found.bases) {
    const type = gambleTypeCode(catalog, base);
    const group = groups.get(type) ?? { key: type, title: displayText(typeLabel(catalog, type), mode), items: [] };
    groups.set(type, group);
    const results = gambleResults(catalog, base);
    const chances = gambleTierRange(catalog, odds, base, characterLevel);
    group.items.push({
      key: base.code,
      title: displayText(base.name, mode),
      results: results.length === 1 ? [] : results.map(({ tier, base: b }) => {
        const possible = chances[tier].max > 0;
        return {
          tier,
          tierLabel: BASE_TIER_LABEL[tier],
          name: displayText(b.name, mode),
          chance: possible ? percentRange(chances[tier]) : `ilvl ${b.level}부터`,
          possible,
          baseLevel: b.level,
        };
      }),
    });
  }

  return {
    characterLevel,
    info,
    groups: [...groups.values()],
    count,
    caution: CAUTION,
    ...(groups.size ? {} : { empty: { title: '도박 목록에 없습니다', description: '베이스·종류 이름이나 승급 결과 이름(모너크 등)으로 찾습니다' } }),
  };
}
