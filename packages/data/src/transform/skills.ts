import type { AffixModRecord, ItemSkillRecord, PropertyRecord, SkillRecord, SkillTabRecord } from '../schema.ts';
import { int, isSeparatorRow, optInt, str, type TsvTable } from '../tsv.ts';
import type { TransformContext } from './context.ts';

/** PlayerClass.txt 순서 = 스킬 탭 param 의 클래스 순번 (Amazon 0-2 … Assassin 18-20, Warlock 21-23) */
export const CLASS_ORDER = ['ama', 'sor', 'nec', 'pal', 'bar', 'dru', 'ass', 'war'] as const;

export function transformSkills(skills: TsvTable, skillDesc: TsvTable, ctx: TransformContext): SkillRecord[] {
  const desc = new Map(skillDesc.rows.map((r) => [str(r, 'skilldesc'), r]));
  const out: SkillRecord[] = [];
  skills.rows.forEach((row, rowIndex) => {
    if (isSeparatorRow(row, 'skill')) return;
    const classCode = str(row, 'charclass');
    const classIndex = CLASS_ORDER.indexOf(classCode as (typeof CLASS_ORDER)[number]);
    if (classIndex < 0) return; // 몬스터/공용 스킬은 제외
    const d = desc.get(str(row, 'skilldesc'));
    const tree = d ? int(d, 'skillpage') : 0;
    if (tree < 1) return; // 트리에 없는 스킬 (내부용)
    const skill = str(row, 'skill');
    const id = optInt(row, '*id') ?? rowIndex;
    out.push({
      id,
      skill,
      name: ctx.name(d ? str(d, 'str name') : '', skill, `Skills ${id}`),
      classCode,
      tree,
      tabParam: classIndex * 3 + tree - 1,
      reqLevel: int(row, 'reqlevel'),
    });
  });
  return out;
}

/** Properties func 중 param 이 스킬인 것: 11 발동, 19 충전, 22 오라·클래스 무관 기술 */
const SKILL_PARAM_FUNCS = new Set([11, 19, 22]);

/**
 * 아이템 옵션(mods)이 가리키는 스킬 중 클래스 트리(known)에 없는 것.
 * 원본은 스킬을 이름(대소문자 섞임) 또는 ID 로 적는다.
 */
export function transformItemSkills(
  skills: TsvTable,
  skillDesc: TsvTable,
  known: SkillRecord[],
  properties: PropertyRecord[],
  mods: AffixModRecord[],
  ctx: TransformContext,
): ItemSkillRecord[] {
  const skillProps = new Set(properties.filter((p) => p.stats.some((s) => SKILL_PARAM_FUNCS.has(s.func))).map((p) => p.code));
  const wanted = new Set<string>();
  for (const m of mods) if (m.param !== undefined && skillProps.has(m.property)) wanted.add(m.param.toLowerCase());
  for (const k of known) {
    wanted.delete(String(k.id));
    wanted.delete(k.skill.toLowerCase());
  }

  const desc = new Map(skillDesc.rows.map((r) => [str(r, 'skilldesc').toLowerCase(), r]));
  const out: ItemSkillRecord[] = [];
  skills.rows.forEach((row, rowIndex) => {
    if (isSeparatorRow(row, 'skill')) return;
    const skill = str(row, 'skill');
    const id = optInt(row, '*id') ?? rowIndex;
    const byId = wanted.delete(String(id));
    const byName = wanted.delete(skill.toLowerCase());
    if (!byId && !byName) return;
    const d = desc.get(str(row, 'skilldesc').toLowerCase());
    out.push({ id, skill, name: ctx.name(d ? str(d, 'str name') : '', skill, `Skills ${id}`) });
  });
  for (const w of wanted) ctx.warn(`itemSkills: 아이템 옵션의 스킬 "${w}" 없음`);
  return out;
}

/**
 * 스킬 트리(탭) 이름. item_addskill_tab 의 param → 표시 문자열(StrSklTabItemN) 연결이
 * 게임 코드에 고정돼 있고 번호 순서가 클래스마다 달라서, 트리마다 "대표 스킬" 로 판별한다.
 * 대표 스킬이 어느 트리 페이지에 있는지는 데이터(SkillDesc)에서 읽으므로 페이지 순서가 바뀌어도 맞게 따라간다.
 */
export const TAB_ANCHORS: Record<string, string> = {
  'Magic Arrow': 'StrSklTabItem3', // 활과 쇠뇌
  'Inner Sight': 'StrSklTabItem2', // 지속 효과와 마법
  Jab: 'StrSklTabItem1', // 투창과 창
  'Fire Bolt': 'StrSklTabItem15', // 화염
  'Charged Bolt': 'StrSklTabItem14', // 번개
  'Ice Bolt': 'StrSklTabItem13', // 냉기
  'Amplify Damage': 'StrSklTabItem8', // 저주
  Teeth: 'StrSklTabItem7', // 독과 뼈
  'Raise Skeleton': 'StrSklTabItem9', // 소환
  Sacrifice: 'StrSklTabItem6', // 전투 기술 (팔라딘)
  Might: 'StrSklTabItem5', // 공격 오라
  Prayer: 'StrSklTabItem4', // 방어 오라
  Bash: 'StrSklTabItem11', // 전투 기술 (바바리안)
  'Blade Mastery': 'StrSklTabItem12', // 숙련 (내부명, 화면: Sword Mastery)
  Howl: 'StrSklTabItem10', // 함성
  Raven: 'StrSklTabItem16', // 소환 (드루이드)
  Wearwolf: 'StrSklTabItem17', // 변신 (내부명 철자 그대로)
  Firestorm: 'StrSklTabItem18', // 원소
  'Fire Trauma': 'StrSklTabItem19', // 덫 (내부명, 화면: Fire Blast)
  'Claw Mastery': 'StrSklTabItem20', // 그림자 단련
  'Tiger Strike': 'StrSklTabItem21', // 무술
  'Summon Goatman': 'StrSklTabItem24', // 악마
  'Eldritch Blast': 'StrSklTabItem22', // 기괴
  'Ring of Fire': 'StrSklTabItem23', // 혼돈
};

/** "악마 기술 +%d" → "악마 기술" */
function stripValue(s: string): string {
  return s.replace(/\s*%[+]?d\s*/g, ' ').replace(/^\s*\+\s*/, '').replace(/\s+\+\s*$/, '').replace(/\s+/g, ' ').trim();
}

export function deriveSkillTabs(skills: SkillRecord[], ctx: TransformContext): SkillTabRecord[] {
  const out = new Map<number, SkillTabRecord>();
  for (const s of skills) {
    const key = TAB_ANCHORS[s.skill];
    if (!key) continue;
    const t = ctx.text(key, `skill tab ${s.tabParam}`);
    out.set(s.tabParam, {
      param: s.tabParam,
      classCode: s.classCode,
      tree: s.tree,
      nameKey: key,
      name: t ? { ko: stripValue(t.ko), en: stripValue(t.en).replace(/^to /, '') } : { ko: '', en: key },
    });
  }
  const params = new Set(skills.map((s) => s.tabParam));
  for (const p of params) if (!out.has(p)) ctx.warn(`skill tab ${p}: 대표 스킬이 없어 이름을 정하지 못함`);
  return [...out.values()].sort((a, b) => a.param - b.param);
}
