import type { ItemBaseRecord, ItemImagesRecord, UniqueItemRecord } from '../schema.ts';
import type { TransformContext } from './context.ts';
import { transformColoring } from './item-coloring.ts';

/** hd/items/*.json (연결표) + hd/ui/items 의 그림 크기 */
export interface RawItemImages {
  /** 베이스 코드 → asset */
  items: string;
  /** 영문 이름 → normal·uber·ultra */
  uniques: string;
  sets: string;
  /** '<weapon|armor|misc>/<asset>' → 그림 크기(px) */
  sprites: Record<string, { width: number; height: number }>;
  /** layouts/globaldatahd.json — 색 값 */
  layout: string;
}

/** 큰 그림(.sprite)의 인벤토리 한 칸 */
export const SPRITE_CELL = 98;

/** 무기·방어구 외에 카드가 나오는 베이스 (목걸이·반지·부적·주얼) */
const MISC_BASES = new Set(['amu', 'rin', 'cm1', 'cm2', 'cm3', 'jew']);

const TIER_KEY = { normal: 'normal', exceptional: 'uber', elite: 'ultra' } as const;
type UniqueAssets = Record<(typeof TIER_KEY)[keyof typeof TIER_KEY], string>;

/** 연결표는 한 항목짜리 객체의 배열 */
const table = <T>(text: string): Map<string, T> => new Map((JSON.parse(text) as Record<string, T>[]).flatMap((x) => Object.entries(x)));
/** 이름의 기호·띄어쓰기는 연결표마다 달라서 ("McAuley's" = mc_auleys) 글자만 비교한다 */
const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** 그림 id = 커밋하는 파일 이름. 'armor/helmet/cap_hat' → 'armor-helmet-cap_hat' */
export const imageId = (path: string) => path.replaceAll('/', '-');

/** 카드에 쓰는 베이스·세트·유니크 → 그림. 전용 그림을 못 찾은 세트·유니크는 베이스 그림 */
export function transformItemImages(raw: RawItemImages, bases: ItemBaseRecord[], uniques: UniqueItemRecord[], ctx: TransformContext): ItemImagesRecord {
  const items = table<{ asset: string }>(raw.items);
  const names = {
    unique: new Map([...table<UniqueAssets>(raw.uniques)].map(([k, v]) => [letters(k), v])),
    set: new Map([...table<UniqueAssets>(raw.sets)].map(([k, v]) => [letters(k), v])),
  };
  const out: ItemImagesRecord = { images: {}, variants: {}, bases: {}, uniques: {}, coloring: { ranges: {}, colors: {}, rangeOverrides: {}, colorOverrides: {} } };

  /** 모습이 무작위인 종류의 대표 그림. 독사의 목걸이처럼 번호 그림이 모두 같은 것은 넣지 않는다 */
  const varied = new Set([...MISC_BASES].map((code) => `misc/${items.get(code)?.asset}`));
  const add = (path: string): string => {
    const { width, height } = raw.sprites[path]!;
    const id = imageId(path);
    out.images[id] = { w: width / SPRITE_CELL, h: height / SPRITE_CELL };
    return id;
  };
  /**
   * 있는 그림이면 목록에 넣고 id 를 준다. asset 이 '../misc/…' 로 다른 폴더를 가리키기도 한다.
   * 모습이 무작위인 종류(ItemTypes 의 VarInvGfx)는 같은 이름 + 번호(ring1~5)가 실제 모습이고, 번호 없는 것은 쓰이지 않는
   * 대표 그림이다 (주얼의 대표는 최상급 다이아몬드) → 번호 그림만 담는다
   */
  const use = (category: string, asset: string): string | undefined => {
    const path = asset.startsWith('../') ? asset.slice(3) : `${category}/${asset}`;
    const numbered: string[] = [];
    while (varied.has(path) && raw.sprites[`${path}${numbered.length + 1}`]) numbered.push(`${path}${numbered.length + 1}`);
    if (numbered.length) {
      const id = imageId(path);
      out.variants[id] ??= numbered.map(add);
      return id;
    }
    return raw.sprites[path] && add(path);
  };

  const baseImage = (b: ItemBaseRecord): string | undefined => {
    const asset = items.get(b.code)?.asset;
    return asset === undefined ? undefined : use(b.category, asset);
  };
  for (const b of bases) {
    // 퀘스트 아이템·투척 물약은 감정 대상이 아니라 카드가 없다
    if (!b.spawnable || b.quest || b.type === 'tpot' || (b.category === 'misc' && !MISC_BASES.has(b.code))) continue;
    const id = baseImage(b);
    if (id) out.bases[b.code] = id;
    else ctx.warn(`itemImages: 베이스 ${b.code}(${b.name.en}) 의 그림 없음`);
  }
  const byCode = new Map(bases.map((b) => [b.code, b]));
  for (const u of uniques) {
    const base = byCode.get(u.baseCode);
    if (!u.spawnable || !base) continue;
    const own = names[u.kind].get(letters(u.key));
    const id = (own && use(base.category, own[TIER_KEY[base.tier ?? 'normal']])) ?? baseImage(base);
    if (id) out.uniques[u.id] = id;
    else ctx.warn(`itemImages: ${u.id}(${u.key}) 의 그림 없음`);
  }
  out.coloring = transformColoring(raw.layout, (id) => Object.hasOwn(out.images, id));
  return out;
}
