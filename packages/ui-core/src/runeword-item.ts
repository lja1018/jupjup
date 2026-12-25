import { type ConditionLine, type RunewordBase, type RunewordView } from './format';
import type { Action, ResultItem, Row, Section, Tag } from './layout';
import { tooltipRow } from './tooltip';

/** 뼈대를 등급까지 통틀어 조건이 같은 베이스끼리 묶는다 (사용자 2026-12-24: 베이스마다 쓰면 같은 조건이 되풀이된다). members = 등급마다 하나 */
function sameBases(bases: RunewordBase[], asideOf: (use?: string) => string | undefined): { items: string[]; members: RunewordBase[] }[] {
  const byItem = new Map<string, RunewordBase[]>();
  for (const b of bases) byItem.set(b.item, [...(byItem.get(b.item) ?? []), b]);
  const groups = new Map<string, { items: string[]; members: RunewordBase[] }>();
  for (const [item, members] of byItem) {
    // 화면에 보이는 글자가 모두 같을 때만
    const texts = (cs: ConditionLine[]) => cs.map((c) => [c.text, c.full]);
    const key = JSON.stringify(members.map(({ quality, rules }) => [quality, rules.map((r) => [texts(r.core), r.picks.map(texts), asideOf(r.use)])]));
    const g = groups.get(key) ?? groups.set(key, { items: [], members }).get(key)!;
    g.items.push(...item.split('/'));
  }
  return [...groups.values()];
}

/** 룬워드 하나: 룬·소켓·종류·추가 패치·옵션·뼈대 */
export function runewordItem(v: RunewordView, sockets: string, links: Action[]): ResultItem {
  const runes = v.runes.join(' ');
  /** 이 룬워드 이름이 아닌 용도만 덧붙인다 ("고뇌") */
  const asideOf = (use?: string) => (use && !use.includes(v.name) ? use : undefined);
  const detail: Section[] = [
    { role: 'name', rows: [{ text: '룬워드', value: v.name, copy: v.copyName, tone: 'quality.unique' }] },
    { role: 'runes', rows: [{ text: '룬', tags: v.runes.map((text, i) => ({ text, tone: 'rune', copy: v.runeNames[i]! })) }] },
    {
      role: 'sockets',
      rows: [
        {
          text: '소켓 · 종류',
          tags: [
            { text: sockets, tone: 'socket' },
            ...v.types.map((text): Tag => ({ text, tone: 'itemType' })),
            ...v.excluded.map((x): Tag => ({ text: `${x} 제외`, tone: 'muted' })),
          ],
        },
      ],
    },
    // 제목 줄 없이 간격만 (사용자 2026-12-24)
    { role: 'options', look: 'tooltip', rows: v.options.map(tooltipRow) },
    {
      role: 'bases',
      title: '뼈대',
      // 조건이 같은 베이스끼리 필수만 (규칙마다 한 줄 "상급 증뎀 15 + 5소켓", 고를 후보가 있으면 그 아래). 선호·메모는 그 베이스를 찾았을 때의 아이템 카드에서 (사용자 2026-12-24)
      rows: sameBases(v.bases, asideOf).map(({ items, members }): Row => {
        const tag = (cs: ConditionLine[]): Tag => ({ text: cs.map((c) => c.text).join(' + '), full: cs.map((c) => c.full).join(' + '), copy: cs.map((c) => c.name).join(' + '), tone: 'slot.all' });
        return {
          text: items.join(', '),
          tags: items.map((text): Tag => ({ text, tone: 'plain' })),
          children: members.flatMap((b) =>
            b.rules.map((r): Row => ({
              text: '필수',
              value: [b.quality, r.core.map((c) => c.text).join(' + ') || '조건 없음'].filter(Boolean).join(' '),
              full: r.core.map((c) => c.full).join(' + '),
              ...(asideOf(r.use) ? { aside: r.use! } : {}),
              ...(r.picks.length ? { tags: r.picks.map(tag) } : {}),
            })),
          ),
        };
      }),
      empty: `${v.types.join('·')}${v.excluded.length ? `(${v.excluded.join('·')} 제외)` : ''} ${v.sockets}소켓이면 가능`,
    },
  ];
  return {
    key: v.key, // 언어를 바꿔도 같은 줄 (목록 선택 위치 유지)
    title: v.name,
    tooltip: `${v.name} — ${runes}`,
    accessories: [{ text: `${v.sockets}솟`, full: runes, tone: 'muted' }],
    detail,
    actions: [{ id: 'copy', label: '룬 순서 복사', payload: runes }, ...links],
  };
}
