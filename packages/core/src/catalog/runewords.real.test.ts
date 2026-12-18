import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { runewordPatch } from './runewords';

const catalog = bundledCatalog();
const byEn = (en: string) => catalog.data.runewords!.find((r) => r.name.en === en)!;

describe('runewords (real data)', () => {
  it('신념: 원본 Runes.txt 의 따옴표 칸("110, Previously Ladder Only")도 패치 표기로 바뀜 (B1)', () => {
    expect(byEn('Faith').patchRelease).toBe('110, Previously Ladder Only');
    expect(runewordPatch(byEn('Faith'))).toBe('1.10 · 예전 래더 전용');
    // 따옴표가 남은 칸 없음
    expect(catalog.data.runewords!.filter((r) => r.patchRelease?.includes('"'))).toEqual([]);
  });

  it('발작·광기: 같은 룬(샤엘·코·엘드)의 갑옷용·무기용 별개 룬워드 — 이름은 공식 문자열 그대로 (B3)', () => {
    const hysteria = byEn('Hysteria');
    const mania = byEn('Mania');
    expect(hysteria.name.ko).toBe('발작');
    expect(mania.name.ko).toBe('광기');
    expect(hysteria.runes).toEqual(['r13', 'r18', 'r02']);
    expect(mania.runes).toEqual(hysteria.runes);
    expect(hysteria.itypes).toEqual(['tors']);
    expect(mania.itypes).toEqual(['weap']);
    expect(hysteria.mods.map((m) => m.property)).toEqual(['move2', 'stamdrain', 'swing2', 'res-all', 'oskill']);
    expect(mania.mods.map((m) => m.property)).toEqual(['hit-skill', 'swing2', 'dmg%', 'aura']);
  });
});
