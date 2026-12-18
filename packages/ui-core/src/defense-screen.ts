import type { ItemBaseRecord, RunewordRecord, UniqueItemRecord } from '@jupjup/data';
import {
  defensePerLevel,
  displayText,
  quickUniques,
  runeName,
  runewordArmorBases,
  runewordDefense,
  searchRunewordArmor,
  searchRunewordArmorBases,
  searchRunewords,
  superiorDefenseRange,
  typeLabel,
  uniqueCanBeEthereal,
  uniqueDefense,
  uniqueStats,
  upgradeSteps,
  type Catalog,
  type DisplayMode,
  type MinMax,
  type RunewordArmorMatch,
} from '@jupjup/core';
import { BASE_TIER_LABEL, copyName, QUALITY_LABEL, range } from './format';
import type { Row, Tone } from './layout';
import { perLevelText } from './tooltip';

/**
 * 방어력 계산기 (아이템 하나, 사용자 결정 2026-12-13: 룬워드와 세트·유니크만). 감정과 별개 — 규칙(packages/rules)을 쓰지 않는다.
 *
 *   검색 → 세트·유니크: 원래 / 에테 / 업글 / 에테+업글 을 바로 보여 준다 (업글은 단계마다)
 *        → 룬워드: 베이스 고르기 → 계산 (에테·상급 방상 선택, 입력 칸 = 베이스 방어력)
 *        → 룬워드 + 베이스 ("인내 세크"): 최대 베이스 방어력일 때의 값을 바로, 고르면 계산으로
 *
 * 흐름은 모두 여기서 정한다. 플러그인은 화면을 그리고, 입력 칸의 글자를 state.input 에 넣고, 고르면 next 로 바꾸기만 하면 된다.
 */
export type DefenseState = {
  /** 입력 칸의 글자 (검색어 또는 베이스 방어력) */
  input: string;
} & (
  | { step: 'search' }
  | { step: 'base'; runeword: string }
  | { step: 'calc'; runeword: string; base: string; ethereal: boolean; /** 상급 방상 %, 0 = 없음 */ superior: number }
);

export interface DefenseItem {
  key: string;
  title: string;
  subtitle?: string;
  tone: Tone;
  /** 누르면 복사할 정식 이름 */
  copy: string;
  /** 줄 끝 방어력 */
  value?: string;
  /** 방어력 줄: text = 경우, value = 범위, aside = 덧붙임 */
  rows: Row[];
  /** 고르면 갈 상태 (룬워드 → 베이스 → 계산) */
  next?: DefenseState;
}

export interface DefenseChoice {
  id: 'ethereal' | 'superior';
  title: string;
  options: { id: string; title: string; selected: boolean; next: DefenseState }[];
}

export interface DefenseScreen {
  /** 화면이 바뀌었는지 구분하는 값 (입력 칸·선택 위치 초기화용) */
  key: string;
  title: string;
  /** 입력 칸. numeric = 숫자 입력, disabled = 지금은 안 쓰임 */
  input: { label: string; placeholder: string; numeric?: true; disabled?: true };
  groups: { key: string; title: string; items: DefenseItem[] }[];
  /** 계산 단계에서만 */
  choices: DefenseChoice[];
  /** 입력한 베이스 방어력이 잘못됨 */
  error?: string;
  back?: { title: string; next: DefenseState };
  /** groups 가 비었을 때 */
  empty?: { title: string; description?: string };
}

export const INITIAL_DEFENSE_STATE: DefenseState = { step: 'search', input: '' };

/** 플러그인이 직접 쓰는 공통 문구 */
export const DEFENSE_TEXT = { title: '방어력', pickBase: '베이스 고르기', calculate: '계산하기', copyName: '이름 복사' } as const;

const MAX_BASE_TITLE = '베이스 (최대 방어력일 때)';
const span = (r: MinMax) => range(r.min, r.max);
const labelMode = (mode: DisplayMode): DisplayMode => (mode === 'en' ? 'en' : 'ko');
const perLevelRow = (v: number | undefined): Row[] => (v === undefined ? [] : [{ text: '레벨당 방어력', value: perLevelText(v, v), aside: '위 수치에 안 들어감', tone: 'muted' }]);

export function defenseScreen(catalog: Catalog, state: DefenseState, mode: DisplayMode): DefenseScreen {
  const runeword = state.step === 'search' ? undefined : catalog.data.runewords?.find((r) => r.key === state.runeword);
  if (state.step === 'search' || !runeword) return searchScreen(catalog, state.input, mode);
  const base = state.step === 'calc' ? catalog.base(state.base) : undefined;
  return state.step === 'calc' && base ? calcScreen(catalog, runeword, base, state, mode) : baseScreen(catalog, runeword, state.input, mode);
}

