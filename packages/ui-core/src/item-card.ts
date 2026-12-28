import type { DisplayMode, ItemImage } from '@jupjup/core';
import { nameTone } from './card-style';
import { COLOR_LABEL, withoutColorNote, type ConditionLine, type ConditionSlot } from './format';
import type { Card, CardBlock, CardGroup, CardLine, CardTone, CardUse, Row, Section, Span } from './layout';
import { subNote } from './note-lines';
import { cellText, contains, groupLine, joinChoices, slotTable, SPACED, TOGETHER, type SlotTableOptions } from './slot-table';
import { PICK_ONE } from './tooltip';

/**
 * 감정 화면의 카드: 용도 비교표(compareCard)와 용도 하나의 아이템 카드(itemCard).
 * 무엇을 어떤 순서로 보여 주는지만 정한다 — 그리기(글꼴·여백·줄바꿈)는 플러그인.
 */

/** 카드로 만들 용도 하나 (규칙 묶음 하나) */
export interface CardSource {
  /** 용도 (규칙 use). 없으면 아직 이름이 없는 규칙 */
  use?: string;
  /** 규칙이 가리키는 세트·유니크 이름 */
  item?: string;
  /** 필수 옵션 (세트·유니크 이름 조건도 들어 있다) */
  core: ConditionLine[];
  /** 선호 옵션 묶음 (함께 있어야 하는 것끼리 한 묶음). rooted 가 아니면 이 중 하나는 있어야 한다 */
  extras: ConditionLine[][];
  rooted: boolean;
  /** 참고 메모. of = 그 옵션이 있을 때만 해당하는 메모, combo = of 가 합친 묶음의 조합 이름 */
  notes: { text: string; of?: string; combo?: true }[];
  /** 같은 용도끼리 합친 묶음 (same-use.ts): core 에 더해 이 중 하나의 조합이 필수 */
  combos?: ConditionLine[][];
  /** 합친 묶음에서 일부 조합(of)에만 해당하는 선호 옵션 */
  comboExtras?: { of: string; extras: ConditionLine[][] }[];
  /** 합친 묶음의 비교표 줄 */
  parts?: CardSource[];
  /** 이 용도의 필수를 모두 포함하는 다른 용도 (같은 카드의 '다른 용도'). bases = 이 용도보다 베이스가 좁을 때 그 이름, equal = 필수·베이스가 같은 용도 */
  nested?: { source: CardSource; bases?: string; equal?: boolean }[];
}

/** 용도가 이만큼 많으면 비교표를 접두·접미 칸으로 나누고 필수만 보여 준다 */
const MANY_USES = 6;
/** 선호가 아니라 이 중 하나는 있어야 하는 묶음인지 */
export const picksOne = ({ rooted, extras }: CardSource) => !rooted && extras.length > 0;
/** 비교표에 쓰는 용도 이름: 여러 이름("전투링 · 민뎀링")이면 첫 이름. 용도를 안 적은 규칙은 빈칸 (사용자 2026-12-21: 용도를 모두 적을 필요는 없다) */
const shortUse = (use?: string) => use?.split(' · ')[0] ?? '';
const star = (popular?: boolean) => (popular ? '★ ' : '');

/** 같은 문장인지 비교할 글자: 띄어쓰기와 끝 마침표만 다른 것은 같은 문장 (사용자 2026-12-25: 문장이 같으면 카드에 한 번만) */
export const noteKey = (text: string) => text.replace(/\s+/g, '').replace(/\.$/, '');
/** 같은 문장은 처음 것만 */
export const uniqueNotes = (texts: string[]) => texts.filter((x, i) => texts.findIndex((y) => noteKey(y) === noteKey(x)) === i);
/** 이름만 다르고 내용이 같은 문장은 한 줄로: "파뎀: 인정" + "콜뎀: 인정" → "파뎀·콜뎀: 인정" (첫 문장 자리에) */
export function joinLabels(texts: string[]): string[] {
  const parsed = texts.map((text) => ({ text, label: /^([^:]+): (.+)$/.exec(text) }));
  const bodyOf = (x: (typeof parsed)[number]) => x.label && noteKey(x.label[2]!);
  return parsed.flatMap((x, i) => {
    if (!x.label) return [x.text];
    const same = parsed.filter((y) => bodyOf(y) === bodyOf(x));
    if (same.length === 1) return [x.text];
    if (parsed.indexOf(same[0]!) !== i) return [];
    const labels = [...new Set(same.map((y) => y.label![1]!))];
    // 이름 자체가 목록·조합("흐리기 3↑ + 2소켓")이면 어디까지가 한 이름인지 보이게 쉼표로
    return [`${labels.join(labels.some((l) => /[·,+]/.test(l)) ? ', ' : '·')}: ${x.label[2]}`];
  });
}
/** 카드 전체 메모(종류 공통)에 이미 있는 문장은 규칙·옵션 메모에서 뺀다 */
export const withoutShown = <T extends { text: string }>(notes: T[], shown: string[]): T[] => {
  const keys = new Set(shown.map(noteKey));
  return notes.filter((n) => !keys.has(noteKey(n.text)));
};

