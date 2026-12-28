import type { Element, ModCondition } from '@jupjup/core';

/** 화면에 보이는 조건 한 줄의 모양과, 줄들을 출처 종류별로 묶기·비교하기 */

/** 옵션 출처 종류: 크래프트 고정 옵션·접두사·접미사·오토 모드·상급 모드·스태프 모드·라르주크 소켓 */
export type ConditionSlot = 'craft' | 'prefix' | 'suffix' | 'auto' | 'superior' | 'staff' | 'larzuk';
export const SLOT_ORDER: ConditionSlot[] = ['craft', 'prefix', 'suffix', 'auto', 'superior', 'staff', 'larzuk'];
export const SLOT_LABEL: Record<ConditionSlot, string> = {
  craft: '고정',
  prefix: '접두',
  suffix: '접미',
  auto: '오토',
  superior: '상급',
  staff: '스태프',
  larzuk: '라르주크',
};

/** 화면에 보이는 조건 한 줄 */
export interface ConditionLine {
  /** 표시 문구 — 은어가 있으면 은어, 으뜸 표시 생략 ("파레 30") */
  text: string;
  /** 정확한 명칭 ("화염 저항 30 (으뜸)") — 툴팁용 */
  full: string;
  /** 값을 뺀 정식 옵션명 (복사용) */
  name: string;
  /** 속성 옵션이면 속성 (뱃지 색) */
  element?: Element;
  /** 색 조건이면 아이템이 바뀌는 색 코드 (뱃지 색 — 속성보다 우선). 여러 색일 수 있으면 없음 */
  itemColor?: string;
  /** 인기 조합(rule.popular)의 옵션 — ★ */
  popular?: true;
  /** 게임 문구, 옵션 하나에 한 줄 ("시전 속도 +10%", "적중당 마나 4%↑ 훔침") — 아이템 카드용 */
  game: string[];
  /** 세트·유니크를 가리키는 조건 (옵션이 아니라 아이템 이름) */
  item?: true;
  /** 소켓 조건이면 개수 ("2", "0/4~5") — 비교표의 소켓 칸 */
  sockets?: string;
  /** 가중 합계(전투링)면 짧은 기준과 점수 풀이 (["힘·민 1 = 1점", "피 3 = 1점"]) */
  score?: { brief: string; parts: string[] };
  unmet: boolean;
  /** 채우는 접사 이름 ("차폐의", "잔인한 + 기사의") */
  via?: string;
  /** 출처 종류 (정렬·뱃지용) */
  slots?: ConditionSlot[];
  /** 이 줄이 나타내는 조건 (세트·유니크 카드에서 같은 옵션 줄에 합칠 때) */
  conditions?: ModCondition[];
  /** 이 중 하나면 되는 조건들 (규칙 둘을 합친 "A 또는 B") */
  alts?: ConditionLine[];
  /** 선호 순위 (규칙의 ranked) — 같은 칸 안에서 순위가 바뀌는 자리를 띄운다 */
  rank?: number;
  /** 크래프트 종류 ("블러드") — 옵션이 아니라 아이템 이름에 붙는다 */
  craft?: true;
  /** 옵션이 아닌 조건 */
  kind?: 'ethereal' | 'defense';
}

/**
 * a 가 b 와 같은 옵션인데 수치만 더 높은지 — b 의 '이상' 에 이미 들어 있는 조건이라 나란히 쓰면 중복이다 (사용자 2026-12-25: 흐리기 3↑ / 흐리기 2↑).
 * 최대치(best)가 다르면 다른 접사라 중복이 아니다
 */
export function isStricter(a: ConditionLine[], b: ConditionLine[]): boolean {
  const flat = (cs: ConditionLine[]) => cs.flatMap((c): { key: string; min: number }[] => (c.conditions?.length ? c.conditions.map(({ min, ...rest }) => ({ key: JSON.stringify(Object.entries(rest).sort(([x], [y]) => (x < y ? -1 : 1))), min: min ?? 0 })) : [{ key: c.text, min: 0 }]));
  const [x, y] = [flat(a), flat(b)].map((l) => l.sort((p, q) => (p.key < q.key ? -1 : 1))) as [ReturnType<typeof flat>, ReturnType<typeof flat>];
  return x.length === y.length && x.every((c, i) => c.key === y[i]!.key && c.min >= y[i]!.min) && x.some((c, i) => c.min > y[i]!.min);
}

