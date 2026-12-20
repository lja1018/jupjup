import type { ItemBaseRecord, UniqueItemRecord } from '@jupjup/data';
import type { ImageTint } from './image-tint';
import type { Catalog } from './catalog';

/** 아이템 그림 하나. 실제 파일은 packages/data/images/<id>.png — 없을 수도 있다 (앱은 글자만으로 그린다) */
export interface ItemImage {
  id: string;
  /** 인벤토리 칸 수 */
  w: number;
  h: number;
  /** 입힐 색. 그릴 때 tintPng() 로 */
  tint?: ImageTint;
}

/** 종류로 찾아도 그림이 정해지는 것 (베이스가 하나뿐인 종류). 다른 종류는 베이스마다 그림이 달라 보여 주지 않는다 */
const TYPE_BASE: Record<string, string> = { ring: 'rin', amul: 'amu', scha: 'cm1', mcha: 'cm2', lcha: 'cm3', jewl: 'jew' };

/** 모습이 여러 가지면(반지·목걸이·부적·주얼) 모두, 그림이 없으면 빈 목록. color = 색 코드, 베이스의 분류(InvTrans)에 따라 안 입힐 수도 있다 */
function images(catalog: Catalog, id: string | undefined, base: ItemBaseRecord | undefined, color?: string): ItemImage[] {
  const data = catalog.data.itemImages;
  if (!data || id === undefined) return [];
  const { ranges, colors, rangeOverrides, colorOverrides } = data.coloring;
  const classRange = ranges[base?.invTrans ?? 0];
  const tintOf = (image: string): ImageTint | undefined => {
    const transform = color && (colorOverrides[image]?.[color] ?? colors[color]);
    return classRange && transform ? { key: `${color}${base!.invTrans}`, range: rangeOverrides[image] ?? classRange, ...transform } : undefined;
  };
  return (data.variants[id] ?? [id]).flatMap((x): ItemImage[] => {
    const cells = data.images[x];
    const tint = tintOf(x);
    return cells ? [{ id: x, ...cells, ...(tint ? { tint } : {}) }] : [];
  });
}

/** 세트·유니크의 전용 그림 (없으면 베이스 그림), 게임처럼 색을 입혀서 */
export const uniqueImages = (catalog: Catalog, u: UniqueItemRecord) => images(catalog, catalog.data.itemImages?.uniques[u.id], catalog.base(u.baseCode), u.invColor);
/** color = 접사가 입히는 색 (requiredAffixColor()) */
export const baseImages = (catalog: Catalog, code: ItemBaseRecord['code'], color?: string) => images(catalog, catalog.data.itemImages?.bases[code], catalog.base(code), color);
export const typeImages = (catalog: Catalog, typeCode: string, color?: string) => (Object.hasOwn(TYPE_BASE, typeCode) ? baseImages(catalog, TYPE_BASE[typeCode]!, color) : []);
