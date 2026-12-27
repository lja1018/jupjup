import type { DropMonsterRecord } from '@jupjup/data';
import {
  displayText,
  dropOdds,
  matchesQuery,
  MAX_PLAYERS,
  quickUniques,
  rollDrops,
  runeName,
  seededRandom,
  uniqueAliases,
  type Catalog,
  type Difficulty,
  type DisplayMode,
  type DropCount,
  type DropKind,
  type DropOdds,
  type DropOutcome,
  type LocalizedText,
} from '@jupjup/core';
import { copyName, QUALITY_LABEL } from './format';
import type { Tone } from './layout';

/**
 * 드롭 시뮬레이터 (사용자 결정 2026-12-26: 보스·슈퍼유니크만, 이름·등급까지만. 옵션 수치 굴리기는 별도 기능). 규칙(packages/rules)을 쓰지 않는다.
 *
 *   몬스터 고르기 → 조건 (난이도·매찬·인원·근처 파티원·첫 처치) → 굴린 결과 + 안 나온 아이템의 확률
 *
 * 흐름은 모두 여기서 정한다. 플러그인은 화면을 그리고, 입력 칸의 글자를 state.input 에 넣고, 고르면 next 로 바꾼다.
 * 굴릴 때만 플러그인이 난수 씨앗을 준다 (rollState) — 같은 상태면 늘 같은 화면이 나온다.
 */
export interface DropSetup {
  difficulty: Difficulty;
  magicFind: number;
  /** 게임 인원 (나 포함) */
  players: number;
  /** 근처 파티원 (나 제외) */
  partyNearby: number;
  quest: boolean;
}
export type DropState = {
  /** 입력 칸의 글자 (몬스터 이름 / 매찬 / 아이템 이름) */
  input: string;
  setup: DropSetup;
} & ({ step: 'monster' } | { step: 'setup'; monster: string } | { step: 'result'; monster: string; kills: number; seed: number });

export interface DropItem {
  key: string;
  title: string;
  subtitle?: string;
  tone: Tone;
  /** 누르면 복사할 정식 이름 */
  copy?: string;
  /** 나온 개수 */
  count?: string;
  /** 확률 */
  odds?: string;
  /** 고르면 갈 상태 (몬스터) */
  next?: DropState;
}

export interface DropChoice {
  id: 'difficulty' | 'players' | 'party' | 'quest';
  title: string;
  options: { id: string; title: string; selected: boolean; next: DropState }[];
}

export interface DropScreen {
  /** 화면이 바뀌었는지 구분하는 값 (입력 칸·선택 위치 초기화용) */
  key: string;
  title: string;
  /** 지금 조건 한 줄 ("지옥 · 매찬 300% · 1인") */
  summary?: string;
  input: { label: string; placeholder: string; numeric?: true };
  /** 굴리기 버튼: 고르면 rollState(state, kills, 씨앗) */
  rolls: { kills: number; title: string }[];
  groups: { key: string; title: string; items: DropItem[] }[];
  /** 조건 단계에서만 */
  choices: DropChoice[];
  error?: string;
  back?: { title: string; next: DropState };
  empty?: { title: string; description?: string };
}

export const INITIAL_DROP_STATE: DropState = { step: 'monster', input: '', setup: { difficulty: 2, magicFind: 0, players: 1, partyNearby: 0, quest: false } };

/** 플러그인이 직접 쓰는 공통 문구 */
export const DROP_TEXT = { title: '드롭', pick: '고르기', roll: '굴리기', copyName: '이름 복사' } as const;

const KILLS = [1, 10, 100, 1000];
/** 안 나온 아이템은 이만큼만 (나머지는 검색으로) — Raycast 목록의 메모리 */
const MAX_LISTED = 100;

/** 게임의 난이도 이름 (ui.json strCreateGame…Text) */
const DIFFICULTY: LocalizedText[] = [{ ko: '보통', en: 'Normal' }, { ko: '악몽', en: 'Nightmare' }, { ko: '지옥', en: 'Hell' }];

const KIND: Record<DropKind, { label: string; tone: Tone }> = {
  unique: { label: '유니크', tone: 'quality.unique' },
  set: { label: '세트', tone: 'quality.set' },
  rune: { label: '룬', tone: 'rune' },
  material: { label: '재료', tone: 'name' },
  rare: { label: '레어', tone: 'quality.rare' },
  magic: { label: '매직', tone: 'quality.magic' },
  gem: { label: '보석', tone: 'plain' },
  normal: { label: '일반 장비', tone: 'muted' },
  junk: { label: '골드·물약 등', tone: 'muted' },
};
/** 이름 없이 개수만 보여 주는 것, 보이는 순서 */
const PLAIN: DropKind[] = ['rare', 'magic', 'gem', 'normal', 'junk'];

const num = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
const labelMode = (mode: DisplayMode): DisplayMode => (mode === 'en' ? 'en' : 'ko');

/** 유효 숫자 두 자리, 지수 표기 없이 */
function percent(p: number): string {
  const v = p * 100;
  return `${v >= 10 ? Math.round(v) : Number(v.toFixed(Math.max(1, 1 - Math.floor(Math.log10(v)))))}%`;
}

