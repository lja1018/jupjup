import type { Rule } from './rule';

/**
 * 규칙 파일 배치: packages/rules/<등급>/<부위>.json
 * 예: magic/dagger.json, rare/grimoire.json, magic/armor.json
 * Vite 설정(Node)에서도 읽으므로 상대 경로 값 import 를 두지 않는다 (타입만).
 */
export const PART_FILE_NAMES: Record<string, string> = {
  knif: 'dagger', tkni: 'throwing-knife', grim: 'grimoire', tors: 'armor', orb: 'orb', ashd: 'paladin-shield',
  shie: 'shield', shld: 'shield-any', helm: 'helm', circ: 'circlet', glov: 'gloves', belt: 'belt', boot: 'boots', ring: 'ring', amul: 'amulet',
  jewl: 'jewel', scha: 'small-charm', mcha: 'large-charm', lcha: 'grand-charm', wand: 'wand', staf: 'staff',
  swor: 'sword', axe: 'axe', mace: 'mace', club: 'club', hamm: 'hammer', scep: 'scepter', bow: 'bow', xbow: 'crossbow',
  spea: 'spear', pole: 'polearm', jave: 'javelin', h2h: 'claw', h2h2: 'claw', abow: 'amazon-bow', aspe: 'amazon-spear', ajav: 'amazon-javelin',
  mele: 'melee-weapon', head: 'necro-head', phlm: 'barb-helm', pelt: 'druid-pelt', weap: 'weapon', armo: 'armor-any',
};

/** 규칙이 들어갈 파일 (packages/rules 기준 상대 경로) */
export function ruleFilePath(rule: Rule): string {
  const qs = rule.target.qualities ?? [];
  const quality = qs.length === 1 ? qs[0]! : qs.length === 0 ? 'any' : 'mixed';
  const type = rule.target.types?.[0];
  const part = type ? (PART_FILE_NAMES[type] ?? type) : `slot-${rule.target.slots?.[0] ?? 'any'}`;
  return `${quality}/${part}.json`;
}

/** 규칙 목록 → 파일별 묶음 (파일 경로 정렬, 파일 안에서는 원래 순서) */
export function groupRulesByFile(rules: Rule[]): Map<string, Rule[]> {
  const map = new Map<string, Rule[]>();
  for (const r of rules) {
    const p = ruleFilePath(r);
    map.set(p, [...(map.get(p) ?? []), r]);
  }
  return new Map([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
}