/** 메모 앞에 어느 옵션·용도 것인지. 메모에 이미 '이름: 내용' 이 있으면 ':' 를 두 번 쓰지 않고 줄표로 — '체라링 — 연쇄 번개 8%: 레벨 무관' (사용자 2026-12-28) */
const hasLabel = (text: string) => text.includes(': ');
const ownedNote = (owner: string, text: string) => `${owner}${hasLabel(text) ? ' — ' : ': '}${text}`;

/** 조건부 메모: 메모에 그 옵션 이름이 이미 있으면("레지는 파레·라레 선호") 그대로, 없으면 어느 옵션 얘기인지 앞에 ("번개 파수기 3+: 최고 재료") */
export function noteTexts({ notes, extras, rooted }: Pick<CardSource, 'notes' | 'extras' | 'rooted'>): string[] {
  const out: string[] = [];
  // 합친 묶음의 일부 조합 것: 메모에 옵션 이름이 있어도 어느 조합인지 늘 적고, 조합마다 한 항목으로
  const combos = new Map<string, string[]>();
  const has = (text: string) => out.some((x) => noteKey(x) === noteKey(text));
  const owners = new Map<string, string[]>();
  for (const { text, of, combo } of notes) {
    if (combo && of) {
      combos.set(of, [...(combos.get(of) ?? []), text]);
      continue;
    }
    // 색 이름은 후보 묶음에 이미 있다
    const n = { text, of: of && withoutColorNote(of) };
    const name = n.of?.replace(/^★ /, '').split(' + ')[0]!.replace(/\s*[\d(].*$/, '');
    if (!n.of || (name && n.text.includes(name))) {
      if (!has(n.text)) out.push(n.text);
    } else owners.set(n.text, [...(owners.get(n.text) ?? []), n.of.replace(/^★ /, '')]);
  }
  for (const [text, ofs] of owners) {
    if (has(text)) continue;
    // 고를 수 있는 옵션 전부에 해당하는 메모면 어느 옵션인지 적지 않는다
    const all = !rooted && ofs.length >= extras.length;
    // 몇 개만 빼고 모두 해당하면 빠지는 쪽을 뒤에 적는다 — '내회 외 12종: …' 은 무엇이 빠지는지 알 수 없고 줄마다 같은 말로 보인다 (사용자 2026-12-27)
    const except = rooted || ofs.length <= 3 ? [] : extras.map((g) => withoutColorNote(g.map((c) => c.text).join(' + '))).filter((x) => !ofs.includes(x));
    const few = except.length > 0 && except.length <= 3 && except.length === extras.length - ofs.length;
    const owner = ofs.length > 3 ? `${ofs[0]} 외 ${ofs.length - 1}종` : ofs.join(', ');
    out.push(all ? text : few ? `${text} (${except.join('·')} 제외)` : ownedNote(owner, text));
  }
  // 이름이 붙은 메모는 이어 쓰면 ':' 가 겹쳐서 따로 한 줄로
  const comboLines = [...combos].flatMap(([of, texts]) => {
    const plain = texts.filter((x) => !hasLabel(x));
    return [...(plain.length ? [ownedNote(of, plain.join(' / '))] : []), ...texts.filter(hasLabel).map((x) => ownedNote(of, x))];
  });
  return [...out, ...comboLines];
}

/** 라르주크로 뚫는 소켓은 이니셜(Larzuk)로 짧게 "2소켓(L)", 이름은 정확한 명칭에 (사용자 2026-12-24) */
const byLarzuk = (c: ConditionLine) => !!c.sockets && !!c.slots?.includes('larzuk');
const larzukMark = (c: ConditionLine) => (byLarzuk(c) ? '(L)' : '');
/** 비교표의 짧은 글자: 라르주크 소켓은 카드와 같이 "2소켓(L)" (사용자 2026-12-28) */
const briefOf = (c: ConditionLine) => `${c.score?.brief ?? c.text}${larzukMark(c)}`;
const fullOf = (c: ConditionLine) => (byLarzuk(c) ? `라르주크: ${c.full}` : c.full);
const gameLines = (c: ConditionLine, tone: CardLine['tone']): CardLine[] =>
  c.game.map((text) => ({ text: `${text}${larzukMark(c)}`, tone, copy: c.name, full: fullOf(c) }));

/**
 * 필수 줄. 에테와 소켓이 둘 다 필수면 게임 툴팁처럼 한 줄에: "무형 (수리 불가), 2소켓(L)" (사용자 2026-12-25).
 */
function requiredLines(core: ConditionLine[]): CardLine[] {
  const pair = [core.find((c) => c.kind === 'ethereal'), core.find((c) => c.sockets)].filter((c) => !!c);
  if (pair.length < 2) return core.flatMap((c) => gameLines(c, 'required'));
  const last = core.filter((c) => pair.includes(c)).at(-1);
  const joined: CardLine = { text: pair.flatMap((c) => gameLines(c, 'required').map((l) => l.text)).join(', '), tone: 'required', copy: pair.map((c) => c.name).join(' + '), full: pair.map(fullOf).join(' + ') };
  return core.flatMap((c) => (c === last ? [joined] : pair.includes(c) ? [] : gameLines(c, 'required')));
}

/** 카드 머리: 종류로 찾은 세트·유니크면 그 아이템 이름이 먼저, 아래에 베이스 */
export interface CardHead {
  /** 이름 위의 아이템 그림 */
  images?: ItemImage[];
  /** 그림을 에테리얼로 */
  ethereal?: boolean;
  names: { text: string; copy?: string; tone?: CardTone }[];
  /** 종류로 묶였지만 규칙이 정한 베이스만 될 때 그 이름들: 첫 이름 옆에 "(2종)", 이름은 참고 맨 앞에 나열 (사용자 2026-12-25) */
  bases?: string[];
  /** 용도 — 줄을 따로 쓰지 않고 첫 이름 옆에 (사용자 2026-12-20) */
  use?: string;
  /** 세트·유니크의 베이스 이름 */
  base?: { text: string; copy?: string };
  /** 방어구의 기본 방어력 ("방어 98~141") */
  defense?: CardLine;
  /** 요구 레벨 */
  level?: number;
  /** 업글·에테 방어력: 단계마다 한 줄 (있으면 정보 줄에는 방어력을 쓰지 않는다) */
  defenses?: CardLine[];
  /** 이름 아래 보조 ("세트: 트래그울의 화신") */
  details?: string[];
}

/**
 * 규칙 카드 (세트·유니크가 아닌 것): 그림 → 이름 → 필수·선호 표 → 일부 조합의 선호 → 다른 용도 → 방어표 → 참고 메모.
 * 가중 합계(전투링)는 붙는 자리로 나눌 수 없어 점수 풀이를 줄로 쓴다 (itemCard)
 */
export function ruleCard(src: CardSource, head: CardHead, typeNotes: string[], after: CardBlock[], options: SlotTableOptions): Card {
  if (src.core.some((c) => c.score)) return itemCard(src, head, typeNotes, after);
  const { mode } = options;
  const craft = src.core.find((c) => c.craft);
  const own = { ...src, core: src.core.filter((c) => !c.craft) };
  const names = craft ? head.names.map((x, i) => (i ? x : { ...x, text: `${craft.text} ${x.text.replace(/^크래프트 /, '')}` })) : head.names;
  // 필수·베이스가 같고 선호도 다르지 않은 용도는 이름 옆에만 (명굴 · 인내)
  const uses = (src.nested ?? []).flatMap(({ source, bases, equal }): CardUse[] => {
    const use = nestedUse(own, source, bases, mode);
    return equal && !use.preferred ? [] : [use];
  });
  const comboUses = (src.comboExtras ?? []).map(({ of, extras }): CardUse => ({ name: mode === 'en' ? of : of.replaceAll(' + ', TOGETHER).replaceAll(' 3↑', ' 3'), preferred: { label: '선호', cells: joinChoices(extras, mode).map((g) => groupLine(g, 'preferred', mode, true)) } }));
  const { bases } = head;
  const shown = noteTexts(bases ? { ...src, notes: src.notes.filter((n) => !n.text.startsWith('베이스:')) } : src);
  // 다른 용도의 메모는 어느 용도 것인지 앞에. 이 카드에 이미 있는 문장은 뺀다
  // 베이스는 필요한 옵션 앞에 이미 있다. 다른 용도 전부에 해당하면 이름을 늘어놓지 않는다
  const nested = src.nested ?? [];
  const owners = new Map<string, { text: string; uses: string[] }>();
  for (const { source } of nested)
    for (const { text } of withoutShown(noteTexts(source).map((x) => ({ text: x })), [...shown, ...typeNotes])) {
      if (text.startsWith('베이스:')) continue;
      const found = owners.get(noteKey(text)) ?? owners.set(noteKey(text), { text, uses: [] }).get(noteKey(text))!;
      found.uses.push(source.use!);
    }
  const others = [...owners.values()].map(({ text, uses: of }) => ownedNote(nested.length > 1 && of.length === nested.length ? '다른 용도' : of.join(', '), text));
  const notes = [...(bases ? [`베이스: ${bases.map((b) => b.replaceAll(' ', '\u00a0')).join(', ')}`] : []), ...shown, ...others, ...typeNotes];
  return {
    blocks: [
      ...headBlocks({ ...head, names }),
      { kind: 'slots', rows: slotTable(own, options) },
      ...(comboUses.length ? [{ kind: 'uses' as const, title: '조합별 선호', items: comboUses }] : []),
      ...(uses.length ? [{ kind: 'uses' as const, title: '다른 용도', items: uses }] : []),
      ...after,
      ...noteBlock(notes),
    ],
  };
}

/** 다른 용도 하나: 필요한 옵션은 위 표에 있는 것까지 전부. 선호는 위 카드의 선호가 모두 해당하면 더해지는 것만 */
function nestedUse(host: CardSource, { use, core, extras }: CardSource, bases: string | undefined, mode: DisplayMode): CardUse {
  const lines = core.filter((c) => !c.craft).map((c) => groupLine([c], 'required', mode));
  const texts = [...(bases ? [bases] : []), ...lines.map((l) => l.text)];
  const key = (g: ConditionLine[]) => g.map((c) => cellText(c, mode, true)).join(TOGETHER);
  const mine = extras.map(key);
  // 필수가 된 선호(뼈 영혼)는 빠져도 된다
  const all = host.extras.every((g) => mine.includes(key(g)) || contains(g, core));
  const listed = all ? extras.filter((g) => !host.extras.some((x) => key(x) === key(g))) : extras;
  return {
    name: use!,
    required: { text: texts.join(TOGETHER), tone: 'required', copy: core.map((c) => c.name).join(' + '), full: lines.map((l) => l.full).join(' + ') },
    ...(listed.length ? { preferred: { label: all && host.extras.length ? '선호 추가' : '선호', cells: joinChoices(listed, mode).map((g) => groupLine(g, 'preferred', mode, true)) } } : {}),
  };
}

/** optionsFirst = 세트·유니크 하나의 카드: 옵션이 먼저, 옵션 줄에 표시하지 못한 기준만 그 뒤에.
 * 세트·유니크 카드: 그림 → 이름 → 종류 → 필수 → 선호 → 덧붙임(방어표·고정 옵션) → 참고 메모. 옵션은 게임 문구로 한 줄씩 */
export function itemCard(src: CardSource, head: CardHead, typeNotes: string[], after: CardBlock[] = [], optionsFirst = false): Card {
  const score = src.core.find((c) => c.score)?.score;
  // 점수 풀이를 줄로 보여 주므로 같은 내용의 "계산: …" 문장은 뺀다
  // 이름 중간에서 줄이 바뀌지 않게 이름 안의 빈칸은 나뉘지 않는 빈칸으로. 이름을 나열하면 메모에 적힌 "베이스: …" 문장은 같은 말이라 뺀다 (메모 원문은 그대로)
  const { bases } = head;
  const shown = noteTexts(bases ? { ...src, notes: src.notes.filter((n) => !n.text.startsWith('베이스:')) } : src);
  const notes = [...(bases ? [`베이스: ${bases.map((b) => b.replaceAll(' ', '\u00a0')).join(', ')}`] : []), ...shown.filter((n) => !score || !n.startsWith('계산:')), ...typeNotes];
  const core = src.core.filter((c) => !c.item);
  const required: CardLine[] = [
    // 아래에 고정 옵션도 파란 줄로 나오는 세트·유니크는 어느 쪽이 내 기준인지 제목으로 구분
    ...(core.length && src.item ? [{ text: '필수', tone: 'text' as const }] : []),
    ...requiredLines(core),
    ...(score?.parts ?? []).map((text): CardLine => ({ text, tone: 'preferred' })),
  ];
  const preferred = (picksOne(src) ? [] : src.extras).flatMap((group): CardLine[] => {
      const tone = 'preferred';
      if (group.length === 1) return gameLines(group[0]!, tone).map((l) => ({ ...l, text: `${star(group[0]!.popular)}${l.text}` }));
      // 함께 있어야 하는 조합은 나누면 하나만 있어도 되는 것처럼 보여서 한 줄로
      return [{ text: star(group.some((c) => c.popular)) + group.flatMap((c) => gameLines(c, tone).map((l) => l.text)).join(' + '), tone, copy: group.map((c) => c.name).join(' + '), full: group.map(fullOf).join(' + ') }];
    });
  const criteria: CardBlock[] = [
    ...required.map(lineBlock),
    ...preferred.map(lineBlock),
    ...(picksOne(src) ? [conditionChoices(src.extras)] : []),
  ];
  // 작은 글자(세트 보너스)는 큰 글자가 모두 끝난 뒤에
  const [big, small] = [after.filter((b) => b.kind !== 'small'), after.filter((b) => b.kind === 'small')];
  return { blocks: [...headBlocks(head), ...(optionsFirst ? [...big, ...criteria] : [...criteria, ...big]), ...small, ...noteBlock(notes)] };
}

/** '다음 중 하나' 의 후보는 한 줄씩 늘어놓지 않고 은어로 이어 쓴다 (사용자 2026-12-20: 나열하면 읽기 어렵다) */
const choiceBlock = (items: CardLine[]): CardBlock => ({ kind: 'choice', title: PICK_ONE, items });

/** 규칙의 후보: 인기 조합(★)부터. 아이템 색이 바뀌는 후보는 같은 색끼리 한 줄로 ("Crystal Red: 라흡, 마흡") */
function conditionChoices(extras: ConditionLine[][]): CardBlock {
  const popular = (group: ConditionLine[]) => group.some((c) => c.popular);
  const items: CardLine[] = [];
  const groups = new Map<string, CardGroup>();
  for (const group of [...extras.filter(popular), ...extras.filter((g) => !popular(g))]) {
    // 함께 있어야 하는 옵션끼리 색이 다르면(하나만 색이 있어도) 묶지 않고 옵션마다 색 이름을 남긴다
    const color = group.every((c) => c.itemColor === group[0]!.itemColor) ? group[0]!.itemColor : undefined;
    const text = group.map((c) => c.text).join(' + ');
    const line: CardLine = {
      text: star(popular(group)) + (color ? withoutColorNote(text) : text),
      tone: 'required',
      copy: group.map((c) => c.name).join(' + '),
      full: group.map((c) => c.full).join(' + '),
    };
    if (!color) items.push(line);
    else (groups.get(color) ?? groups.set(color, { label: COLOR_LABEL[color] ?? color, items: [] }).get(color)!).items.push(line);
  }
  return { ...choiceBlock(items), ...(groups.size ? { groups: [...groups.values()] } : {}) };
}

/** 첫 줄이 딸린 설명이면 들여 쓰지 않는다 — 베이스로 찾은 카드에는 '베이스: …' 줄이 없다 */
const noteBlock = (items: string[]): CardBlock[] => (items.length ? [{ kind: 'notes', items: joinLabels(items).map((x, i) => (i ? x : subNote(x) ?? x)) }] : []);
const lineBlock = (line: CardLine): CardBlock => ({ kind: 'line', line });
type CardSpan = NonNullable<CardLine['spans']>[number];
const joinSpans = (parts: CardSpan[]): CardSpan[] => parts.map((x, i) => (i ? { ...x, text: ` · ${x.text}` } : x));
/** 대상 베이스 수 "(2종)" */
export const baseCount = (bases: string[]) => `(${bases.length}종)`;
/** 이름 (Lv · 용도) → 정보 한 줄 → 덧붙임. 정보 줄에는 베이스·방어력을 함께 쓴다 — 하나씩 줄을 쓰면 읽기 어렵다 (사용자 2026-12-24). 요구 레벨은 이름 옆에 — 정보 줄이 대개 더 길다 (사용자 2026-12-25) */
function headLines({ names, bases, use, base, level, defense, defenses = [], details = [] }: CardHead): CardLine[] {
  const info = joinSpans([
    ...(base ? [{ text: base.text, tone: 'hint' as const }] : []),
    ...(defense ? [{ text: defense.text, tone: defense.tone }] : []),
  ]);
  const text = info.map((x) => x.text).join('');
  return [
    ...names.map((x, i): CardLine => {
      const line: CardLine = { tone: 'name', ...x };
      const after = i ? [] : [...(level === undefined ? [] : [{ text: ` Lv${level}`, tone: 'hint' as const }]), ...(bases ? [{ text: ` ${baseCount(bases)}`, tone: 'hint' as const }] : []), ...(use ? [{ text: ` · ${use}`, tone: 'text' as const }] : [])];
      return after.length ? { ...line, text: x.text + after.map((a) => a.text).join(''), spans: [{ text: x.text, tone: line.tone }, ...after] } : line;
    }),
    ...(info.length ? [{ text, tone: info[0]!.tone, ...(base?.copy ? { copy: base.copy } : {}), ...(defense?.full ? { full: defense.full } : {}), ...(info.length > 1 ? { spans: info } : {}) }] : []),
    ...defenses,
    ...details.map((x): CardLine => ({ text: x, tone: 'hint' })),
  ];
}
/** 그림이 있으면 이름·정보 줄을 그 오른쪽에 */
function headBlocks(head: CardHead): CardBlock[] {
  const lines = headLines(head);
  return head.images?.length ? [{ kind: 'image', images: head.images, ...(head.ethereal ? { ethereal: true as const } : {}), beside: lines }] : lines.map(lineBlock);
}
const tagItems = (r: Row, tone: CardTone): CardLine[] => (r.tags ?? []).map((x) => ({ text: x.text, tone, ...(x.copy ? { copy: x.copy } : {}), ...(x.full ? { full: x.full } : {}) }));

/** 게임 툴팁 줄 → 파란 옵션 줄. 굴림 수치·앞에 붙인 말(룬의 "무기: ", tone 'plain')은 흰색. brief = 은어가 있으면 은어로 (정확한 문구는 full) */
function optionLine(r: Row, brief = false): CardLine {
  const short = brief ? r.brief : undefined;
  const source = short ?? r.spans;
  const white = (x: Span) => x.tone === 'variable' || x.tone === 'plain';
  const base = source?.some(white) || r.marks ? (source ?? [{ text: r.text }]).map((x) => ({ text: x.text, tone: white(x) ? ('text' as const) : ('required' as const) })) : undefined;
  const spans = base && r.marks ? [...base, ...r.marks.map((m) => ({ text: ` ${m.text}`, tone: m.preferred ? ('preferred' as const) : ('name' as const) }))] : base;
  const full = short ? [r.text, ...(r.full ? [r.full] : [])].join(' · ') : r.full;
  const text = `${short ? short.map((x) => x.text).join('') : r.text}${(r.marks ?? []).map((m) => ` ${m.text}`).join('')}`;
  return { text, tone: 'required', ...(r.copy ? { copy: r.copy } : {}), ...(full ? { full } : {}), ...(spans ? { spans } : {}) };
}
const optionBlock = (r: Row): CardBlock => (r.children?.length ? choiceBlock(r.children.map((c) => optionLine(c, true))) : lineBlock(optionLine(r)));

/** 상세 섹션 → 카드 조각 (룬워드·룬·조합법, 세트·유니크의 고정 옵션, 최종 방어표) */
export function sectionBlocks(sections: Section[]): CardBlock[] {
  const bonuses = sections.filter((s) => s.role === 'setBonus');
  return sections.flatMap((s): CardBlock[] => {
    const heading: CardBlock[] = s.title ? [lineBlock({ text: s.title, tone: 'text' }), ...(s.note ? [lineBlock({ text: s.note, tone: 'hint' })] : [])] : [];
    switch (s.role) {
      case 'name':
        return s.rows.map((r) => lineBlock({ text: r.value ?? r.text, tone: nameTone(r.tone?.replace('quality.', '') ?? ''), ...(r.copy ? { copy: r.copy } : {}) }));
      case 'runes':
        return s.rows.map((r) => ({ kind: 'flow', sep: ' ', items: tagItems(r, 'name') }));
      case 'sockets':
        return s.rows.map((r) => ({ kind: 'flow', sep: ' · ', items: tagItems(r, 'text') }));
      case 'materials':
        return s.rows.flatMap((r, i): CardBlock[] => [lineBlock({ text: r.text, tone: 'hint' }), { kind: 'flow', sep: i ? ', ' : ' + ', items: tagItems(r, i ? 'preferred' : 'text') }]);
      case 'set':
        return s.rows.map((r) => lineBlock({ text: `${s.title}: ${r.text}`, tone: 'hint' }));
      case 'fixed':
      case 'options':
        // 제목 없는 옵션(룬워드)은 위와 간격만
        return [...(s.title ? heading : [{ kind: 'gap' as const }]), ...s.rows.map(optionBlock)];
      case 'setBonus':
        // 이 아이템 것과 세트 전체 것을 한 묶음으로 (첫 섹션에서 모두)
        return s === bonuses[0] ? [{ kind: 'small', rows: bonuses.flatMap(bonusRows) }] : [];
      case 'defense':
        return [...heading, { kind: 'table', rows: s.rows.map((r) => [r.text, r.value ?? ''].map((text): CardLine => ({ text, tone: r.tone === 'muted' ? 'preferred' : 'required' }))) }];
      case 'bases':
        // 뼈대 규칙이 없으면 아무것도 안 보여 준다 (들어가는 종류·소켓 수는 위에 이미 있다)
        if (!s.rows.length) return [];
        // 조건이 같은 베이스들 → 필수(규칙마다 한 줄, 고를 후보는 '다음 중 하나')
        return [
          ...heading,
          ...s.rows.flatMap((r): CardBlock[] => [
            { kind: 'flow', items: tagItems(r, 'text') },
            ...(r.children ?? []).flatMap((c): CardBlock[] => [
              lineBlock({ text: `${c.value ?? ''}${c.aside ? ` (${c.aside})` : ''}`, tone: 'required', ...(c.full ? { full: c.full } : {}) }),
              ...(c.tags?.length ? [choiceBlock(tagItems(c, 'required'))] : []),
            ]),
          ]),
        ];
      default: // 참고 메모
        return noteBlock(s.rows.flatMap((r) => [r, ...(r.children ?? [])]).map((r) => r.text));
    }
  });
}

/** 세트 보너스 섹션 → 제목 + 착용 개수마다 한 줄 (inline 이면 모두 이어서) */
function bonusRows(s: Section): { items: CardLine[]; sep?: string }[] {
  const join = (list: (string | undefined)[], sep: string) => list.filter(Boolean).join(sep);
  const title = { items: [{ text: s.title ?? '', tone: 'text' as const }] };
  if (s.look !== 'inline')
    return [title, ...s.rows.map((r) => ({ items: (r.children ?? []).map((c, i): CardLine => ({ text: i ? c.text : `${r.text}: ${c.text}`, tone: 'set', ...(c.copy ? { copy: c.copy } : {}), ...(c.full ? { full: c.full } : {}) })) }))];
  const items = s.rows.map(({ text, children = [] }): CardLine => {
    const [copy, full] = [join(children.map((c) => c.copy), ' + '), join(children.map((c) => c.full), ', ')];
    return { text: `${text}: ${join(children.map((c) => c.text), ', ')}`, tone: 'set', ...(copy ? { copy } : {}), ...(full ? { full } : {}) };
  });
  return [title, { items, sep: ' · ' }];
}

/** 보여 줄 기준이 없는 묶음의 카드: 그림 → 이름 → 이유(있으면) → 세트·고정 옵션 → 참고 */
export const emptyCard = (head: CardHead, reason: string[], sections: Section[]): Card => ({
  blocks: [...headBlocks(head), ...reason.map((text) => lineBlock({ text, tone: 'text' })), ...sectionBlocks(sections)],
});

/**
 * 공통 선호: 선호 옵션이 있는 용도 전부에 나오는 옵션이 하나라도 있을 때만, 절반 이상의 용도에 나오는 것들.
 * 한 용도에만 있는 선호는 그 용도의 카드에서 본다. 공통이 없으면(매직 클러) 빈 목록
 */
export function commonPreferred(sources: CardSource[]): ConditionLine[] {
  const lists = sources.filter((s) => s.rooted && s.extras.length).map((s) => s.extras.filter((g) => g.length === 1).map((g) => g[0]!));
  if (lists.length < 2) return [];
  const counts = new Map<string, { line: ConditionLine; n: number }>();
  for (const list of lists) for (const line of list) counts.set(line.text, { line: counts.get(line.text)?.line ?? line, n: (counts.get(line.text)?.n ?? 0) + 1 });
  const all = [...counts.values()];
  return all.some((x) => x.n === lists.length) ? all.filter((x) => x.n > 1 && x.n * 2 >= lists.length).map((x) => x.line) : [];
}

const COLUMNS: { title: string; slots: ConditionSlot[] }[] = [
  { title: '접두', slots: ['prefix'] },
  { title: '접미', slots: ['suffix'] },
  { title: '스태프', slots: ['staff'] },
];

const NO_PREFIX = '접두 없음';
/** 접두만으로 되는 용도의 나머지 칸 */
const NO_PREFIX_ONLY = '(접두만)';
/**
 * 전체 비교: 용도별 필수 표 + 공통 선호 한 번.
 * 매직처럼 접두·접미가 정해진 등급에서 접두가 용도마다 다르면 접두별 묶음(조건 → 용도): 접두를 묶음 제목으로 한 번만 쓰고
 * 그 아래 나머지 조건과 용도를 쓴다 — 표의 접두 칸은 같은 접두가 줄마다 반복돼 읽기 어렵다 (사용자 2026-12-24)
 * 표기는 용도 카드와 같다: 짧은 이름, 옵션 사이는 기호 없이 간격으로만 (사용자 2026-12-28, slot-table.ts)
 */
export function compareCard(uses: CardSource[], title: string, bySlot: boolean, tone: CardTone, mode: DisplayMode, defense?: CardLine): Card {
  const brief = (c: ConditionLine, nameOnly = false) => c.score?.brief ?? cellText(c, mode, nameOnly);
  const spaced = (cs: ConditionLine[]) => cs.map((c) => brief(c)).join(SPACED);
  // 같은 용도끼리 합친 묶음은 조합마다 한 줄
  const sources = uses.flatMap((s) => s.parts ?? [s]);
  const many = sources.length >= MANY_USES;
  // 세트·유니크는 용도 대신 아이템 이름
  const nameOf = (s: CardSource) => s.item ?? shortUse(s.use);
  // 이름이 있으면 이름 뒤에, 없으면(빈칸) 마지막 조건 뒤에 * (다른 옵션 하나가 더 필요)
  const useCell = (s: CardSource): CardLine => ({ text: `${nameOf(s)}${picksOne(s) && nameOf(s) ? ' *' : ''}`, tone: 'text' });
  const cell = (cs: ConditionLine[], text = spaced(cs)): CardLine => ({ text, tone: 'required', ...(cs.length ? { copy: cs.map((c) => c.name).join(' + '), full: cs.map(fullOf).join(' + ') } : {}) });
  const starLast = (s: CardSource, cells: CardLine[]): CardLine[] => {
    if (!picksOne(s) || nameOf(s)) return cells;
    const i = cells.map((c) => !!c.text).lastIndexOf(true);
    return i < 0 ? cells : cells.map((c, j) => (j === i ? { ...c, text: `${c.text} *` } : c));
  };

  let head: string[] | undefined;
  let rows: CardLine[][];
  const isPrefix = (c: ConditionLine) => c.slots?.length === 1 && c.slots[0] === 'prefix' && !c.sockets;
  const prefixOf = (s: CardSource) => s.core.filter(isPrefix).flatMap((c) => (c.alts ?? [c]).map((x) => brief(x))).join(SPACED);
  const prefixes = [...new Set(sources.map(prefixOf))];
  // 접두 하나를 여러 용도가 함께 쓸 때만 (묶어도 줄지 않으면 — 매직 주얼처럼 접두 하나가 곧 용도면 — 원래 표)
  const shared = prefixes.some((x) => x && sources.filter((s) => prefixOf(s) === x).length > 1);
  if (bySlot && prefixes.length > 1 && shared) {
    // 접두별 묶음: 제목 줄(접두) → 나머지 조건 | 용도. 묶음 사이는 빈 줄. 한 표로 그려 칸이 묶음끼리 맞는다
    rows = prefixes.flatMap((prefix, i): CardLine[][] => [
      ...(i ? [[{ text: '', tone: 'text' as const }]] : []),
      [{ ...cell(sources.find((s) => prefixOf(s) === prefix)!.core.filter(isPrefix), prefix || NO_PREFIX), tone: 'text' }],
      ...sources
        .filter((s) => prefixOf(s) === prefix)
        .map((s) => {
          const rest = s.core.filter((c) => !c.item && !isPrefix(c));
          const text = `${spaced(rest) || NO_PREFIX_ONLY}${picksOne(s) ? ' *' : ''}`;
          return [{ ...cell(rest, text) }, { text: nameOf(s), tone: 'text' as const }];
        }),
    ]);
  } else if (many && bySlot && sources.some(nameOf)) {
    const columnOf = (c: ConditionLine) => (c.sockets ? '소켓' : COLUMNS.find((x) => c.slots?.length === 1 && x.slots.includes(c.slots[0]!))?.title ?? '그 외');
    const used = [...COLUMNS.map((x) => x.title), '그 외', '소켓'].filter((x) => sources.some((s) => s.core.some((c) => columnOf(c) === x)));
    head = ['용도', ...used];
    rows = sources.map((s) => [
      useCell(s),
      ...starLast(
        s,
        used.map((x) => {
          const cs = s.core.filter((c) => columnOf(c) === x);
          return x === '소켓' ? cell(cs, cs.map((c) => `${c.sockets}${larzukMark(c)}`).join(', ')) : cell(cs);
        }),
      ),
    ]);
  } else if (sources.some((s) => s.item || s.use)) 
    rows = uses.flatMap((u) =>
      (u.parts ?? [u]).map((s, i) => {
        const cells = starLast(s, s.core.filter((c) => !c.item).map((c) => cell([c])));
        // 합친 묶음의 둘째 줄부터는 용도와 공통 조건(앞쪽 칸)을 비운다. 공통 조건이 없으면 용도를 안 적은 규칙처럼 보여서 용도를 다시 쓴다
        const same = i ? u.core.length : 0;
        return [same ? cell([]) : useCell(s), ...cells.map((c, j) => (j < same ? cell([]) : c))];
      }),
    );
  // 이름 있는 용도가 하나도 없으면(매직 주얼) 이름 칸을 두지 않는다
  else rows = sources.map((s) => starLast(s, s.core.map((c) => cell([c]))));

  const common = many && bySlot ? [] : joinChoices(commonPreferred(sources).map((c) => [c]), mode).flat();
  return {
    blocks: [
      { kind: 'line', line: { text: title, tone } },
      ...(defense ? [lineBlock(defense)] : []),
      { kind: 'table', ...(head ? { head } : {}), rows },
      ...(common.length ? [{ kind: 'line' as const, line: { text: '공통 선호', tone: 'text' as const } }, { kind: 'flow' as const, sep: SPACED, items: common.map((c): CardLine => ({ text: brief(c, true), tone: 'preferred', copy: c.name, full: fullOf(c) })) }] : []),
      ...(sources.some(picksOne) ? [{ kind: 'line' as const, line: { text: '* 다른 옵션 하나가 더 필요', tone: 'hint' as const } }] : []),
    ],
  };
}

/** 카드에서 복사할 수 있는 이름들 (나온 순서, 중복 없이) — 본문을 클릭할 수 없는 플러그인의 동작 메뉴용 */
export function cardCopies(card: Card): { text: string; copy: string }[] {
  const lines = card.blocks.flatMap((b): CardLine[] => (b.kind === 'line' ? [b.line] : b.kind === 'slots' ? b.rows.flatMap((r) => [...(r.heads ?? []), ...[...r.required, ...r.preferred].flatMap((l) => l.cells)]) : b.kind === 'uses' ? b.items.flatMap((u) => u.preferred?.cells ?? []) : b.kind === 'image' ? (b.beside ?? []) : b.kind === 'small' ? b.rows.flatMap((r) => r.items) : b.kind === 'flow' ? b.items : b.kind === 'choice' ? [...b.items, ...(b.lines ?? []), ...(b.groups ?? []).flatMap((g) => g.items)] : b.kind === 'table' ? b.rows.flat() : []));
  const seen = new Set<string>();
  return lines.flatMap((l) => (l.copy && !seen.has(l.copy) && seen.add(l.copy) ? [{ text: l.text, copy: l.copy }] : []));
}