/** 평균 개수 → "754마리에 1개 (0.13%)". 자주 나오는 것은 마리당 개수로 */
export function oddsText(perKill: number): string {
  if (perKill >= 0.5) return `마리당 ${perKill.toFixed(1)}개`;
  return `${num(Math.round(1 / perKill))}마리에 1개 (${percent(perKill)})`;
}

const MAGIC_FIND = /^\d{1,4}$/;
/** 조건 화면의 입력 칸 = 매찬. 비었으면 정해 둔 값, 숫자가 아니면 undefined */
function typedMagicFind(state: DropState): number | undefined {
  const text = state.step === 'setup' ? state.input.trim() : '';
  if (!text) return state.setup.magicFind;
  return MAGIC_FIND.test(text) ? Number(text) : undefined;
}

/** 굴린 결과로. 다시 굴리면 검색어는 그대로 둔다. seed = 아무 정수 */
export function rollState(state: DropState, kills: number, seed: number): DropState {
  const magicFind = typedMagicFind(state);
  if (state.step === 'monster' || magicFind === undefined) return state;
  return { step: 'result', monster: state.monster, setup: { ...state.setup, magicFind }, input: state.step === 'result' ? state.input : '', kills, seed };
}

export function dropScreen(catalog: Catalog, state: DropState, mode: DisplayMode): DropScreen {
  const m = state.step === 'monster' ? undefined : catalog.data.drops?.monsters.find((x) => x.id === state.monster);
  if (state.step === 'monster' || !m) return monsterScreen(catalog, state, mode);
  return state.step === 'setup' ? setupScreen(m, state, mode) : resultScreen(catalog, m, state, mode);
}

function monsterScreen(catalog: Catalog, state: DropState, mode: DisplayMode): DropScreen {
  const found = (catalog.data.drops?.monsters ?? []).filter((m) => matchesQuery(m.name, state.input) || matchesQuery(m.area, state.input));
  const groups = [1, 2, 3, 4, 5].flatMap((act) => {
    const items = found.filter((m) => m.act === act).map((m): DropItem => ({
      key: m.id,
      title: displayText(m.name, mode),
      subtitle: displayText(m.area, labelMode(mode)),
      tone: 'name',
      next: { step: 'setup', input: '', setup: state.setup, monster: m.id },
    }));
    return items.length ? [{ key: `act-${act}`, title: `액트 ${act}`, items }] : [];
  });
  return {
    key: 'monster',
    title: DROP_TEXT.title,
    input: { label: '몬스터', placeholder: '보스·슈퍼유니크 이름 또는 지역' },
    rolls: [],
    groups,
    choices: [],
    ...(groups.length ? {} : { empty: { title: '찾는 몬스터가 없습니다', description: '보스와 슈퍼유니크만 있습니다' } }),
  };
}

function summary(m: DropMonsterRecord, s: DropSetup, mode: DisplayMode): string {
  const party = Math.min(s.partyNearby, s.players - 1);
  return [
    displayText(DIFFICULTY[s.difficulty]!, labelMode(mode)),
    `매찬 ${num(s.magicFind)}%`,
    `${s.players}인${party ? ` (근처 파티원 ${party})` : ''}`,
    ...(s.quest && m.questTreasureClasses ? ['첫 처치'] : []),
  ].join(' · ');
}

const killTitles = () => KILLS.map((kills) => ({ kills, title: `${num(kills)}마리` }));

function setupScreen(m: DropMonsterRecord, state: Extract<DropState, { step: 'setup' }>, mode: DisplayMode): DropScreen {
  const { setup } = state;
  const magicFind = typedMagicFind(state);
  const party = Math.min(setup.partyNearby, setup.players - 1);
  const choice = <T extends string | number | boolean>(id: DropChoice['id'], title: string, values: T[], selected: T, label: (x: T) => string, set: (x: T) => Partial<DropSetup>): DropChoice => ({
    id,
    title,
    options: values.map((x) => ({ id: String(x), title: label(x), selected: x === selected, next: { ...state, setup: { ...setup, ...set(x) } } })),
  });
  const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return {
    key: `setup-${m.id}`,
    title: displayText(m.name, mode),
    ...(magicFind === undefined ? {} : { summary: summary(m, { ...setup, magicFind }, mode) }),
    input: { label: '매찬', placeholder: setup.magicFind ? `매찬 ${setup.magicFind}% (바꾸려면 숫자 입력)` : '매찬 % (비우면 0)', numeric: true },
    rolls: magicFind === undefined ? [] : killTitles(),
    groups: [],
    choices: [
      choice<Difficulty>('difficulty', '난이도', [0, 1, 2], setup.difficulty, (x) => displayText(DIFFICULTY[x]!, labelMode(mode)), (difficulty) => ({ difficulty })),
      ...(m.questTreasureClasses ? [choice('quest', '퀘스트 드롭', [false, true], setup.quest, (x) => (x ? '첫 처치' : '평소'), (quest) => ({ quest }))] : []),
      choice('players', '게임 인원 (나 포함)', upTo(1, MAX_PLAYERS), setup.players, (x) => `${x}인`, (players) => ({ players, partyNearby: Math.min(party, players - 1) })),
      ...(setup.players > 1 ? [choice('party', '근처 파티원 (나 제외)', upTo(0, setup.players - 1), party, (x) => (x ? `${x}명` : '없음'), (partyNearby) => ({ partyNearby }))] : []),
    ],
    ...(magicFind === undefined ? { error: '매찬은 0~9999 사이 숫자로 입력하세요' } : {}),
    back: { title: '다른 몬스터', next: { step: 'monster', input: '', setup: { ...setup, magicFind: magicFind ?? setup.magicFind } } },
  };
}

