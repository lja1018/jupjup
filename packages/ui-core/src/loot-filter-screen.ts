import {
  baseAliases,
  buildLootFilter,
  displayText,
  formatLootFilter,
  isOverridden,
  isShown,
  LOOT_FILTER_GROUPS,
  mergeLootFilter,
  parseLootFilter,
  parseLootFilterOverrides,
  resetShown,
  setShown,
  typeLabel,
  type Catalog,
  type DisplayMode,
  type LootFilterBase,
  type LootFilterGroupId,
  type LootFilterOverrides,
} from '@jupjup/core';

/**
 * 전리품 필터 만들기: 한 화면에 질문 하나씩.
 *
 *   시작(버튼 하나) → "줍줍 세팅 그대로?" → 예: 복사
 *                                        → 아니오: 유형별 질문(매직 양손 도끼 …) → 복사. 어느 질문에서든 거기까지로 복사 가능
 *
 * 흐름은 모두 여기서 정한다. 선택지마다 고른 뒤의 상태(next)와 복사할 글자(copy)가 들어 있어서,
 * 플러그인은 화면을 그리고, 고르면 copy 를 복사한 뒤 next 로 바꾸고, 상태를 저장하기만 하면 된다.
 */
export type LootFilterStep =
  | { kind: 'start' }
  | { kind: 'confirm' }
  /** index 번째 유형 질문 */
  | { kind: 'question'; index: number }
  /** index 번째 유형의 베이스를 하나씩 고르기 */
  | { kind: 'pick'; index: number }
  /** 복사함. index = 이어서 할 질문 (없으면 그대로 복사했거나 설문을 마침) */
  | { kind: 'copied'; index?: number };

export interface LootFilterState {
  step: LootFilterStep;
  /** 상세 세팅에서 기본값과 다르게 고른 것 */
  overrides: LootFilterOverrides;
  /** 상세 세팅을 어디까지 답했는지 (다음에 이어서 할 질문 번호) */
  resume: number;
}

export interface LootFilterOption {
  id: string;
  title: string;
  subtitle?: string;
  /** 지금 골라져 있는 답 */
  selected?: boolean;
  next: LootFilterState;
  /** 있으면 클립보드에 복사할 필터 */
  copy?: string;
}

export interface LootFilterScreen {
  /** 화면이 바뀌었는지 구분하는 값 (목록 선택 위치 초기화용) */
  key: string;
  title: string;
  /** 질문 아래 설명 */
  description?: string;
  progress?: { current: number; total: number };
  /** 답. 첫 번째가 기본 선택 */
  options: LootFilterOption[];
  /** 베이스 하나씩 고르기: 고르면 보임·숨김이 바뀐다 */
  picks: (LootFilterOption & { shown: boolean; keywords: string[] })[];
  /** 답이 아닌 이동·중간 복사 */
  controls: LootFilterOption[];
  /** 쓰던 필터(골드·물약 규칙)를 이어 쓰는지 */
  existing: { state: 'none' | 'invalid' | 'merged'; text: string };
}

export interface LootFilterScreenInput {
  /** lootFilterBases() 결과 (규칙이 바뀔 때만 다시 계산) */
  bases: LootFilterBase[];
  state: LootFilterState;
  /** 게임에서 복사해 온 쓰던 필터 */
  existingText?: string;
  mode: DisplayMode;
}

/** 플러그인이 직접 쓰는 공통 문구 */
export const LOOT_FILTER_TEXT = {
  title: '전리품 필터',
  loading: '전리품 필터 준비 중',
  copied: '전리품 필터를 복사했습니다',
  shown: '보임',
  hidden: '숨김',
} as const;

const HOW_TO = '게임에서 ESC → 전리품 필터 → 클립보드에서 가져오기';

/** 묻는 순서 */
const GROUP_ORDER: LootFilterGroupId[] = ['magic', 'rare', 'normal'];
const groupLabel = (id: LootFilterGroupId) => LOOT_FILTER_GROUPS.find((g) => g.id === id)!.label;

