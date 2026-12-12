import type { GambleOdds, GambleRecord } from '../schema.ts';
import { optInt, str, type TsvTable } from '../tsv.ts';

/** Gamble.txt (도박 목록) + DifficultyLevels.txt (Gamble* 확률 열) */
export function transformGamble(gamble: TsvTable | undefined, difficulty: TsvTable | undefined): GambleRecord {
  const baseCodes = [...new Set((gamble?.rows ?? []).map((r) => str(r, 'code')).filter(Boolean))];
  const odds: GambleOdds[] = [];
  for (const row of difficulty?.rows ?? []) {
    const [rare, set, unique, uber, ultra] = ['gamblerare', 'gambleset', 'gambleunique', 'gambleuber', 'gambleultra'].map((k) => optInt(row, k));
    if (rare === undefined || set === undefined || unique === undefined || uber === undefined || ultra === undefined) continue;
    odds.push({ difficulty: str(row, 'name'), rare, set, unique, uber, ultra });
  }
  return { baseCodes, odds };
}
