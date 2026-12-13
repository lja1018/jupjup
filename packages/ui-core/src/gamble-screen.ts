import { baseAliases, displayText, gambleBases, gambleQualityChances, type Catalog, type DisplayMode } from '@jupjup/core';
import { QUALITY_LABEL } from './format';
import type { Row } from './layout';

/**
 * 도박 정보 화면: 등급 확률 + 도박할 만한 베이스 (둘 다 사용자 결정 2026-12-13 — 다른 확률·나머지 베이스는 넣지 않는다).
 * 감정과 별개인 정보 전용 화면 — 규칙(packages/rules)을 쓰지 않는다 (사용자 결정 2026-12-12).
 */
export interface GambleItem {
  key: string;
  title: string;
  /** 무엇을 노리고 사는지 ("넉백장") 또는 다른 이름 */
  note?: string;
  /** 설명: text = 항목, value = 값, children = 하위 항목 */
  info: Row[];
  /** 검색어 (한글·영문·은어) */
  keywords: string[];
}

export interface GambleScreen {
  /** 등급 확률: text = 등급, value = 확률, aside = "2,000번에 1번" */
  quality: Row[];
  /** 등급 확률 한 줄 — 모든 아이템이 같아서 화면 맨 아래에 고정해 보인다 (글자만 되는 곳용) */
  qualityLine: string;
  items: GambleItem[];
}

/** 플러그인이 직접 쓰는 공통 문구 */
export const GAMBLE_TEXT = {
  title: '도박',
  placeholder: '도박할 아이템 검색',
  quality: '등급 확률',
  items: '도박할 아이템',
} as const;

/**
 * 보여 줄 베이스와 순서·설명 (사용자가 정한 목록과 문구 그대로). name = 공식 이름 대신 쓸 이름.
 * 최고 숨렙 = 그 아이템에 붙는 접사 중 가장 높은 접사 레벨 (장갑·부츠는 노리는 옵션 중 최고).
 * 설명의 레벨 = 그 접사가 붙을 수 없는 결과가 절대 안 나오는 최소 캐릭터 레벨. 계산 확인은 gamble-screen.real.test.ts
 */