function searchScreen(catalog: Catalog, query: string, mode: DisplayMode): DefenseScreen {
  // 등급·에테 단어와 베이스 이름·약어는 감정과 같은 검색으로 ("유니크 샤코" → 할리퀸 관모)
  const uniques = quickUniques(catalog, query).flatMap((u) => uniqueItem(catalog, u, mode) ?? []);
  const runewords = searchRunewords(catalog, query).filter((r) => runewordArmorBases(catalog, r).length > 0);
  const armors = searchRunewordArmor(catalog, query);
  const groups = [
    { key: 'runeword-bases', title: MAX_BASE_TITLE, items: armors.map((m) => runewordArmorItem(catalog, m, mode)) },
    { key: 'runewords', title: displayText(QUALITY_LABEL.runeword!, labelMode(mode)), items: runewords.map((r) => runewordItem(catalog, r, mode)) },
    { key: 'uniques', title: (['set', 'unique'] as const).map((q) => displayText(QUALITY_LABEL[q]!, labelMode(mode))).join('·'), items: uniques },
  ].filter((g) => g.items.length > 0);
  return {
    key: 'search',
    title: DEFENSE_TEXT.title,
    input: { label: '아이템', placeholder: '룬워드(+ 베이스), 세트·유니크 방어구 이름' },
    groups,
    choices: [],
    ...(groups.length
      ? {}
      : {
          empty: query.trim()
            ? { title: '찾는 방어구가 없습니다', description: `"${query.trim()}"` }
            : { title: '방어력을 볼 아이템을 입력하세요', description: '예: 수수께끼 · 인내 세이크리드 아머 · 자카룸의 전령 · 폭풍막이 · 트랑장' },
        }),
  };
}

/** 큐브 업글은 엘리트까지 — 이미 엘리트면 빼지 않고 불가능하다고 적는다 (사용자 2026-12-13) */
const NO_UPGRADE: Row = { text: '업글', value: '불가능', aside: '이미 엘리트', tone: 'muted' };

function uniqueItem(catalog: Catalog, u: UniqueItemRecord, mode: DisplayMode): DefenseItem | undefined {
  const base = catalog.base(u.baseCode);
  const ethereal = uniqueCanBeEthereal(catalog, u);
  const steps = upgradeSteps(catalog, u.baseCode);
  // 두 번 업글할 수 있으면(노멀 베이스) 단계마다 따로 보여 준다 (사용자 2026-12-13)
  const cases = [
    { text: '원래', eth: '에테', upgradedTo: undefined },
    ...steps.map((b, i) => {
      const text = steps.length > 1 ? `업글 ${i + 1}번` : '업글';
      return { text, eth: `에테+${text}`, upgradedTo: b.code };
    }),
  ].flatMap(({ text, eth, upgradedTo }) => {
    const opts = upgradedTo ? { upgradedTo } : {};
    return [{ text, opts }, ...(ethereal ? [{ text: eth, opts: { ...opts, ethereal } }] : [])];
  });
  const rows = cases.flatMap(({ text, opts }): Row[] => {
    const d = uniqueDefense(catalog, u, opts);
    return d ? [{ text, value: span(d), ...('upgradedTo' in opts ? { aside: displayText(catalog.base(d.baseCode)!.name, mode) } : {}) }] : [];
  });
  if (!base || !rows.length) return undefined; // 방어구가 아님
  return {
    key: u.id,
    title: displayText(u.name, mode),
    subtitle: displayText(base.name, mode),
    tone: `quality.${u.kind}`,
    copy: copyName(u.name, mode),
    rows: [...rows, ...(steps.length ? [] : [NO_UPGRADE]), ...perLevelRow(defensePerLevel(catalog, uniqueStats(catalog, u)))],
  };
}

function runewordItem(catalog: Catalog, r: RunewordRecord, mode: DisplayMode): DefenseItem {
  return {
    key: r.key,
    title: displayText(r.name, mode),
    subtitle: r.runes.map((c) => displayText(runeName(catalog, c), labelMode(mode))).join(' '),
    tone: 'rune',
    copy: copyName(r.name, mode),
    rows: [],
    next: { step: 'base', input: '', runeword: r.key },
  };
}

function baseScreen(catalog: Catalog, r: RunewordRecord, query: string, mode: DisplayMode): DefenseScreen {
  const items = searchRunewordArmorBases(catalog, r, query);
  return {
    key: `base-${r.key}`,
    title: `${displayText(r.name, mode)} — ${DEFENSE_TEXT.pickBase}`,
    input: { label: '베이스', placeholder: '베이스 이름 또는 종류' },
    groups: items.length ? [{ key: 'bases', title: MAX_BASE_TITLE, items: items.map((b) => baseItem(catalog, r, b, mode)) }] : [],
    choices: [],
    back: { title: '다른 아이템', next: INITIAL_DEFENSE_STATE },
    ...(items.length ? {} : { empty: { title: '이 룬워드가 들어가는 베이스가 없습니다', description: `"${query.trim()}"` } }),
  };
}