interface Question {
  group: LootFilterGroupId;
  /** "매직 양손 도끼" */
  title: string;
  bases: LootFilterBase[];
}

/** 방패(shld)의 하위라 검색용 종류 이름(TYPE_LABELS_KO)에 없는 것 — 팔라딘 방패와 구분 */
const KIND_LABELS_KO: Record<string, string> = { shie: '일반 방패' };

/** 등급 × 아이템 유형. 한손·양손이 섞인 무기(도끼·검·망치 …)는 나눠서 묻는다 */
function questions(catalog: Catalog, bases: LootFilterBase[], mode: DisplayMode): Question[] {
  // 한글 이름으로 묶는다: 언어를 바꿔도 질문 수·순서가 같아야 답한 위치(resume)가 어긋나지 않는다
  const types = new Map<string, { label: string; oneHand: LootFilterBase[]; twoHand: LootFilterBase[] }>();
  for (const b of bases) {
    const record = catalog.base(b.code)!;
    const { ko, en } = typeLabel(catalog, record.type);
    const name = { ko: ko || (KIND_LABELS_KO[record.type] ?? ''), en };
    const kind = displayText(name, 'ko');
    const t = types.get(kind) ?? { label: displayText(name, mode === 'en' ? 'en' : 'ko'), oneHand: [], twoHand: [] };
    types.set(kind, t);
    (record.weapon?.twoHanded ? t.twoHand : t.oneHand).push(b);
  }
  const kinds = [...types.values()].flatMap(({ label, oneHand, twoHand }) =>
    oneHand.length && twoHand.length
      ? [{ label: `한손 ${label}`, bases: oneHand }, { label: `양손 ${label}`, bases: twoHand }]
      : [{ label, bases: [...oneHand, ...twoHand] }],
  );
  return GROUP_ORDER.flatMap((group) => kinds.map((k) => ({ group, title: `${groupLabel(group)} ${k.label}`, bases: k.bases })));
}

export const INITIAL_LOOT_FILTER_STATE: LootFilterState = { step: { kind: 'start' }, overrides: {}, resume: 0 };

/** 저장할 글자 (화면 위치는 저장하지 않고 늘 시작 화면에서 연다) */
export function serializeLootFilterState(state: LootFilterState): string {
  return JSON.stringify({ overrides: state.overrides, resume: state.resume });
}

export function parseLootFilterState(text: string | null | undefined): LootFilterState {
  try {
    const json = JSON.parse(text ?? '') as { overrides?: unknown; resume?: unknown } | null;
    const resume = json?.resume;
    return {
      ...INITIAL_LOOT_FILTER_STATE,
      overrides: parseLootFilterOverrides(json?.overrides),
      resume: typeof resume === 'number' && Number.isInteger(resume) && resume > 0 ? resume : 0,
    };
  } catch {
    return INITIAL_LOOT_FILTER_STATE;
  }
}

