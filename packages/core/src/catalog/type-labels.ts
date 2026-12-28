import { TERMS } from '../rules/terms';
import { squash, type LocalizedText } from '../i18n/text';
import { matchesQuery } from '../i18n/search';
import type { Catalog } from './catalog';

/**
 * 아이템 타입 한글 이름. ItemTypes.txt 에는 영문 설명만 있고 게임 문자열에 대응 키가 없어서 직접 둔다.
 * 없는 타입은 영문 이름으로 표시된다. (공식 표기와 다를 수 있음 — TODO.md)
 */
export const TYPE_LABELS_KO: Record<string, string> = {
  jewl: '주얼', char: '부적', scha: '작은 부적', mcha: '큰 부적', lcha: '거대 부적',
  ring: '반지', amul: '목걸이', circ: '써클릿', helm: '투구', tors: '갑옷', shld: '방패',
  glov: '장갑', belt: '허리띠', boot: '신발', weap: '무기', mele: '근접 무기', armo: '방어구', misc: '기타',
  knif: '단검', tkni: '투척 단검', swor: '검', axe: '도끼', taxe: '투척 도끼', club: '곤봉',
  mace: '철퇴', hamm: '망치', scep: '셉터', wand: '원드', staf: '지팡이', bow: '활', xbow: '쇠뇌',
  spea: '창', pole: '미늘창', jave: '투창', orb: '오브', h2h: '클로', h2h2: '클로',
  abow: '아마존 활', aspe: '아마존 창', ajav: '아마존 투창', head: '부두 머리', ashd: '팔라딘 방패',
  phlm: '바바리안 투구', pelt: '드루이드 투구', cloa: '어쌔신 망토', grim: '마도서', rune: '룬',
  gem: '보석', cjwl: '제작 주얼', csch: '특수 부적',
};

/** 타입 검색 별칭 (흔한 다른 표기) */
export const TYPE_ALIASES: Record<string, string[]> = TERMS.types;

/** 베이스 은어 (terms.json 의 bases). 단어 첫 글자 줄임말(콜블·페블)은 자동이라 거기엔 불규칙한 것만 */
export const BASE_ALIASES: Record<string, string[]> = TERMS.bases;

/** 베이스를 부르는 이름: 은어 + 단어 첫 글자 줄임말 ("콜로서스 블레이드" → "콜블") */
function baseNicknames(code: string, name: LocalizedText): string[] {
  const words = name.ko.trim().split(/\s+/);
  const abbr = words.length >= 2 ? [words.map((w) => w[0]).join('')] : [];
  return [...(BASE_ALIASES[code] ?? []), ...abbr];
}

/** 베이스 검색 별칭: 코드 + 은어 + 단어 첫 글자 줄임말 */
export function baseAliases(code: string, name: LocalizedText): string[] {
  return [code, ...baseNicknames(code, name)];
}

export function typeLabel(catalog: Catalog, code: string): LocalizedText {
  const en = catalog.itemType(code)?.name ?? code;
  return { ko: TYPE_LABELS_KO[code] ?? '', en };
}

export interface ItemSearchResult {
  kind: 'base' | 'type';
  code: string;
  label: LocalizedText;
  /** base 일 때 그 베이스의 타입 */
  typeCode?: string;
}

/**
 * 감정 필터용 아이템 검색 — 베이스 이름(예: 다이어뎀)과 타입 이름(예: 서클릿)을 같이 찾는다.
 * 접사가 붙을 수 없는 것(항상 노멀, 퀘스트, 비스폰)은 뺀다.
 */
export function searchItems(catalog: Catalog, query: string, limit = 30): ItemSearchResult[] {
  const out: ItemSearchResult[] = [];
  const affixable = (typeCode: string) => {
    const t = catalog.itemType(typeCode);
    return t !== undefined && !t.alwaysNormal;
  };
  const matchedTypes = new Set<string>();
  const q = squash(query);
  // 검색어가 어느 종류의 정식 이름 그대로면 별칭은 같을 때만 — 일부만 맞춰 보면 '방패' 가 '네크방패'(부두 머리 별칭)에 걸려 앞에 온다
  const official = Object.keys(TYPE_LABELS_KO).some((code) => squash(typeLabel(catalog, code).ko) === q);
  for (const code of Object.keys(TYPE_LABELS_KO)) {
    if (!affixable(code)) continue;
    const label = typeLabel(catalog, code);
    const aliases = (TYPE_ALIASES[code] ?? []).filter((a) => !official || squash(a) === q);
    if (matchesQuery(label, query, [code, ...aliases])) {
      out.push({ kind: 'type', code, label });
      matchedTypes.add(code);
    }
  }
  // 베이스 이름이 맞거나, 종류가 맞은 베이스 (예: '단검' → 대거·더크…)
  for (const b of catalog.data.bases) {
    if (!b.spawnable || b.quest || !affixable(b.type)) continue;
    if (sameAsMatchedAncestor(catalog, b.type, b.name, out)) continue;
    // 코드는 전체가 같을 때만 — 일부만 맞춰 보면 영문 약어가 엉뚱한 베이스에 걸린다 ("mf" → 메이트리어컬 재벌린 amf)
    if (matchedTypes.has(b.type) || b.code === q || matchesQuery(b.name, query, baseNicknames(b.code, b.name))) {
      out.push({ kind: 'base', code: b.code, label: b.name, typeCode: b.type });
    }
  }
  return out.slice(0, limit);
}

/**
 * 이미 잡힌 상위 종류와 이름이 같은 하위 종류 베이스 — 따로 보이면 같은 이름이 두 벌 나온다.
 * 예: '주얼' 종류(jewl) + 워록 확장 거대 주얼 베이스(cjw, 종류 cjwl ⊂ jewl). 게임 문자열에 cjw 이름이 따로 없어 이름도 '주얼'
 */
function sameAsMatchedAncestor(catalog: Catalog, typeCode: string, name: LocalizedText, found: ItemSearchResult[]): boolean {
  const ancestors = catalog.itemType(typeCode)?.ancestors ?? [];
  return found.some((f) => f.kind === 'type' && ancestors.includes(f.code) && f.label.ko === name.ko && f.label.en === name.en);
}
