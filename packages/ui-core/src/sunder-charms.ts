import { uniqueImages, uniqueSplitStats, type Catalog, type DisplayMode, type SunderCharm, type SunderSearchResult } from '@jupjup/core';
import type { UniqueItemRecord } from '@jupjup/data';
import { copyName, t } from './format';
import { emptyCard } from './item-card';
import type { ResultGroup, ResultItem, Section, Tag } from './layout';
import { createTooltip, tooltipRow } from './tooltip';
import { traderieActions, type TraderieFilter } from './traderie';

/** 파괴참 묶음: 새로워진 것(재료 + 옵션)과 그 재료인 잠복하는 것을 따로 한 항목씩 (사용자 2026-12-20). 사실 정보만 — 가치 표시 없음 */
export function sunderCharmGroup(catalog: Catalog, { charms, only }: SunderSearchResult, mode: DisplayMode, traderie: TraderieFilter): ResultGroup {
  const tooltip = createTooltip(catalog);
  const items = charms.flatMap((c) => [...(only === 'latent' ? [] : [renewedItem(c)]), ...(only === 'renewed' ? [] : [charmItem(c.recipe.input, c.latent, c.latent)])]);
  return { key: 'sunders', kind: 'crafts', header: { title: '파괴참', tags: [] }, items, sections: [], actions: [] };

  /** 새로워진 쪽은 드랍되지 않아 그림 연결이 없다. 둘 다 거대 부적 모습이라 그림은 늘 잠복하는 쪽(latent) 것으로 */
  function charmItem(key: string, u: UniqueItemRecord, latent: UniqueItemRecord, materials?: Section): ResultItem {
    const title = t(u.name, mode);
    const copy = copyName(u.name, mode);
    const options: Section = { role: 'fixed', rows: tooltip.optionLines(uniqueSplitStats(catalog, u), mode).map(tooltipRow), look: 'tooltip' };
    const sections = [...(materials ? [materials] : []), options];
    return {
      key,
      title,
      accessories: [],
      detail: [{ role: 'name', rows: [{ text: '이름', value: title, copy, tone: 'quality.unique' }] }, ...sections],
      card: emptyCard({ images: uniqueImages(catalog, latent), names: [{ text: title, copy, tone: 'unique' }], details: [`요구 레벨 ${u.levelReq}`] }, [], sections),
      actions: [{ id: 'copy', label: '이름 복사', payload: copy }, ...traderieActions(u, traderie, mode)],
    };
  }

  function renewedItem({ recipe, latent, renewed }: SunderCharm): ResultItem {
    const materials: Tag[] = [
      { text: t(latent.name, mode), copy: copyName(latent.name, mode), tone: 'quality.unique' },
      ...recipe.materials.map((code): Tag => {
        const base = catalog.base(code);
        const name = base?.name ?? { ko: code, en: code };
        return { text: t(name, mode), copy: copyName(name, mode), tone: base?.type === 'rune' ? 'rune' : 'plain' };
      }),
    ];
    const materialText = materials.map((x) => x.text).join(' + ');
    const rune = materials.find((x) => x.tone === 'rune');
    const item = charmItem(recipe.id, renewed, latent, { role: 'materials', rows: [{ text: '재료', tags: materials }] });
    return {
      ...item,
      tooltip: materialText,
      accessories: rune ? [{ text: rune.text, full: materialText, tone: 'muted' }] : [],
      actions: [{ id: 'copy', label: '재료 복사', payload: materialText }, ...item.actions.filter((a) => a.id !== 'copy')],
    };
  }
}
