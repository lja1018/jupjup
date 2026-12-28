import type { Element, ItemImage, ItemQuality } from '@jupjup/core';
import type { ConditionSlot } from './format';

/**
 * 화면 구성(정보 구조) 타입 — 무엇이 어떤 순서·역할로 나오는지만.
 * 픽셀·칸 배치는 없다. 색은 의미(Tone)로만, 동작은 의도(Action)로만 적고
 * 각 플러그인이 지원하는 만큼 그린다 (예: Tag.full → 데스크톱 툴팁 / Raycast 태그 클릭 알림).
 */

/** 색의 의미. 실제 색은 플러그인이 정한다 */
export type Tone =
  /** 아이템 등급 (게임 아이템 이름 색) */
  | `quality.${ItemQuality}`
  /** 옵션 출처 종류 (접두·접미·오토 …, 여러 종류 조합 'combo', 출처 없음 'other', 레어처럼 구분 없음 'all') */
  | `slot.${ConditionSlot | 'combo' | 'other' | 'all'}`
  /** 속성 옵션 (파레·콜레·올레·피·마나 …) — 출처 색보다 우선 */
  | `element.${Element}`
  /** 색이 바뀌는 옵션의 아이템 색 (transformcolor 코드, 예: itemColor.dred) — 속성 색보다 우선 */
  | `itemColor.${string}`
  /** 아이템 이름 (강조) */
  | 'name'
  | 'rune'
  | 'socket'
  /** 들어갈 수 있는 아이템 종류 */
  | 'itemType'
  /** 아이템 종류 공통 설명 (📌) */
  | 'pinned'
  | 'muted'
  | 'plain'
  /** 굴림으로 바뀌는 수치 (고정 옵션 아이템의 변동 옵션 값 "150~190%") — 진하게 + 색. 색을 못 쓰는 곳은 진하게만 */
  | 'variable';

/** 문구 조각 — 한 줄 안에서 일부만 다른 의미일 때 (tone 없으면 보통 글자) */
export interface Span {
  text: string;
  tone?: Tone;
}

/** 짧은 표시 + 정확한 명칭 */
export interface Tag {
  text: string;
  /** 정확한 명칭·설명 (툴팁 등) */
  full?: string;
  tone: Tone;
  /** 접두·접미 — 글자로 쓰면 길어져서 표시 방식으로 구분 (데스크톱: 밑줄 색, Raycast: 태그 색·클릭 알림) */
  affix?: 'prefix' | 'suffix';
  /** 누르면 복사할 정식 이름 (아이템·옵션, 값 없이). 없으면 복사 대상이 아님 */
  copy?: string;
}

/** 섹션 안의 한 줄 */
export interface Row {
  /** 줄 제목 또는 본문 */
  text: string;
  /** 제목 옆 값 ("추가 패치: 2.6", 뼈대 "콜로서스 블레이드 — 에테 + 6소켓") */
  value?: string;
  /** 정확한 명칭 (툴팁) */
  full?: string;
  /** 누르면 복사할 정식 이름 (룬워드·조합법 이름, 고정 옵션 줄의 옵션명) */
  copy?: string;
  /** 덧붙임 (괄호 안 보조 정보) */
  aside?: string;
  tone?: Tone;
  /** 태그 줄 ("필수 접미: [쌍패] [파레 30]") */
  tags?: Tag[];
  /** 하위 항목 (조합 이름 아래 메모, "다음 중 하나" 아래 무작위 옵션 후보 등) */
  children?: Row[];
  /** text 를 조각으로 나눈 것 (이으면 text). 지원하는 플러그인은 text 대신 이걸 그린다 */
  spans?: Span[];
  /** 은어로 짧게 쓴 조각 ("달려 5~10") — "다음 중 하나" 후보를 이어 쓸 때 */
  brief?: Span[];
  /** 내 기준 (규칙의 조건): 줄 끝에 다른 색으로 ("(50↑)", 선호면 "(선호 70↑)") */
  marks?: { text: string; preferred?: true }[];
}

