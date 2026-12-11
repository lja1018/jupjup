// 규칙 파일 JSON 출력. 짧은 것(조건 하나·대상·소켓 등)은 한 줄로, 긴 것만 펼친다.
// Node 가 직접 읽는 곳(Vite 설정)에서도 쓰므로 import 없이 둔다.

const WIDTH = 120;

function inline(v: unknown): string {
  if (Array.isArray(v)) return v.length ? `[${v.map(inline).join(', ')}]` : '[]';
  if (v && typeof v === 'object') {
    const es = Object.entries(v).filter(([, x]) => x !== undefined);
    return es.length ? `{ ${es.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}';
  }
  return JSON.stringify(v);
}

function block(v: unknown, indent: string, prefix: string): string {
  const one = inline(v);
  if (indent.length + prefix.length + one.length <= WIDTH || !v || typeof v !== 'object') return one;
  const inner = `${indent}  `;
  if (Array.isArray(v)) return `[\n${v.map((x) => inner + block(x, inner, '')).join(',\n')}\n${indent}]`;
  const es = Object.entries(v).filter(([, x]) => x !== undefined);
  return `{\n${es.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${block(x, inner, `${JSON.stringify(k)}: `)}`).join(',\n')}\n${indent}}`;
}

/** 규칙 배열 → 파일 내용 (끝 줄바꿈 포함). 규칙은 항상 펼치고, 그 안은 한 줄에 들어가면 한 줄 */
export function formatRulesJson(rules: readonly unknown[]): string {
  if (!rules.length) return '[]\n';
  const body = rules.map((r) => {
    if (!r || typeof r !== 'object') return `  ${inline(r)}`;
    const es = Object.entries(r).filter(([, x]) => x !== undefined);
    return `  {\n${es.map(([k, x]) => `    ${JSON.stringify(k)}: ${block(x, '    ', `${JSON.stringify(k)}: `)}`).join(',\n')}\n  }`;
  });
  return `[\n${body.join(',\n')}\n]\n`;
}
