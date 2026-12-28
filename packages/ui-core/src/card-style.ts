import type { ItemImage } from '@jupjup/core';
import type { CardTone } from './layout';

/** 카드 글자 색 (사용자 2026-12-20 확정). 게임처럼 늘 검은 상자 위에 그려서 밝은 테마용 색은 없다 */
export const CARD_COLOR: Record<CardTone, string> = {
  name: '#ffff80',
  magic: '#7171ff',
  crafted: '#ffa800',
  unique: '#c7b377',
  set: '#00ff00',
  required: '#7171ff',
  preferred: '#9a9a9a',
  text: '#ffffff',
  hint: '#b4b4b4',
};

/** 등급 → 이름 색 (게임과 같게: 매직 파랑, 레어 노랑, 노멀·상급 흰색. 사용자 2026-12-20) */
const NAME_TONE: Record<string, CardTone> = { normal: 'text', superior: 'text', magic: 'magic', rare: 'name', crafted: 'crafted', set: 'set', unique: 'unique' };
export const nameTone = (quality: string): CardTone => NAME_TONE[quality] ?? 'name';

/** 아이템 색(transformcolor 코드) → 색 이름 앞의 견본. 이름을 알아보기 위한 대략의 색이고 게임 속 색과 똑같지는 않다 (사용자 2026-12-28) */
export const ITEM_COLOR: Record<string, string> = {
  whit: '#e6e6e6', lgry: '#a8a8a8', dgry: '#5a5a5a', blac: '#1c1c1c',
  lblu: '#8fb8ea', dblu: '#2a3a9c', cblu: '#4a78f0',
  lred: '#e08a8a', dred: '#8e1c1c', cred: '#e0525a',
  lgrn: '#8fd08f', dgrn: '#1f6b2c', cgrn: '#35c05a',
  lyel: '#ece58a', dyel: '#b3a01c', lgld: '#d9c27a', dgld: '#9a7428',
  lpur: '#c39ae0', dpur: '#5e2a8c', oran: '#e08a2a', bwht: '#ffffff',
};

/** 카드 그림: 한 칸 크기, 가장 높을 때의 높이 (이름·옵션이 화면 아래로 밀리지 않게) */
const IMAGE_SIZE = { cell: 49, max: 96 };
/** 에테리얼 그림의 불투명도 (게임 globaldatahd.json 의 etherealIconTransparency) */
export const ETHEREAL_OPACITY = 0.5;
/** 모습이 여러 가지일 때 그림 사이 */
export const IMAGE_GAP = 6;
/** 카드에 그릴 크기. 파일은 이 높이의 2배까지 들어 있다 (packages/data/scripts/build-images.ts) */
export function imageSize({ w, h }: ItemImage): { width: number; height: number } {
  const cell = Math.min(IMAGE_SIZE.cell, IMAGE_SIZE.max / h);
  return { width: Math.round(w * cell), height: Math.round(h * cell) };
}

/** 아이템 그림 저작권 안내 (글꼴 안내 옆에) */
export const IMAGE_NOTICE = '아이템 그림의 저작권은 Blizzard Entertainment 에 있고, 이 앱은 Blizzard Entertainment 와 관련이 없습니다.';

/** 메이플스토리 서체 저작권 안내 (https://maplestory.nexon.com/Media/Font 원문). 글꼴을 함께 배포하는 조건이라 앱 안에서 볼 수 있게 한다 */
export const FONT_NOTICE = {
  title: '이 앱에는 메이플스토리가 제공한 메이플스토리 서체가 적용되어 있습니다.',
  body: [
    '메이플스토리 서체의 지적 재산권을 포함한 모든 권리는 ㈜넥슨코리아에 있습니다.',
    '메이플스토리 서체는 개인 및 기업 사용자를 포함한 모든 사용자에게 무료로 제공되며 자유롭게 사용 및 배포하실 수 있습니다.',
    '단, 임의로 수정, 편집 등을 할 수 없으며 배포되는 형태 그대로 사용해야 합니다.',
    '글꼴 자체를 유료로 판매하는 것은 금지되며, 메이플스토리 서체의 본 저작권 안내를 포함해서 다른 소프트웨어와 번들하거나 임베디드 폰트로 사용하실 수 있습니다.',
  ],
} as const;
