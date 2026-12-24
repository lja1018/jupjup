import { resolveMod, runeName, splitPicks, type Catalog, type DisplayMode, type RuneSearchResult } from '@jupjup/core';
import type { RuneRecord, RunewordRecord } from '@jupjup/data';
import { copyName, t } from './format';
import { emptyCard } from './item-card';
import type { ResultGroup, ResultItem, Row, Span } from './layout';
import { createTooltip, tooltipRow } from './tooltip';

/**
 * 룬으로 찾은 결과를 감정 결과(others)에 더한다: 룬(무기·방어구에 박았을 때의 옵션) + 그 룬이 들어가는 룬워드.
 * 룬 이름이 분명하면 둘 다 맨 앞. 한 글자·초성("자", "ㅂㅅ")은 다른 것을 찾는 중일 수 있어
 * 룬 줄만 앞에 두고 긴 룬워드 목록은 다른 결과 뒤에 둔다. 다른 결과는 빼지 않는다
 */
export function withRuneGroups(catalog: Catalog, found: RuneSearchResult, others: ResultGroup[], runeword: (rw: RunewordRecord) => ResultItem, mode: DisplayMode): ResultGroup[] {
  const tooltip = createTooltip(catalog);
  const records = [...new Map(found.words.flat().map((r) => [r.code, r])).values()];
  const runes: ResultGroup = { key: 'runes', kind: 'runes', header: { title: '룬', tags: [] }, items: records.map(runeItem), sections: [], actions: [] };
  const names = found.words.map((rs) => rs.map((r) => t(runeName(catalog, r.code), mode === 'both' ? 'ko' : mode)).join('·')).join(' + ');
  const runewords: ResultGroup = {
    key: 'rune-runewords',
    kind: 'runewords',
    header: { title: `${names} 룬이 들어가는 룬워드`, subtitle: `${found.runewords.length}개`, tags: [] },
    items: found.runewords.map(runeword),
    sections: [],
    ...(found.runewords.length ? {} : { empty: noRunewords() }),
    actions: [],
  };
  return found.ambiguous ? [runes, ...others, runewords] : [runes, runewords, ...others];

  function noRunewords() {
    const title = '룬워드 없음';
    const description = `${names} 룬이 모두 들어가는 룬워드가 없습니다`;
    return { title, description, card: emptyCard({ names: [{ text: title }] }, [description], []) };
  }

  function runeItem(rune: RuneRecord): ResultItem {
    const name = catalog.base(rune.code)?.name ?? runeName(catalog, rune.code);
    const count = (catalog.data.runewords ?? []).filter((rw) => rw.runes.includes(rune.code)).length;
    /** 부위 하나 = 한 줄 ("무기: 명중률 +50, 시야 +1"). 게임 툴팁처럼 부위를 앞에, 옵션은 쉼표로 잇는다 (사용자 2026-12-24) */
    const partRow = (part: string, mods: RuneRecord['armorMods']): Row => {
      const lines = tooltip.optionLines(splitPicks(mods.map((m) => resolveMod(catalog, m))), mode).map(tooltipRow);
      const label = `${part}: `;
      const spans: Span[] = [{ text: label, tone: 'plain' }, ...lines.flatMap((l, i) => [...(i ? [{ text: ', ' }] : []), ...(l.spans ?? [{ text: l.text }])])];
      const full = lines.some((l) => l.full) ? lines.map((l) => l.full ?? l.text).join(', ') : undefined;
      // 누르면 복사: 옵션이 하나일 때만 그 옵션명 (여럿을 이으면 무엇을 복사할지 정할 수 없다)
      const copy = lines.length === 1 ? lines[0]!.copy : undefined;
      return { text: label + lines.map((l) => l.text).join(', '), spans, ...(full ? { full } : {}), ...(copy ? { copy } : {}) };
    };
    const same = JSON.stringify(rune.armorMods) === JSON.stringify(rune.shieldMods);
    // 게임 툴팁과 같은 순서: 무기 → 투구·갑옷 → 방패
    const rows = [partRow('무기', rune.weaponMods), ...(same ? [partRow('투구·갑옷·방패', rune.armorMods)] : [partRow('투구·갑옷', rune.armorMods), partRow('방패', rune.shieldMods)])];
    return {
      key: rune.code,
      title: t(name, mode),
      subtitle: rune.code,
      accessories: [{ text: `룬워드 ${count}개`, tone: 'muted' }],
      detail: [
        { role: 'name', rows: [{ text: '룬', value: t(name, mode), copy: copyName(name, mode) }] },
        { role: 'options', look: 'tooltip', rows },
      ],
      actions: [{ id: 'copy', label: '룬 이름 복사', payload: copyName(name, mode) }],
    };
  }
}