/** 접사 종류별 한 줄: [접두] a · b · c — 접사 이름 없이 조건만 */
export interface SlotItem {
  /** 표시 (은어) */
  text: string;
  /** 정확한 명칭 (툴팁) */
  full: string;
  /** 값을 뺀 정식 옵션명 (복사용) */
  name: string;
  /** 속성 옵션 (뱃지 색) */
  element?: Element;
  /** 색 조건의 색 코드 (뱃지 색) */
  itemColor?: string;
  /** 인기 조합 — 표시 앞에 ★ */
  popular?: true;
}

export interface SlotRow {
  /** 종류 (없으면 기타: 에테·드랍 소켓·방어 등, 여러 종류에 걸친 조합은 'combo', 레어는 'all') */
  slot: ConditionSlot | 'other' | 'combo' | 'all';
  label: string;
  items: SlotItem[];
}

const SLOT_ROW_ORDER = ['craft', 'prefix', 'suffix', 'auto', 'superior', 'staff', 'larzuk', 'combo', 'other'] as const;

const joinItems = (g: ConditionLine[]): SlotItem => {
  const els = [...new Set(g.map((c) => c.element))];
  const colors = [...new Set(g.map((c) => c.itemColor))];
  const popular = g.some((c) => c.popular);
  return {
    text: `${popular ? '★ ' : ''}${g.map((c) => c.text).join(' + ')}`,
    full: g.map((c) => c.full).join(' + ') + (popular ? ' — 인기 조합' : ''),
    name: g.map((c) => c.name).join(' + '),
    ...(els.length === 1 && els[0] ? { element: els[0] } : {}),
    ...(colors.length === 1 && colors[0] ? { itemColor: colors[0] } : {}),
    ...(popular ? { popular: true as const } : {}),
  };
};

/** 옵션 묶음들을 종류별 줄로. 한 묶음 = 태그 하나, 여러 종류에 걸친 조합이면 '조합'에 */
export function slotRows(groups: ConditionLine[][], opts: { bySlot?: boolean } = {}): SlotRow[] {
  const rows = new Map<SlotRow['slot'], SlotItem[]>();
  const add = (k: SlotRow['slot'], item: SlotItem) => {
    const list = rows.get(k) ?? [];
    if (!list.some((x) => x.text === item.text)) list.push(item);
    rows.set(k, list);
  };
  for (const g of groups) {
    // 레어·크래프트는 접두·접미가 여러 개라 구분 없이 한 줄 (bySlot: false)
    if (opts.bySlot === false) {
      add('all', joinItems(g));
      continue;
    }
    const slots = [...new Set(g.flatMap((c) => c.slots ?? []))];
    // 함께 필요한 조합은 같은 종류끼리여도 태그 하나로 (나누면 하나만 있어도 되는 것처럼 보인다)
    add(slots.length > 1 ? 'combo' : (slots[0] ?? 'other'), joinItems(g));
  }
  const LABEL: Record<SlotRow['slot'], string> = { ...SLOT_LABEL, combo: '조합', other: '', all: '' };
  return [...SLOT_ROW_ORDER, 'all' as const].filter((k) => rows.has(k)).map((k) => ({ slot: k, label: LABEL[k], items: rows.get(k)! }));
}

/**
 * 묶음 상세의 줄 제목.
 * 필수 옵션: "필수 접미" / 선호 옵션(대표 규칙이 있을 때, 있으면 좋은 것): "선호 접두" / 하나는 있어야 할 때: "다음 접두 중 하나".
 * 종류 없는 줄(레어·기타)은 "필수" / "선호" / "다음 중 하나".
 */
export function slotRowTitle(r: SlotRow, part: 'core' | 'extra', rooted: boolean): string {
  const l = r.label;
  if (part === 'core') return l ? `필수 ${l}` : '필수';
  if (rooted) return l ? `선호 ${l}` : '선호';
  return l ? `다음 ${l} 중 하나` : '다음 중 하나';
}
