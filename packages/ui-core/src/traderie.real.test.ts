import { bundledCatalog } from '@jupjup/core/bundled';
import type { Rule, TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import raycast from '../../../apps/raycast/package.json';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import type { Action } from './layout';
import { DEFAULT_TRADERIE_FILTER, parseTraderieFilter, TRADERIE_SETTINGS, traderieActions, traderieSlug, traderieUrl, type TraderieFilter } from './traderie';

const catalog = bundledCatalog();
const BASE = 'https://traderie.com/diablo2resurrected/product/';
const screen = (query: string, mode: 'ko' | 'both' | 'en' = 'ko', traderie?: TraderieFilter) =>
  appraiseScreen(catalog, { query, rules: userRules as Rule[], notes: notes as TypeNote[], mode, ...(traderie ? { traderie } : {}) });
const links = (actions: Action[]) => actions.flatMap((a) => (a.id === 'open' ? [a.payload.replace(BASE, '')] : []));
const allLinks = (...args: Parameters<typeof screen>) => screen(...args).groups.flatMap((g) => [...links(g.actions), ...g.items.flatMap((x) => links(x.actions))]);

describe('traderie url', () => {
  // 검색 엔진에 나온 실제 주소 (2026-12-13)
  it.each([
    ['Harlequin Crest', 'harlequin-crest'],
    ["Tal Rasha's Guardianship", 'tal-rashas-guardianship'],
    ["Tal Rasha's Fine-Spun Cloth", 'tal-rashas-fine-spun-cloth'],
    ["Trang-Oul's Claws", 'trang-ouls-claws'],
    ["Bul-Kathos' Wedding Band", 'bul-kathos-wedding-band'],
    ['Buriza-Do Kyanon', 'buriza-do-kyanon'],
    ["Bartuc's Cut-Throat", 'bartucs-cut-throat'],
    ['Heart of the Oak', 'heart-of-the-oak'],
  ])('%s', (name, slug) => {
    expect([...catalog.data.uniques!, ...catalog.data.runewords!].some((x) => x.name.en === name)).toBe(true);
    expect(traderieSlug(name)).toBe(slug);
  });
  it('conditions', () => {
    expect(traderieUrl('enigma', DEFAULT_TRADERIE_FILTER)).toBe(`${BASE}enigma`);
    expect(traderieUrl('enigma', { ladder: 'non-ladder', mode: 'all' })).toBe(`${BASE}enigma?prop_Ladder=false`);
    expect(traderieUrl('enigma', { ladder: 'ladder', mode: 'hardcore' })).toBe(`${BASE}enigma?prop_Mode=hardcore&prop_Ladder=true`);
  });
  it('every set, unique and runeword gets its own page', () => {
    const items = [...new Map([...catalog.data.uniques!.filter((u) => u.spawnable), ...catalog.data.runewords!].map((x) => [x.key, x])).values()];
    const urls = items.flatMap((x) => traderieActions(x, DEFAULT_TRADERIE_FILTER, 'ko').map((a) => a.payload));
    for (const u of urls) expect(u.replace(BASE, '')).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(new Set(urls).size).toBe(urls.length);
  });
});

describe('traderie settings', () => {
  it('unknown saved values mean no condition', () => {
    expect(parseTraderieFilter(null)).toEqual(DEFAULT_TRADERIE_FILTER);
    expect(parseTraderieFilter({ ladder: 'x', mode: 'softcore' })).toEqual({ ladder: 'all', mode: 'softcore' });
  });
  it('raycast preferences use the same titles and options', () => {
    for (const [name, setting] of [['traderieLadder', TRADERIE_SETTINGS.ladder], ['traderieMode', TRADERIE_SETTINGS.mode]] as const) {
      const pref = raycast.preferences.find((p) => p.name === name)!;
      expect(pref).toMatchObject({ title: setting.title, default: 'all' });
      expect(pref.data!.map((o) => ({ value: o.value, title: o.title }))).toEqual(setting.options);
    }
  });
});

describe('traderie links on the appraise screen', () => {
  it('set, unique and runeword found by name — english address in every language', () => {
    for (const mode of ['ko', 'both', 'en'] as const) {
      expect(allLinks('트랑장', mode)).toEqual(['trang-ouls-claws']);
      expect(allLinks('할리퀸 관모', mode)).toEqual(['harlequin-crest']);
      expect(allLinks('죽숨', mode)).toEqual(['breath-of-the-dying']);
    }
  });
  it('conditions from the settings', () => {
    expect(allLinks('트랑장', 'ko', { ladder: 'ladder', mode: 'softcore' })).toEqual(['trang-ouls-claws?prop_Mode=softcore&prop_Ladder=true']);
  });
  it('found by type: one link per item the rule names', () => {
    const items = screen('유니크 장갑').groups.flatMap((g) => g.items);
    const open = items.flatMap((x) => x.actions.filter((a) => a.id === 'open'));
    expect(open.length).toBeGreaterThan(0);
    expect(open[0]).toMatchObject({ label: expect.stringMatching(/^트레더리: ./) });
    expect(links(open)).toContain('magefist');
  });
  it('same name, old page, split pages', () => {
    expect(allLinks('Crescent Moon').sort()).toEqual(['crescent-moon', 'crescent-moon-amulet']);
    expect(allLinks('Swordguard')).toEqual(['swordguard-unique']);
    const facet = allLinks('Rainbow Facet');
    expect(facet).toHaveLength(8);
    expect(facet).toContain('rainbow-facet-poison-level-up');
  });
  it('no links for magic, rare, crafts, bases and charms', () => {
    for (const q of ['매직 모너크', '레어 반지', '블러드 벨트', '노멀 에테 콜로서스 블레이드', '매직 작은 부적']) expect(allLinks(q), q).toEqual([]);
  });
});
