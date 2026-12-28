import { Action, ActionPanel, environment, Icon } from '@raycast/api';
import { tintPng, type ItemImage } from '@jupjup/core';
import { cardCopies, withoutAffixNames, type Card } from '@jupjup/ui-core';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Font } from 'opentype.js';
import { cardSvg, readFont, svgDataUri } from './card-svg';

/** 상세 칸 본문 폭 (Raycast 2.18 기본 창에서 잰 값). 칸이 더 좁으면 Raycast 가 줄여서 보여 준다 */
const WIDTH = 432;
export const COMPARE_HINT = '목록에서 골라 자세히 보기';

/** scripts/gen-build.mjs 가 packages/ui-core/fonts 의 원본을 assets 로 복사한다 */
let font: Font | undefined;
const cardFont = () => (font ??= readFont(readFileSync(join(environment.assetsPath, 'Maplestory OTF Light.otf'))));

/** 아이템 그림 (packages/data/images 를 빌드할 때 assets 로 복사). 파일이 없으면 글자만 */
function imageUri({ id, tint }: ItemImage): string | undefined {
  try {
    const file = readFileSync(join(environment.assetsPath, 'items', `${id}.png`));
    return `data:image/png;base64,${Buffer.from(tint ? tintPng(file, tint) : file).toString('base64')}`;
  } catch {
    return undefined;
  }
}

const drawn = new WeakMap<Card, string>();
const bare = new WeakMap<Card, Card>();
/** 접사 이름을 숨긴 카드 (⌘N). 같은 카드는 한 번만 만든다 — 그림도 다시 쓰게 */
function withoutNames(card: Card): Card {
  const done = bare.get(card) ?? withoutAffixNames(card);
  bare.set(card, done);
  return done;
}

/** 카드 → 상세 마크다운 (이미지 한 장). 같은 카드는 한 번만 그린다 */
export function cardMarkdown(shown: Card, hint?: string, affixNames = true): string {
  const card = affixNames ? shown : withoutNames(shown);
  const done = drawn.get(card);
  if (done) return done;
  const md = `![](${svgDataUri(cardSvg(cardFont(), card, WIDTH, hint, imageUri).svg)})`;
  drawn.set(card, md);
  return md;
}

/** 이미지 안은 누를 수 없어서, 태그를 눌러 하던 이름 복사를 동작 메뉴로 */
export function CopyNames({ card, onCopy }: { card: Card; onCopy: (copy: string, full: string) => void }) {
  const names = cardCopies(card);
  if (!names.length) return null;
  return (
    <ActionPanel.Submenu title="이름 복사" icon={Icon.Clipboard} shortcut={{ macOS: { modifiers: ['cmd', 'shift'], key: 'c' }, Windows: { modifiers: ['ctrl', 'shift'], key: 'c' } }}>
      {names.map((x) => (
        <Action key={x.copy} title={x.copy} onAction={() => onCopy(x.copy, x.text)} />
      ))}
    </ActionPanel.Submenu>
  );
}