function baseItem(catalog: Catalog, r: RunewordRecord, b: ItemBaseRecord, mode: DisplayMode): DefenseItem {
  // 방패(shld)의 하위 종류 shie 는 한글 이름이 없어 상위 이름을 쓴다
  const kind = displayText(typeLabel(catalog, b.type === 'shie' ? 'shld' : b.type), labelMode(mode));
  return {
    key: b.code,
    title: displayText(b.name, mode),
    subtitle: [b.tier && BASE_TIER_LABEL[b.tier], kind, span({ min: b.armor!.minAc, max: b.armor!.maxAc })].filter(Boolean).join(' · '),
    tone: 'name',
    copy: copyName(b.name, mode),
    value: span(runewordDefense(catalog, r, b)!),
    rows: [],
    next: { step: 'calc', input: '', runeword: r.key, base: b.code, ethereal: false, superior: 0 },
  };
}

/** 룬워드 + 베이스 한 번에 찾은 것: 값은 원래·에테 둘 다, 고르면 계산 화면 ("에테" 를 썼으면 에테로) */
function runewordArmorItem(catalog: Catalog, { runeword: r, base: b, ethereal }: RunewordArmorMatch, mode: DisplayMode): DefenseItem {
  const item = baseItem(catalog, r, b, mode);
  const cases = [{ text: '원래', ethereal: false }, ...(b.noDurability ? [] : [{ text: '에테', ethereal: true }])];
  return {
    ...item,
    key: `${r.key}-${b.code}`,
    title: `${displayText(r.name, mode)} · ${item.title}`,
    tone: 'rune',
    copy: copyName(r.name, mode),
    value: span(runewordDefense(catalog, r, b, { ethereal })!),
    rows: cases.map((c) => ({ text: c.text, value: span(runewordDefense(catalog, r, b, c)!) })),
    next: { step: 'calc', input: '', runeword: r.key, base: b.code, ethereal, superior: 0 },
  };
}

function calcScreen(catalog: Catalog, r: RunewordRecord, b: ItemBaseRecord, state: Extract<DefenseState, { step: 'calc' }>, mode: DisplayMode): DefenseScreen {
  const { ethereal, superior } = state;
  const opts = { ethereal, ...(superior ? { superior } : {}) };
  const { baseRange } = runewordDefense(catalog, r, b, opts)!;
  const text = superior ? '' : state.input.trim();
  const typed = /^\d+$/.test(text) ? Number(text) : undefined;
  const invalid = text !== '' && (typed === undefined || typed < baseRange.min || typed > baseRange.max);
  const d = runewordDefense(catalog, r, b, { ...opts, ...(typed !== undefined && !invalid ? { baseDefense: typed } : {}) })!;

  const parts = (xs: [string, MinMax][]) => xs.filter(([, x]) => x.max > 0).map(([name, x]) => `${name} ${span(x)}`).join(' + ');
  const sum = (...xs: MinMax[]) => xs.reduce((a, x) => ({ min: a.min + x.min, max: a.max + x.max }));
  const fixed = { min: superior, max: superior };
  const percent = sum(d.percent.runeword, d.percent.runes, fixed);
  const flat = sum(d.flat.runeword, d.flat.runes);
  const rows: Row[] = [
    { text: '베이스 방어력', value: String(d.base), aside: superior ? '상급 방상은 최대 + 1 고정' : span(baseRange) },
    ...(percent.max ? [{ text: '방상', value: `${span(percent)}%`, aside: parts([['룬워드', d.percent.runeword], ['룬', d.percent.runes], ['상급', fixed]]) }] : []),
    ...(flat.max ? [{ text: '추가 방어', value: `+${span(flat)}`, aside: parts([['룬워드', d.flat.runeword], ['룬', d.flat.runes]]) }] : []),
    ...perLevelRow(d.perLevel),
  ];
  const sup = superiorDefenseRange(catalog);
  const name = `${displayText(r.name, mode)} · ${displayText(b.name, mode)}`;
  return {
    key: `calc-${r.key}-${b.code}`,
    title: name,
    input: {
      label: '베이스 방어력',
      placeholder: superior ? `베이스 방어력 ${baseRange.max} 고정 (상급 방상)` : `베이스 방어력 ${span(baseRange)} (비우면 최대)`,
      numeric: true,
      ...(superior ? { disabled: true as const } : {}),
    },
    groups: invalid ? [] : [{ key: 'result', title: '결과', items: [{ key: 'result', title: '최종 방어력', tone: 'name', copy: copyName(r.name, mode), value: span(d), rows }] }],
    choices: [
      ...(b.noDurability
        ? []
        : [{
            id: 'ethereal' as const,
            title: '에테',
            options: [false, true].map((x) => ({ id: String(x), title: x ? '에테' : '에테 아님', selected: x === ethereal, next: { ...state, ethereal: x } })),
          }]),
      {
        id: 'superior',
        title: '상급 방상',
        options: [0, ...Array.from({ length: sup.max - sup.min + 1 }, (_, i) => sup.max - i)].map((x) => ({
          id: String(x),
          title: x ? `${x}%` : '없음',
          selected: x === superior,
          next: { ...state, superior: x },
        })),
      },
    ],
    ...(invalid ? { error: `베이스 방어력은 ${span(baseRange)} 사이로 입력하세요${ethereal ? ' (에테는 ×1.5 된 수치)' : ''}` } : {}),
    back: { title: '다른 베이스', next: { step: 'base', input: '', runeword: r.key } },
  };
}