export function lootFilterScreen(catalog: Catalog, input: LootFilterScreenInput): LootFilterScreen {
  const { bases, state, mode } = input;
  const { step, overrides } = state;
  const list = questions(catalog, bases, mode);
  const resume = Math.min(state.resume, list.length);
  const changed = Object.keys(overrides).length;

  const text = input.existingText?.trim() ?? '';
  const mine = text ? parseLootFilter(text) : undefined;
  const payload = (o: LootFilterOverrides) => {
    const generated = buildLootFilter(catalog, bases, o);
    return formatLootFilter(mine ? mergeLootFilter(catalog, mine, generated) : generated);
  };
  const kept = mine ? mergeLootFilter(catalog, mine, { name: '', rules: [] }).rules.map((r) => r.name) : [];
  const existing: LootFilterScreen['existing'] = mine
    ? { state: 'merged', text: `쓰던 필터에서 이어 쓰는 규칙: ${kept.join(', ') || '없음'}` }
    : {
        state: text ? 'invalid' : 'none',
        text: '쓰던 필터 없음 — 게임에서 쓰던 필터를 먼저 복사해 오면 골드·물약·보석 규칙을 이어 씁니다',
      };

  const go = (next: LootFilterStep, rest: Partial<LootFilterState> = {}): LootFilterState => ({ ...state, ...rest, step: next });
  /** index 번째 질문으로. 끝을 넘으면 설문을 마친 것이라 마지막 복사 화면으로 */
  const questionStep = (index: number): LootFilterStep => ({ kind: 'question', index });
  const answered = (index: number, o: LootFilterOverrides) => go(questionStep(index + 1), { overrides: o, resume: Math.max(resume, index + 1) });

  const name = (b: LootFilterBase) => displayText(catalog.base(b.code)!.name, mode);
  const uses = (bs: LootFilterBase[], g: LootFilterGroupId) => [...new Set(bs.flatMap((b) => b.rules[g].flatMap((r) => (r.use ? [r.use] : []))))];
  const some = (xs: string[], max: number) => (xs.length > max ? `${xs.slice(0, max).join(', ')} 외 ${xs.length - max}` : xs.join(', '));

  const screen = (s: Omit<LootFilterScreen, 'key' | 'picks' | 'controls' | 'existing'> & Partial<LootFilterScreen>): LootFilterScreen => ({
    key: 'index' in step ? `${step.kind}-${step.index}` : step.kind,
    picks: [],
    controls: [],
    existing,
    ...s,
  });

  const toStart: LootFilterOption = { id: 'start', title: '처음 화면으로', next: go({ kind: 'start' }) };
  const continueOption: LootFilterOption | undefined =
    resume > 0 && resume < list.length
      ? { id: 'continue', title: '상세 세팅 이어서 하기', subtitle: `${resume}/${list.length} 답함 · 다음: ${list[resume]!.title}`, next: go(questionStep(resume)) }
      : undefined;

  if (step.kind === 'start') {
    return screen({
      title: LOOT_FILTER_TEXT.title,
      options: [{ id: 'begin', title: '전리품 필터 클립보드 복사', next: go({ kind: 'confirm' }) }],
    });
  }

  if (step.kind === 'confirm') {
    return screen({
      title: '현재 줍줍의 아이템 세팅을 그대로 전리품 필터로 쓸까요?',
      description: '규칙을 넣은 유형은 규칙에 맞는 베이스만 보이고, 규칙이 없는 유형은 모두 보입니다. 세트·유니크, 반지·목걸이·부적·주얼은 항상 보입니다.',
      options: [
        { id: 'yes', title: '예', subtitle: '지금 세팅 그대로 복사', next: go({ kind: 'copied' }), copy: payload({}) },
        ...(changed ? [{ id: 'saved', title: '지난 상세 세팅으로', subtitle: `바꾼 베이스 ${changed}개를 적용해서 복사`, next: go({ kind: 'copied' }), copy: payload(overrides) }] : []),
        ...(continueOption ? [continueOption] : []),
        {
          id: 'detail',
          title: changed || resume ? '아니오, 상세 세팅 처음부터' : '아니오, 상세 세팅',
          subtitle: changed ? `유형별로 하나씩 정하기 · 지난번에 바꾼 ${changed}개는 지워짐` : '유형별로 하나씩 정하기 · 중간에 언제든 복사 가능',
          next: go(questionStep(0), { overrides: {}, resume: 0 }),
        },
      ],
      controls: [toStart],
    });
  }

  if (step.kind === 'copied') {
    const index = step.index;
    return screen({
      title: LOOT_FILTER_TEXT.copied,
      description: HOW_TO,
      options: [
        ...(index !== undefined && index < list.length
          ? [{ id: 'continue', title: '상세 세팅 이어서 하기', subtitle: `다음: ${list[index]!.title}`, next: go(questionStep(index)) }]
          : []),
        toStart,
      ],
    });
  }

  const index = step.index;
  const back: LootFilterOption = { id: 'back', title: '이전 질문', next: go(index > 0 ? questionStep(index - 1) : { kind: 'confirm' }) };
  const q = list[index];

  // 마지막 질문까지 답함
  if (!q) {
    return screen({
      title: '상세 세팅을 마쳤습니다',
      description: changed ? `줍줍 세팅에서 바꾼 베이스 ${changed}개` : '바꾼 것 없음 — 줍줍 세팅 그대로입니다',
      options: [{ id: 'finish', title: '전리품 필터 복사', next: go({ kind: 'copied' }), copy: payload(overrides) }],
      controls: [back],
    });
  }

  const progress = { current: index + 1, total: list.length };
  const copyNow: LootFilterOption = {
    id: 'copy-now',
    title: '여기까지 적용해서 복사',
    subtitle: '남은 유형은 줍줍 세팅 그대로',
    next: go({ kind: 'copied', index }),
    copy: payload(overrides),
  };

  if (step.kind === 'pick') {
    return screen({
      title: `${q.title} — 직접 고르기`,
      description: `${q.bases.filter((b) => isShown(b, q.group, overrides)).length}/${q.bases.length}종 보임`,
      progress,
      options: [{ id: 'picked', title: '다 골랐음, 다음 질문', next: answered(index, overrides) }],
      picks: q.bases.map((b) => {
        const shown = isShown(b, q.group, overrides);
        const record = catalog.base(b.code)!;
        return {
          id: b.code,
          title: name(b),
          subtitle: uses([b], q.group).join(', ') || (b.rules[q.group].length ? '규칙 있음' : '규칙 없음'),
          shown,
          keywords: [record.name.ko, record.name.en, ...baseAliases(b.code, record.name)],
          next: go(step, { overrides: setShown([b], q.group, !shown, overrides) }),
        };
      }),
      controls: [copyNow, { id: 'back', title: '질문으로 돌아가기', next: go(questionStep(index)) }],
    });
  }

  const byDefault = q.bases.filter((b) => b.shownByDefault[q.group]);
  const unruled = q.bases.every((b) => b.rules[q.group].length === 0);
  const allShown = byDefault.length === q.bases.length;
  const shownNow = q.bases.filter((b) => isShown(b, q.group, overrides)).length;
  const current = !q.bases.some((b) => isOverridden(b, q.group, overrides)) ? 'default' : shownNow === q.bases.length ? 'show' : shownNow === 0 ? 'hide' : 'pick';
  const why = unruled ? '규칙 없음' : some(uses(q.bases, q.group), 3);
  const restOfGroup = list.findIndex((x, i) => i > index && x.group !== q.group);
  const mark = (id: string) => (id === current && index < resume ? { selected: true } : {});

  return screen({
    title: `${q.title}, 어떻게 할까요?`,
    description: some(q.bases.map(name), 8),
    progress,
    options: [
      {
        id: 'default',
        title: '줍줍 세팅 그대로',
        subtitle: `${allShown ? '모두' : `${byDefault.length}/${q.bases.length}종`} 보임${why ? ` · ${why}` : ''}`,
        next: answered(index, resetShown(q.bases, q.group, overrides)),
        ...mark('default'),
      },
      // 줍줍 세팅과 같은 답은 두 번 보이지 않게 뺀다
      ...(allShown ? [] : [{ id: 'show', title: '모두 보이기', next: answered(index, setShown(q.bases, q.group, true, overrides)), ...mark('show') }]),
      { id: 'hide', title: '모두 숨기기', next: answered(index, setShown(q.bases, q.group, false, overrides)), ...mark('hide') },
      { id: 'pick', title: '직접 고르기', subtitle: '베이스마다 보임·숨김', next: go({ kind: 'pick', index }), ...mark('pick') },
    ],
    controls: [
      copyNow,
      back,
      ...(restOfGroup > 0
        ? [{ id: 'skip', title: `${groupLabel(q.group)} 나머지 건너뛰기`, subtitle: `다음: ${list[restOfGroup]!.title}`, next: go(questionStep(restOfGroup), { resume: Math.max(resume, restOfGroup) }) }]
        : []),
    ],
  });
}
