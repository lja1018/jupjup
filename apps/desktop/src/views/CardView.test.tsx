import { parseRuleFiles, type TypeNote } from '@jupjup/core';
import { appraiseScreen, cardCopies } from '@jupjup/ui-core';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import notes from '../../../../packages/rules/notes.json';
import { catalog } from '../data';
import { RULE_FILES } from '../store/bundledRules';
import { CardView } from './CardView';

const rules = parseRuleFiles(RULE_FILES);

it.each(['매직 모너크', '죽숨', '유니크 장갑', '블러드 벨트', '벡스'])('%s: 모든 카드가 그려지고, 복사할 이름은 누를 수 있다', (query) => {
  const { groups } = appraiseScreen(catalog, { query, rules, notes: notes as TypeNote[], mode: 'ko' });
  const items = groups.flatMap((g) => g.items.map((x) => ({ card: x.card!, actions: [...x.actions, ...g.actions] })));
  expect(items.length).toBeGreaterThan(0);
  for (const { card, actions } of items) {
    const html = renderToStaticMarkup(<CardView card={card} hint="안내" actions={actions} />);
    expect(html).toContain('안내');
    expect(html.split('role="button"').length - 1).toBeGreaterThanOrEqual(cardCopies(card).length);
    for (const a of actions) if (a.id === 'open') expect(html).toContain(a.label);
  }
});
