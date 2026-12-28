import { z } from 'zod';
import type { CraftFamily, Quality, Slot } from '../model/item';
import type { ModCondition, Rule, RuleTarget, Tier } from './rule';

/**
 * 규칙 파일(packages/rules/<등급>/<부위>.json)의 형태 검증 (zod). 의미 검증(없는 스탯, param 등)은 validate.ts 에서 카탈로그와 대조한다.
 */

const QUALITIES = ['normal', 'superior', 'magic', 'rare', 'crafted', 'set', 'unique', 'runeword'] as const satisfies readonly Quality[];
const SLOTS = ['head', 'torso', 'weapon', 'shield', 'gloves', 'belt', 'feet', 'amulet', 'ring', 'charm', 'jewel'] as const satisfies readonly Slot[];
const CRAFTS = ['hitpower', 'blood', 'caster', 'safety'] as const satisfies readonly CraftFamily[];
const TIERS = ['S', 'A', 'B'] as const satisfies readonly Tier[];

const nonEmpty = z.string().trim().min(1, '빈 문자열');

export const ModConditionSchema = z
  .object({
    stat: nonEmpty,
    min: z.number().int().optional(),
    max: z.number().int().optional(),
    param: z.union([z.number().int(), nonEmpty]).optional(),
    colored: z.literal(true).optional(),
    best: z.number().optional(),
    excludeParams: z.array(z.union([z.number().int(), nonEmpty])).nonempty().optional(),
    sumStats: z.array(nonEmpty).min(2).optional(),
    sumWeights: z.array(z.number().positive()).optional(),
    sumMinCount: z.number().int().min(1).optional(),
    chance: z.number().int().min(1).max(100).optional(),
  })
  .strict()
  .refine((c) => c.min === undefined || c.max === undefined || c.min <= c.max, {
    message: 'min 이 max 보다 큼',
    path: ['min'],
  }) satisfies z.ZodType<ModCondition>;

export const RuleTargetSchema = z
  .object({
    slots: z.array(z.enum(SLOTS)).nonempty().optional(),
    types: z.array(nonEmpty).nonempty().optional(),
    qualities: z.array(z.enum(QUALITIES)).nonempty().optional(),
    crafts: z.array(z.enum(CRAFTS)).nonempty().optional(),
    oneHanded: z.literal(true).optional(),
    twoHanded: z.literal(true).optional(),
    excludeTypes: z.array(nonEmpty).nonempty().optional(),
    ethereal: z.literal(true).optional(),
    bases: z.array(nonEmpty).nonempty().optional(),
    baseTiers: z.array(z.enum(['normal', 'exceptional', 'elite'])).nonempty().optional(),
    items: z.array(nonEmpty).nonempty().optional(),
  })
  .strict()
  .refine((t) => t.slots !== undefined || t.types !== undefined, {
    message: 'slots 또는 types 중 하나는 있어야 함',
  }) satisfies z.ZodType<RuleTarget>;

const SocketsSchema = z
  .object({ min: z.number().int().min(1).max(6).optional(), max: z.number().int().min(0).max(6).optional(), orNone: z.literal(true).optional() })
  .strict()
  .refine((s) => s.min === undefined || s.max === undefined || s.min <= s.max, { message: 'min 이 max 보다 큼', path: ['min'] });

const RuleExtraOptionSchema = z
  .object({
    wanted: z.array(ModConditionSchema).optional(),
    sockets: SocketsSchema.optional(),
    tier: z.enum(TIERS).optional(),
    use: z.string().optional(),
    note: z.string().optional(),
    popular: z.literal(true).optional(),
  })
  .strict()
  .refine((o) => (o.wanted?.length ?? 0) > 0 || o.sockets !== undefined, { message: '추가 조건(옵션 또는 소켓)이 필요', path: ['wanted'] });

const RuleExtraGroupSchema = z
  .object({
    tier: z.enum(TIERS),
    any: z.array(z.union([ModConditionSchema, RuleExtraOptionSchema])).nonempty(),
    use: z.string().optional(),
    note: z.string().optional(),
    popular: z.literal(true).optional(),
  })
  .strict();

export const RuleSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'id 는 소문자/숫자/하이픈'),
    target: RuleTargetSchema,
    wanted: z.array(ModConditionSchema),
    sockets: SocketsSchema.optional(),
    defense: z.object({ min: z.number().int().min(1), upgraded: z.literal(true).optional() }).strict().optional(),
    tier: z.enum(TIERS),
    use: z.string().optional(),
    popular: z.literal(true).optional(),
    note: z.string().optional(),
    patch: z.string().optional(),
    extras: z.array(RuleExtraGroupSchema).nonempty().optional(),
    ranked: z.literal(true).optional(),
    extrasOnly: z.literal(true).optional(),
    hidden: z.literal(true).optional(),
  })
  .strict()
  .refine((r) => !r.extrasOnly || (r.extras?.length ?? 0) > 0, { message: 'extrasOnly 는 extras 가 있어야 함', path: ['extrasOnly'] })
  .refine((r) => !r.ranked || (r.extras?.length ?? 0) > 1, { message: 'ranked 는 extras 묶음이 둘 이상이어야 함', path: ['ranked'] })
  // 아이템 이름이 정해진 세트·유니크는 조건이 없어도 된다 (굴림과 상관없이 값어치 있는 아이템)
  .refine((r) => r.wanted.length > 0 || r.defense !== undefined || r.sockets !== undefined || r.extrasOnly || r.target.items !== undefined, { message: '조건이 하나 이상 필요 (옵션·방어력·소켓 중)', path: ['wanted'] }) satisfies z.ZodType<Rule>;

export const RulesFileSchema = z.array(RuleSchema).superRefine((rules, ctx) => {
  const seen = new Set<string>();
  rules.forEach((r, i) => {
    if (seen.has(r.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `id 중복: ${r.id}`, path: [i, 'id'] });
    seen.add(r.id);
  });
});

export type ParseRulesResult =
  | { ok: true; rules: Rule[] }
  | { ok: false; errors: string[] };

/** JSON 값 → 규칙 배열. 실패하면 "경로: 메시지" 목록 */
export function parseRules(input: unknown): ParseRulesResult {
  const r = RulesFileSchema.safeParse(input);
  if (r.success) return { ok: true, rules: r.data as Rule[] };
  return {
    ok: false,
    errors: r.error.issues.map((i) => `${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`),
  };
}