const PICKS: { code: string; name?: string; note?: string; info?: Row[] }[] = [
  {
    code: 'amu', name: '아뮬', note: '목걸이',
    info: [{
      text: '최고 숨렙',
      value: '2스킬 (90)',
      children: [{ text: '레어 아뮬', value: '95레벨 이상' }, { text: '크래프트 재료용', value: '93레벨 이상' }],
    }],
  },
  {
    code: 'rin',
    info: [{
      text: '최고 숨렙',
      value: '듀얼링 마흡 (86)',
      children: [
        { text: '레어 반지', value: '91레벨 이상' },
        { text: '크래프트 재료용', value: '89레벨 이상' },
        // 크래프트 착용 레벨 = 가장 높은 접사의 착용 레벨 + 10 + 3 × 접사 수 → 마흡 6(착용 74) + 4개 = 96.
        // 80~83 = 피흡 7~8(숨렙 77)은 항상 되고 마흡 6(86)은 절대 안 붙는 레벨
        { text: '크래프트 착용 96 방지', value: '80~83레벨에 도박 후 제작 (마흡 6 제외)' },
      ],
    }],
  },
  {
    code: 'ci0',
    info: [{
      text: '최고 숨렙',
      value: '2스킬 (90)',
      children: [{ text: '써클릿', value: '92레벨 이상 (숨렙 가중치 3)' }, { text: '코로니트', value: '87레벨 이상 (숨렙 가중치 8)' }],
    }],
  },
  {
    code: 'mgl', name: '체인 글러브 계열', note: '넉백장',
    // 크래프트 재료용 (넉백 = 히트파워 고정 옵션). 힘 15 가능 + 랜덤 접사 4개 확정(결과 ilvl 71+) 이 항상 되는 레벨
    info: [{
      text: '최고 숨렙',
      value: '힘 15 (59)',
      children: [{ text: '체인 글러브', value: '74레벨 이상' }, { text: '헤비 브레이서', value: '82레벨 이상' }, { text: '뱀브레이스', value: '82레벨 이상' }],
    }],
  },
  {
    code: 'vgl', name: '헤비 글러브 계열', note: '강타장',
    // 크래프트 재료용 (강타 = 블러드 고정 옵션). 기준은 넉백장과 같음
    info: [{
      text: '최고 숨렙',
      value: '힘 15 (59)',
      children: [{ text: '헤비 글러브', value: '74레벨 이상' }, { text: '샤크스킨 글러브', value: '81레벨 이상' }, { text: '뱀파이어본 글러브', value: '82레벨 이상' }],
    }],
  },
  {
    code: 'lgl', name: '레더 글러브 계열', note: '원소마·자벨마 장갑(캐스터 장갑)',
    // 크래프트 재료용 (마상 = 캐스터 고정 옵션). 기준은 넉백장과 같음
    info: [{
      text: '최고 숨렙',
      value: '힘 15 (59)',
      children: [{ text: '레더 글러브', value: '74레벨 이상' }, { text: '데몬하이드 글러브', value: '78레벨 이상' }, { text: '브램블 미트', value: '82레벨 이상' }],
    }],
  },
  {
    code: 'vbl', name: '라이트 벨트 계열', note: '패캐 벨트(캐스터 벨트)',
    // 크래프트 재료용 (패캐 = 캐스터 고정 옵션). 힘 30 가능 + 랜덤 접사 4개 확정.
    // 칸 수 = 게임 툴팁 표기 (기본 4칸에 더하는 칸, Armor.txt·Belts.txt — 게임 데이터 JSON 에는 없음). 크래프트는 재료 베이스를 유지한다
    info: [{
      text: '최고 숨렙',
      value: '힘 30 (71)',
      children: [
        { text: '라이트 벨트', value: '+4칸이라 사용 X', tone: 'muted' },
        { text: '샤크스킨 벨트', value: '88레벨 이상 (+12칸)' },
        { text: '뱀파이어팽 벨트', value: '88레벨 이상 (+12칸)' },
      ],
    }],
  },
  {
    code: 'mbl', name: '벨트 계열', note: '상악 벨트(블러드 벨트)',
    // 크래프트 재료용 (상악 = 블러드 고정 옵션). 기준·칸 수는 패캐 벨트와 같음
    info: [{
      text: '최고 숨렙',
      value: '힘 30 (71)',
      children: [
        { text: '벨트', value: '+8칸이라 사용 X', tone: 'muted' },
        { text: '메쉬 벨트', value: '88레벨 이상 (+12칸)' },
        { text: '미스릴 코일', value: '88레벨 이상 (+12칸)' },
      ],
    }],
  },
  {
    code: 'lbt', name: '부츠 계열', note: '마쟁 신발(캐스터 신발)',
    // 크래프트 재료용 (마쟁 = 캐스터 고정 옵션). 마나 40 가능 + 랜덤 접사 4개 확정.
    // 라회 3~5(숨렙 70)가 더 높지만 라회는 블러드 부츠에서 노리는 옵션이라 기준에서 뺐다 (사용자 2026-12-13)
    info: [{
      text: '최고 숨렙',
      value: '마나 40 (52)',
      children: [{ text: '부츠', value: '74레벨 이상' }, { text: '데몬하이드 부츠', value: '74레벨 이상' }, { text: '웜하이드 부츠', value: '79레벨 이상' }],
    }],
  },
  {
    code: 'tbt', name: '라이트 플레이트 부츠 계열', note: '라회 부츠(블러드 부츠)',
    // 크래프트 재료용 (라회 = 블러드 고정 옵션 5~10 + 접사 3~5). 라회 5 가능 + 랜덤 접사 4개 확정
    info: [{
      text: '최고 숨렙',
      value: '라회 5 (70)',
      children: [
        { text: '라이트 플레이트 부츠', value: '83레벨 이상' },
        { text: '배틀 부츠', value: '88레벨 이상' },
        { text: '미러드 부츠', value: '88레벨 이상 (힘제가 높아 잘 사용 X)' },
      ],
    }],
  },
];

export function gambleScreen(catalog: Catalog, mode: DisplayMode): GambleScreen {
  // 난이도 셋의 값이 같아서 나누지 않는다 (같은지는 gamble-screen.real.test.ts 가 확인)
  const odds = catalog.data.gamble?.odds[0];
  const chances = odds && gambleQualityChances(odds);
  const bases = new Map(gambleBases(catalog).map((b) => [b.code, b]));
  const quality: Row[] = chances
    ? (['unique', 'set', 'rare', 'magic'] as const).map((q) => ({
        text: displayText(QUALITY_LABEL[q]!, mode === 'en' ? 'en' : 'ko'),
        value: `${Number((chances[q] * 100).toFixed(2))}%`,
        ...(q === 'magic' ? {} : { aside: `${Math.round(1 / chances[q]).toLocaleString('en-US')}번에 1번` }),
        tone: `quality.${q}` as const,
      }))
    : [];
  return {
    quality,
    qualityLine: quality.map((r) => `${r.text} ${r.value}`).join(' · '),
    items: PICKS.flatMap(({ code, name, note, info }) => {
      const base = bases.get(code);
      if (!base) return [];
      return [{
        key: code,
        title: displayText({ ko: name ?? base.name.ko, en: base.name.en }, mode),
        ...(note ? { note } : {}),
        info: info ?? [],
        keywords: [base.name.ko, base.name.en, ...baseAliases(code, base.name), ...(note ? note.split(/[\s()]+/).filter(Boolean) : [])],
      }];
    }),
  };
}
