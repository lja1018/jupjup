import {
  craftBases,
  craftFamily,
  craftInputAmbiguous,
  craftMods,
  craftSlotType,
  CRAFT_FAMILY_NAMES,
  splitPicks,
  typeLabel,
  type Catalog,
  type DisplayMode,
  type LocalizedText,
} from '@jupjup/core';
import { copyName, QUALITY_LABEL, t } from './format';
import type { ResultGroup, ResultItem, Row, Section, Tag } from './layout';
import { createTooltip, tooltipRow } from './tooltip';

type Recipe = NonNullable<Catalog['data']['crafts']>[number];

/** 크래프트 조합법 묶음: 재료 + 고정 옵션 (사실 정보만 — 가치 표시 없음) */
export function craftRecipeGroup(catalog: Catalog, recipes: Recipe[], mode: DisplayMode): ResultGroup {
  const tooltip = createTooltip(catalog);
  return { key: 'crafts', kind: 'crafts', header: { title: '크래프트 조합법', tags: [] }, items: recipes.map(recipeItem), sections: [], actions: [] };

  function typeName(code: string): LocalizedText {
    const l = typeLabel(catalog, code);
    return { ko: l.ko || l.en, en: l.en };
  }

  function recipeItem(recipe: Recipe): ResultItem {
    const [main, ...others] = recipe.inputs;
    const bases = craftBases(catalog, recipe);
    const byBase = !!main?.qualifiers.includes('upg');
    const ambiguous = craftInputAmbiguous(catalog, recipe);
    const memberTypes = [...new Map(bases.map((b) => [b.type, typeName(b.type)])).values()];

    // 한글 이름이 없는 묶음 종류(둔기 Blunt 등)는 속한 종류를 이어 쓴다
    const own = main && (byBase ? catalog.base(main.code)?.name : typeLabel(catalog, main.code));
    const mainName: LocalizedText = { ko: own?.ko || memberTypes.map((x) => x.ko).join('/'), en: own?.en ?? main?.code ?? '' };
    const magic = main?.qualifiers.includes('mag') ? `${t(QUALITY_LABEL.magic!, mode)} ` : '';
    const count = (n: number) => (n > 1 ? ` ×${n}` : '');
    const materials: Tag[] = [
      ...(main ? [{ text: `${magic}${t(mainName, mode)}${count(main.quantity)}`, copy: copyName(mainName, mode), tone: magic ? ('quality.magic' as const) : ('plain' as const) }] : []),
      ...others.map((i): Tag => ({
        text: `${t(catalog.base(i.code)?.name ?? catalog.text(i.code) ?? { ko: i.code, en: i.code }, mode)}${count(i.quantity)}`,
        copy: copyName(catalog.base(i.code)?.name ?? catalog.text(i.code) ?? { ko: i.code, en: i.code }, mode),
        tone: catalog.base(i.code)?.type === 'rune' ? 'rune' : 'plain',
      })),
    ];
    const rows: Row[] = [{ text: '재료', tags: materials }];
    const choices = byBase ? bases.map((b) => b.name) : memberTypes;
    // 재료 이름에 이미 종류를 다 적었으면 되풀이하지 않는다
    const listed = !byBase && !own?.ko && mode !== 'en';
    if (choices.length > 1 && !ambiguous && !listed) {
      rows.push({ text: byBase ? '가능한 베이스' : '가능한 종류', tags: choices.map((x) => ({ text: t(x, mode), tone: 'itemType', copy: copyName(x, mode) })) });
    }

    const slot = craftSlotType(catalog, recipe);
    const family = craftFamily(recipe);
    const title = [family && t(CRAFT_FAMILY_NAMES[family], mode), slot && t(typeName(slot), mode)].filter(Boolean).join(' ');
    const materialText = materials.map((x) => x.text).join(' + ');
    const detail: Section[] = [
      { role: 'name', rows: [{ text: '조합법', value: title, copy: [family && copyName(CRAFT_FAMILY_NAMES[family], mode), slot && copyName(typeName(slot), mode)].filter(Boolean).join(' '), tone: 'quality.crafted' }] },
      { role: 'materials', rows },
      { role: 'fixed', title: '고정 옵션', look: 'tooltip', rows: tooltip.optionLines(splitPicks(craftMods(catalog, recipe).map((m) => m.mod)), mode).map(tooltipRow) },
    ];
    if (ambiguous) {
      const text = `무기 재료가 ${t(typeName(main!.code), mode)} 종류 전체인지 ${t(catalog.base(main!.code)!.name, mode)} 하나인지는 게임에서 확인 전`;
      detail.push({ role: 'notes', title: '참고', rows: [{ text }] });
    }
    const rune = materials.find((x) => x.tone === 'rune');
    return {
      key: recipe.id,
      title,
      tooltip: materialText,
      accessories: rune ? [{ text: rune.text, full: materialText, tone: 'muted' }] : [],
      detail,
      actions: [{ id: 'copy', label: '재료 복사', payload: materialText }],
    };
  }
}