export type SectionRole =
  // 아이템 묶음 상세
  | 'use' // 용도
  | 'core' // 필수(핵심) 옵션 — 출처 종류별 태그 줄
  | 'extras' // 추가 옵션 — 출처 종류별 태그 줄
  | 'notes' // 참고 메모 (규칙 메모 + 종류 공통 설명)
  | 'defense' // 최종 방어표 (방어 조건 규칙: 베이스별 조건을 모두 갖췄을 때의 최대 방어, look: 'table')
  // 아이템 그룹 (세트·유니크로 찾은 경우). 종류로 찾았으면("유니크 장갑") fixed 는 항목 상세에
  | 'set' // 세트 이름
  | 'fixed' // 고정 옵션 (게임 툴팁 문구, look: 'tooltip')
  | 'setBonus' // 세트 보너스 (text = "3개", children = 옵션. look: 'inline' = 개수마다 줄을 나누지 않고 한 줄로)
  // 룬워드 상세
  | 'name'
  | 'runes'
  | 'sockets'
  | 'options' // 룬워드 옵션, 룬을 무기·방어구에 박았을 때의 옵션 (게임 툴팁 문구, look: 'tooltip')
  | 'bases' // 뼈대 (규칙 use 에 이 룬워드가 적힌 베이스). 한 줄 = 조건이 같은 베이스들(tags) + 필수(children)
  // 크래프트·파괴참 조합법 상세 (name → materials → fixed → notes)
  | 'materials'; // 재료 + 첫 재료로 쓸 수 있는 베이스·종류 (태그 줄)

export interface Section {
  role: SectionRole;
  title?: string;
  /** 제목 옆 보조 ("Lv60") */
  note?: string;
  rows: Row[];
  /** rows 가 비었을 때 보여 줄 문구 */
  empty?: string;
  /** 표시 모양 힌트. 'tooltip' = 게임 아이템 툴팁처럼 한 줄에 옵션 하나 (불릿 없이), 'table' = 2열 표 (text | value), 'inline' = 줄을 이어서 */
  look?: 'tooltip' | 'table' | 'inline';
}

/** 동작 의도. 플러그인이 지원하는 것만 연결한다 */
export type Action =
  | { id: 'copy'; label: string; payload: string }
  /** 브라우저로 주소 열기 (트레더리 판매 목록). 앱 안에서 요청하지 않는다 */
  | { id: 'open'; label: string; payload: string }
  /** 검색어를 이것으로 바꾸기 ("혹시: 모너크"). payload = 새 검색어 */
  | { id: 'search'; label: string; payload: string };

export type SearchAction = Extract<Action, { id: 'search' }>;

/** 카드 글자의 의미: 이름 (아이템은 게임처럼 등급 색 — name 은 레어와 등급이 없는 룬) / 필수 옵션 / 선호 옵션 / 소제목·표의 용도 이름 / 안내 */
export type CardTone = 'name' | 'magic' | 'crafted' | 'unique' | 'set' | 'required' | 'preferred' | 'text' | 'hint';

/** 카드의 한 줄 또는 표의 한 칸 */
export interface CardLine {
  text: string;
  tone: CardTone;
  /** 누르면 복사할 정식 이름 */
  copy?: string;
  /** 정확한 명칭 (데스크톱 툴팁 — "화염 저항 30 (으뜸)", 병기 모드의 영문 문구) */
  full?: string;
  /** 일부만 다른 색일 때의 조각 (이으면 text) — 고정 옵션의 굴림 수치 "+150~190%" */
  spans?: { text: string; tone: CardTone }[];
}

/** 앞에 이름을 붙여 한 줄로 이어 쓰는 묶음 ("Crystal Red: 라흡, 마흡") */
export interface CardGroup {
  label: string;
  items: CardLine[];
}

/** 필수·선호 표의 옵션 하나 */
export interface SlotCell extends CardLine {
  /** 옆에 흰 글자로 쓰는 접사 이름 ("보석공의") — 매직의 접두·접미만. 숨기려면 slot-table 의 withoutAffixNames() */
  affix?: string;
}
/**
 * 칸 안의 한 줄: 옵션 사이는 기호 없이 간격으로만 (사용자 2026-12-28).
 * 색 이름이 있으면 색 이름은 왼쪽 열에, 옵션은 오른쪽 열에 — 접사 이름이 있는 옵션은 하나에 한 줄
 */
