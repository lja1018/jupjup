import { squash, type LocalizedText } from '../i18n/text';
import { expandRules } from '../rules/expand';
import { GLOSSARY, type GlossaryTerm } from '../rules/glossary';
import type { Rule } from '../rules/rule';
import { CLASS_NAMES, officialStatLabel } from '../rules/stat-labels';
import { requiresTerm } from './alias-search';
import { stripPunctuation } from './appraise-search';
import type { Catalog } from './catalog';
import { parseKeywords } from './quick';
import { typeLabel } from './type-labels';

/** 검색 결과가 없는 옵션 은어의 뜻 ("뎀감" → 피해 감소). 이름은 게임의 정식 옵션 이름 — 용어집의 meaning 은 내부 기록이라 쓰지 않는다 */
export interface TermMeaning {
  term: string;
  /** 뜻마다 옵션 이름들 ("올스탯" = 힘 + 민첩 + 마력 + 활력) */
  meanings: LocalizedText[][];
  /** 아이템과 함께 써야 찾는 용어의 검색 예 ("소환" → 소환 부적, "솟" → 4솟 모너크) */
  example?: string;
  /** 이 옵션을 요구하는 규칙이 없음 (등급을 썼으면 그 등급에) */
  unused: boolean;
}

const SOCKETS_STAT = 'item_numsockets';
const SOCKETS_LABEL: LocalizedText = { ko: '소켓', en: 'Sockets' };

/** 옵션 하나의 이름. 기술 트리는 직업을 붙인다 (네크로맨서·드루이드의 "소환 기술" 이 이름이 같다) */
function optionLabel(catalog: Catalog, { stat, param }: GlossaryTerm['stats'][number]): LocalizedText | undefined {
  if (stat === SOCKETS_STAT) return SOCKETS_LABEL;
  const name = officialStatLabel(catalog, stat, param);
  const cls = stat === 'item_addskill_tab' && param !== undefined ? CLASS_NAMES[Math.floor(param / 3)] : undefined;
  return name && cls ? { ko: `${cls.ko} ${name.ko}`, en: `${cls.en} ${name.en}` } : name;
}

/** 검색어가 옵션 은어 하나면 그 뜻. 연결된 옵션이 없는 용어(으뜸·룩용)나 이름을 모르는 옵션이면 undefined */
export function termMeaning(catalog: Catalog, rules: Rule[], input: string): TermMeaning | undefined {
  const { quality, text } = parseKeywords(stripPunctuation(input));
  const q = squash(text);
  const terms = GLOSSARY.filter((g) => squash(g.term) === q && g.stats.length > 0);
  if (!q || !terms.length) return undefined;
  const meanings = new Map<string, LocalizedText[]>();
  for (const g of terms) {
    const labels = g.stats.map((s) => optionLabel(catalog, s));
    if (labels.some((l) => !l)) return undefined;
    // 수치·% 만 다른 옵션은 이름이 같다 (매흡)
    meanings.set(labels.map((l) => l!.ko).join('+'), labels as LocalizedText[]);
  }
  const term = terms[0]!.term;
  const type = terms.find((g) => g.types)?.types?.[0];
  const example = type ? `${term} ${typeLabel(catalog, type).ko}` : terms.some((g) => g.stats.some((s) => s.stat === SOCKETS_STAT)) ? '4솟 모너크' : undefined;
  const inQuality = (r: Rule) => !quality || !r.target.qualities || r.target.qualities.includes(quality);
  const unused = !expandRules(rules).some((r) => inQuality(r) && terms.some((g) => requiresTerm(catalog, r, g)));
  return { term, meanings: [...meanings.values()], ...(example ? { example } : {}), unused };
}
