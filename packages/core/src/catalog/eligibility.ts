import type { ItemBaseRecord } from '@jupjup/data';
import type { Rule } from '../rules/rule';
import type { Catalog } from './catalog';
import { MAX_LEVEL } from './item-level';
import type { AffixQuality } from './possible';
import { checkRule, maxSocketsFor, targetMiss } from './satisfy';

export type IneligibleReason = 'sockets' | 'options' | 'hands' | 'excluded' | 'ethereal' | 'craft';

export interface BaseEligibility {
  base: ItemBaseRecord;
  quality: AffixQuality;
  ok: boolean;
  /** ok 일 때 성립에 필요한 최소 아이템 레벨 (베이스 레벨 이하면 제한 없음) */
  minItemLevel?: number;
  /** 불가 이유: 베이스 소켓 상한 부족 / 옵션 조합 불가(레벨 무관) */
  reason?: IneligibleReason;
}

const AFFIX_QUALITIES: AffixQuality[] = ['magic', 'rare', 'crafted', 'normal', 'superior'];

/**
 * 규칙 대상(types × 매직/레어/크래프트 등급)의 베이스마다 규칙 성립 여부와 필요한 최소 ilvl.
 * 예: 매직 갑옷 4소켓 → 소켓 4 미만 베이스는 불가, 고딕 플레이트는 ilvl 71+.
 */
export function ruleBaseEligibility(catalog: Catalog, rule: Rule): BaseEligibility[] {
  const types = rule.target.types ?? [];
  const qualities = (rule.target.qualities ?? AFFIX_QUALITIES).filter((q): q is AffixQuality =>
    AFFIX_QUALITIES.includes(q as AffixQuality),
  );
  const out: BaseEligibility[] = [];
  const seen = new Set<string>();
  for (const b of catalog.data.bases) {
    if (!b.spawnable || b.quest || seen.has(b.code)) continue;
    const chain = catalog.typeChain(b.type);
    if (!types.some((t) => chain.includes(t))) continue;
    seen.add(b.code);
    for (const quality of qualities) {
      const miss = targetMiss(catalog, rule.target, { baseCode: b.code, quality });
      if (miss) {
        out.push({ base: b, quality, ok: false, reason: miss });
        continue;
      }
      const any = checkRule(catalog, rule, { baseCode: b.code, quality });
      if (!any.ok) {
        const socketShort =
          rule.sockets?.min !== undefined && maxSocketsFor(catalog, { baseCode: b.code, quality }) < rule.sockets.min;
        out.push({ base: b, quality, ok: false, reason: socketShort ? 'sockets' : 'options' });
        continue;
      }
      // 베이스 레벨 미만 ilvl 은 베이스 레벨로 올라가므로 거기서부터 찾는다
      let min: number | undefined;
      for (let lvl = Math.max(1, b.level); lvl <= MAX_LEVEL; lvl++) {
        if (checkRule(catalog, rule, { baseCode: b.code, quality, itemLevel: lvl }).ok) {
          min = lvl;
          break;
        }
      }
      out.push({ base: b, quality, ok: true, minItemLevel: min !== undefined && min > b.level ? min : undefined });
    }
  }
  return out;
}