export interface SlotLine {
  /** 앞에 붙이는 아이템 색 이름 ("Crystal Red") */
  color?: string;
  /** 색 이름 앞의 작은 색 견본 (card-style 의 ITEM_COLOR) */
  swatch?: string;
  /** 윗줄과 선호 순위가 달라 그 사이를 띄운다 */
  apart?: true;
  cells: SlotCell[];
}
/** 옵션이 붙는 자리 하나 (접두·접미·스태프·소켓 …) */
export interface CardSlot {
  label: string;
  /** label 대신 쓰는 옵션들, 위아래로 한 줄씩 (부적: 오른쪽 옵션이 같은 접미끼리) */
  heads?: CardLine[];
  /** 몇 개까지 붙는지. "1개" = 적힌 것 중 하나 */
  count?: string;
  required: SlotLine[];
  preferred: SlotLine[];
}
/** 카드 하나에 함께 쓰는 다른 용도: 이름 → 필요한 옵션 전부 → 선호 */
export interface CardUse {
  name: string;
  required?: CardLine;
  preferred?: { label: string; cells: CardLine[] };
}

/** 카드를 위에서 아래로 쌓는 조각 */
export type CardBlock =
  /** 아이템 그림. 모습이 여러 가지면 나란히 (가운데, 크기는 card-style 의 imageSize()). 파일이 없으면 플러그인은 자리도 두지 않고 건너뛴다 */
  | { kind: 'image'; images: ItemImage[]; /** 에테리얼: 게임처럼 비쳐 보이게 (card-style 의 ETHEREAL_OPACITY) */ ethereal?: true; /** 그림 오른쪽에 왼쪽 맞춤으로 쓰는 이름·정보 줄 (사용자 2026-12-24: 위아래로 쌓으면 옵션이 화면 아래로 밀린다). 그림을 못 그리면 보통 줄로 */ beside?: CardLine[] }
  | { kind: 'line'; line: CardLine }
  /** 필수·선호 표 (slot-table.ts). 선호가 하나도 없으면 선호 칸을 두지 않는다 */
  | { kind: 'slots'; rows: CardSlot[]; /** 칸 제목(필수·선호)을 쓰지 않는다 — 부적은 오른쪽이 '이 중 하나' 라 필수가 아니다 (pair-card.ts) */ untitled?: true }
  /** 위 표에 더해 조건이 더 필요한 용도들 */
  | { kind: 'uses'; title: string; items: CardUse[] }
  /** 비교표 (첫 칸 = 용도). head = 칸 제목 */
  | { kind: 'table'; head?: string[]; rows: CardLine[][] }
  /** 이어 쓰고 폭에 맞춰 줄을 나누는 목록 (sep 이 없으면 쉼표). 항목 중간에서는 나누지 않는다 */
  | { kind: 'flow'; items: CardLine[]; sep?: string }
  /** 이 중 하나만 고르는 묶음: 제목을 단 테두리 상자 안에 쉼표로 이어 쓴다. 줄이 바뀌어도 한 묶음으로 보이게 (사용자 2026-12-20) */
  | { kind: 'choice'; title: string; items: CardLine[]; /** 이어 쓰지 않고 하나에 한 줄씩 (같은 용도의 조합: "바바 2 + 패캐 15~20") */ lines?: CardLine[]; /** items 다음에 줄을 바꿔 하나씩: "Crystal Red: 라흡, 마흡" (같은 아이템 색끼리, 사용자 2026-12-24) */ groups?: CardGroup[] }
  /** 조각 사이를 조금 띄움 (제목 줄 대신 — 룬워드 옵션 앞) */
  | { kind: 'gap' }
  /** 덜 중요한 정보 (세트 보너스): 선으로 나누고 작은 글자로. 줄마다 이어 쓰는 목록 */
  | { kind: 'small'; rows: { items: CardLine[]; sep?: string }[] }
  /** 참고 메모. 옵션이 먼저 보이게 맨 아래에 선으로 나누고 작은 글자로. "- " 로 시작하면 앞 줄에 딸린 설명이라 한 단 들여 쓴다 (note-lines 의 subNote()) */
  | { kind: 'notes'; items: string[] };

