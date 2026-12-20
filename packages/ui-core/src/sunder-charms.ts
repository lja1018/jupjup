import { uniqueImages, uniqueSplitStats, type Catalog, type DisplayMode, type SunderCharm } from '@jupjup/core';
import type { UniqueItemRecord } from '@jupjup/data';
import { copyName, t } from './format';
import { imageBlock, sectionBlocks } from './item-card';
import type { ResultGroup, ResultItem, Section, Tag } from './layout';
import { createTooltip, tooltipRow } from './tooltip';
import { traderieActions, type TraderieFilter } from './traderie';

/** 파괴참 조합법 묶음: 재료 + 새로워진 쪽·잠복하는 쪽 옵션 (사실 정보만 — 가치 표시 없음) */
export function sunderCharmGroup(catalog: Catalog, charms: SunderCharm[], mode: DisplayMode, traderie: TraderieFilter): ResultGroup {
  const tooltip = createTooltip(catalog);
  return { key: 'sunders', kind: 'crafts', header: { title: '파괴참 조합법', tags: [] }, items: charms.map(charmItem), sections: [], actions: [] };

  function options(u: UniqueItemRecord): Section {
    return { role: 'fixed', title: t(u.name, mode), note: `요구 레벨 ${u.levelReq}`, look: 'tooltip', rows: tooltip.optionLines(uniqueSplitStats(catalog, u), mode).map(tooltipRow) };
  }

  function charmItem({ recipe, latent, renewed }: SunderCharm): ResultItem {
    const materials: Tag[] = [
      { text: t(latent.name, mode), copy: copyName(latent.name, mode), tone: 'quality.unique' },
      ...recipe.materials.map((code): Tag => {
        const base = catalog.base(code);
        const name = base?.name ?? { ko: code, en: code };
        return { text: t(name, mode), copy: copyName(name, mode), tone: base?.type === 'rune' ? 'rune' : 'plain' };
      }),
    ];
    const title = t(renewed.name, mode);
    const materialText = materials.map((x) => x.text).join(' + ');
    const rune = materials.find((x) => x.tone === 'rune');
    const detail: Section[] = [
      { role: 'name', rows: [{ text: '조합법', value: title, copy: copyName(renewed.name, mode), tone: 'quality.unique' }] },
      { role: 'materials', rows: [{ text: '재료', tags: materials }] },
      options(renewed),
      options(latent),
    ];
    return {
      key: recipe.id,
      title,
      tooltip: materialText,
      accessories: rune ? [{ text: rune.text, full: materialText, tone: 'muted' }] : [],
      detail,
      // 새로워진 쪽은 드랍되지 않아 그림 연결이 없다. 둘 다 거대 부적 모습이라 잠복하는 쪽 것으로
      card: { blocks: [...imageBlock({ images: uniqueImages(catalog, latent) }), ...sectionBlocks(detail)] },
      actions: [{ id: 'copy', label: '재료 복사', payload: materialText }, ...[renewed, latent].flatMap((u) => traderieActions(u, traderie, mode, true))],
    };
  }
}
