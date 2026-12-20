import { tintPng, type ItemImage } from '@jupjup/core';
import { imageSize } from '@jupjup/ui-core';
import { useEffect, useState } from 'react';

/** 아이템 그림 (packages/data/images). 폴더가 비어 있으면 빈 목록 → 카드는 글자만으로 그린다 */
const urls = import.meta.glob<string>('../../../packages/data/images/*.png', { eager: true, query: '?url&no-inline', import: 'default' });
const byId = new Map(Object.entries(urls).map(([path, url]) => [path.replace(/^.*\/|\.png$/g, ''), url]));

export const hasPicture = ({ id }: ItemImage) => byId.has(id);

/** 색을 입힌 그림의 주소. 같은 그림·색은 한 번만 만든다 (앱을 닫을 때까지 둔다) */
const tinted = new Map<string, Promise<string>>();
function tintedUrl({ id, tint }: ItemImage): Promise<string> {
  const key = `${id} ${tint!.key}`;
  let url = tinted.get(key);
  if (!url) {
    url = fetch(byId.get(id)!)
      .then((r) => r.arrayBuffer())
      .then((file) => URL.createObjectURL(new Blob([tintPng(new Uint8Array(file), tint!)], { type: 'image/png' })));
    // 실패하면 원래 색으로 (다음에 다시 시도)
    url.catch(() => tinted.delete(key));
    tinted.set(key, url);
  }
  return url;
}

/** 그림 하나. 색을 입히는 동안에는 자리만 둔다 */
export function ItemPicture({ image }: { image: ItemImage }) {
  const plain = byId.get(image.id)!;
  const [src, setSrc] = useState(image.tint ? undefined : plain);
  useEffect(() => {
    if (!image.tint) return setSrc(plain);
    let live = true;
    setSrc(undefined);
    tintedUrl(image).then((url) => live && setSrc(url), () => live && setSrc(plain));
    return () => void (live = false);
  }, [image.id, image.tint?.key]);
  const size = imageSize(image);
  return src ? <img src={src} alt="" {...size} /> : <span style={size} />;
}