/** 검은 상자 하나 — 비교표, 아이템·룬워드·룬·조합법 카드 (item-card.ts) */
export interface Card {
  blocks: CardBlock[];
}

export interface EmptyState {
  title: string;
  description?: string;
  sections?: Section[];
  /** 아직 기준(규칙)을 넣지 않은 아이템이라는 작은 표시 ("기준 없음"). 이때 title 은 아이템 이름이고 안내 문장은 없다 */
  mark?: string;
  /** 결과 묶음 안의 빈 상태면 같은 내용의 카드 (이유 + 세트·고정 옵션) */
  card?: Card;
  /** 찾는 것이 없을 때 비슷한 이름 제안 (가까운 것 먼저). 고르면 검색어를 바꾼다 */
  suggestions?: SearchAction[];
}

/** 결과 한 줄 (규칙 묶음 하나, 룬워드 하나) */
export interface ResultItem {
  key: string;
  title: string;
  subtitle?: string;
  /** 제목·부제의 정확한 명칭 */
  tooltip?: string;
  /** 줄 끝 보조 표시 ("+3", "6솟") */
  accessories: Tag[];
  /** 상세: 묶음 = 용도 → 필수 → 추가 옵션 → 참고, 룬워드 = 이름 → 룬 → 소켓·종류 → 패치 → 옵션 → 뼈대 */
  detail: Section[];
  /** 같은 내용을 카드로. 플러그인은 이걸 그린다 (detail 은 룬워드·룬·조합법 카드의 재료이고, 출처·줄 역할까지 남아 있어 테스트가 내용을 확인하는 데 쓴다) */
  card?: Card;
  actions: Action[];
}

/** 결과 묶음 (아이템 × 등급 하나, 또는 룬·룬워드·크래프트 조합법 목록) */
export interface ResultGroup {
  key: string;
  kind: 'item' | 'runes' | 'runewords' | 'crafts';
  /** 제목 "모너크 · 매직", 부제 = 베이스 등급 */
  header: { title: string; subtitle?: string };
  items: ResultItem[];
  /** 용도가 2개 이상이면 맨 앞에 둘 "전체 비교" (카드를 그리는 플러그인만) */
  compare?: { title: string; count: string; card: Card };
  /** 그룹 공통 (세트 이름·고정 옵션) — 항목마다 상세 끝에 붙여도 된다 */
  sections: Section[];
  /** 성립하는 규칙이 없을 때 (items 가 빔) */
  empty?: EmptyState;
  actions: Action[];
}

/** 넓은 검색어를 좁히는 줄들 (narrow.ts). 고르면 검색어를 바꾼다 */
export interface Narrow {
  title: string;
  options: { action: SearchAction; /** 고르면 나올 줄 수 "16줄" */ count: string; /** 고르면 나올 묶음들 (상세 칸이 있는 플러그인) */ card: Card }[];
}

export interface AppraiseScreen {
  query: string;
  /** 결과가 너무 많을 때만 (등급을 안 쓴 '방패'·'투구'). groups 보다 앞에 그린다 */
  narrow?: Narrow;
  /** 룬워드(이름·약어가 정확히 맞으면 맨 앞, 일부만 맞으면 맨 뒤 — 예외는 appraise-screen 의 startsRuneword) → 아이템 × 등급. 크래프트 조합법은 계열 이름을 다 썼으면 아이템 앞, 아니면 아이템 뒤.
   * 룬으로 찾았으면 룬 → 그 룬이 들어가는 룬워드가 그보다 앞 (한 글자·초성은 룬만 앞, 룬워드 목록은 맨 뒤) — 이 순서대로 그린다 */
  groups: ResultGroup[];
  /** groups 가 비었을 때 */
  empty?: EmptyState;
}