/** 결과 화면의 검색어만 바뀔 때 다시 계산하지 않게 마지막 것 하나만 기억한다 */
let last: { catalog: Catalog; key: string; odds: DropOdds[]; rolled: DropCount[] } | undefined;
function compute(catalog: Catalog, state: Extract<DropState, { step: 'result' }>) {
  const { monster, setup, kills, seed } = state;
  const key = JSON.stringify([monster, setup, kills, seed]);
  if (last?.catalog !== catalog || last.key !== key) {
    const query = { monster, ...setup };
    last = { catalog, key, odds: dropOdds(catalog, query), rolled: rollDrops(catalog, query, kills, seededRandom(seed)) };
  }
  return last;
}

function resultScreen(catalog: Catalog, m: DropMonsterRecord, state: Extract<DropState, { step: 'result' }>, mode: DisplayMode): DropScreen {
  const { odds, rolled } = compute(catalog, state);
  const query = state.input.trim();
  const counts = new Map(rolled.map((x) => [x.key, x.count]));
  // 은어·베이스 이름은 감정과 같은 검색으로 ("샤코" → 할리퀸 관모)
  const quick = new Set(query ? quickUniques(catalog, query).map((u) => `${u.kind}:${u.key}`) : []);
  const named = odds.filter((x) => (x.item || x.base) && (!query || quick.has(x.key) || matches(catalog, x, query)));
  // 나온 것은 귀한 것부터, 안 나온 것은 나오기 쉬운 것부터
  const got = named.filter((x) => counts.has(x.key)).reverse();
  const missing = named.filter((x) => !counts.has(x.key));
  const plain = query ? [] : PLAIN.flatMap((k) => (counts.has(k) ? [`${KIND[k].label} ${num(counts.get(k)!)}`] : []));
  const item = (x: DropOdds): DropItem => {
    const name = nameOf(catalog, x)!;
    const count = counts.get(x.key);
    const base = x.item && catalog.base(x.item.baseCode);
    return {
      key: x.key,
      title: displayText(name, mode),
      subtitle: base ? displayText(base.name, labelMode(mode)) : KIND[x.kind].label,
      tone: KIND[x.kind].tone,
      copy: copyName(name, mode),
      ...(count ? { count: `${num(count)}개` } : {}),
      odds: oddsText(x.perKill),
    };
  };
  const gotItems: DropItem[] = [...got.map(item), ...(plain.length ? [{ key: 'plain', title: '그 외', subtitle: plain.join(' · '), tone: 'muted' as const }] : [])];
  const groups = [
    { key: 'got', title: `나온 것 — ${num(state.kills)}마리`, items: gotItems },
    {
      key: 'missing',
      title: missing.length > MAX_LISTED ? `안 나온 것 ${num(missing.length)}가지 중 확률 높은 ${MAX_LISTED}가지 (나머지는 검색)` : '안 나온 것 (확률 높은 순)',
      items: missing.slice(0, MAX_LISTED).map(item),
    },
  ].filter((g) => g.items.length > 0);
  return {
    key: `result-${m.id}`,
    title: displayText(m.name, mode),
    summary: summary(m, state.setup, mode),
    input: { label: '아이템', placeholder: '아이템 이름으로 확률 찾기' },
    rolls: killTitles(),
    groups,
    choices: [],
    back: { title: '조건 바꾸기', next: { step: 'setup', monster: m.id, input: '', setup: state.setup } },
    ...(groups.length ? {} : { empty: { title: '이 몬스터에게서 나오지 않습니다', description: `"${query}"` } }),
  };
}

/** 이름이 있는 결과의 이름 (룬은 "베르 룬" 그대로가 아니라 다른 화면처럼 "베르") */
function nameOf(catalog: Catalog, x: DropOutcome): LocalizedText | undefined {
  if (x.item) return x.item.name;
  return x.base && (x.kind === 'rune' ? runeName(catalog, x.base.code) : x.base.name);
}

function matches(catalog: Catalog, x: DropOutcome, query: string): boolean {
  if (x.item) {
    const { setName } = x.item;
    return matchesQuery(x.item.name, query, [...(setName ? [setName.ko, setName.en] : []), ...uniqueAliases(x.item)]) || matchesQuery(QUALITY_LABEL[x.item.kind]!, query);
  }
  return !!x.base && (matchesQuery(x.base.name, query) || matchesQuery(nameOf(catalog, x)!, query) || matchesQuery({ ko: KIND[x.kind].label, en: '' }, query));
}
