import type { ColorRangeRecord, ColorTransformRecord, ItemColoringRecord } from '../schema.ts';

/** 주석(//, 블록)과 끝 쉼표가 있는 JSON */
function parseLooseJson(text: string): unknown {
  const noComments = text.replace(/^\ufeff/, '').replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[^]*?\*\//g, (_, s?: string) => s ?? '');
  return JSON.parse(noComments.replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, s?: string) => s ?? ''));
}

interface RawTransform {
  /** "ITRANSFORM_LIGHTBLUE lblu" */
  comment: string;
  hsvTransform: number[];
  tintTransform: number[];
}
interface Node {
  type?: string;
  fields?: unknown;
  children?: Node[];
}

const transformOf = (t: RawTransform): ColorTransformRecord => ({ hsv: t.hsvTransform.slice(0, 3) as ColorTransformRecord['hsv'], tint: t.tintTransform as ColorTransformRecord['tint'] });
/** 'data/hd/global/ui/items/armor/helmet/helm' → 'armor-helmet-helm' */
const spriteId = (path: string) => path.replace(/^data\/hd\/global\/ui\/items\//, '').replaceAll('/', '-');

/** globaldatahd.json → 색 값. used = 앱에 넣는 그림인지 */
export function transformColoring(layout: string, used: (imageId: string) => boolean): ItemColoringRecord {
  const find = (n: Node): Node | undefined => (n.type === 'SpriteColoringHelper' ? n : n.children?.map(find).find(Boolean));
  const fields = find(parseLooseJson(layout) as Node)?.fields as
    | { colorRange: (ColorRangeRecord | string)[]; colorTransform: RawTransform[]; colorRangeOverride: [string, ColorRangeRecord][]; colorTransformOverride: [string, string, RawTransform][] }
    | undefined;
  if (!fields) throw new Error('globaldatahd.json 에 SpriteColoringHelper 가 없습니다');
  const out: ItemColoringRecord = { ranges: {}, colors: {}, rangeOverrides: {}, colorOverrides: {} };
  // 문자열 = "$EmptyColorRange"
  fields.colorRange.forEach((r, invTrans) => {
    if (typeof r !== 'string') out.ranges[invTrans] = r;
  });
  for (const t of fields.colorTransform) out.colors[t.comment.split(' ').at(-1)!] = transformOf(t);
  for (const [path, r] of fields.colorRangeOverride) if (used(spriteId(path))) out.rangeOverrides[spriteId(path)] = r;
  for (const [path, color, t] of fields.colorTransformOverride) if (used(spriteId(path))) (out.colorOverrides[spriteId(path)] ??= {})[color] = transformOf(t);
  return out;
}
