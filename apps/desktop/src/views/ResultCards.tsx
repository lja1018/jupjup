import { ITEM_COLOR, QUALITY_COLOR, type Action, type ResultGroup, type ResultItem, type Row, type Section, type Tag, type Tone } from '@jupjup/ui-core';
import { Copyable } from '../Copyable';

/** 화면 구성(@jupjup/ui-core 레이아웃) → 감정 화면의 결과 줄과 상세. 무엇을 어떤 순서로 보일지는 ui-core 가 정한다 */

/** 색 의미 → CSS 클래스 ("slot.prefix" → "t-prefix", "element.fire" → "t-fire", "rune" → "t-rune") */
const toneClass = (tone: Tone) => `t-${tone.split('.').at(-1)}`;

function TagChip({ tag }: { tag: Tag }) {
  if (tag.tone.startsWith('quality.')) return <QualityBadge quality={tag.tone.slice('quality.'.length)} text={tag.text} />;
  const c = tag.tone.startsWith('itemColor.') ? ITEM_COLOR[tag.tone.slice('itemColor.'.length)] : undefined;
  return (
    <span className={`tagchip ${toneClass(tag.tone)}`} style={c ? ({ '--tone': `light-dark(${c.light}, ${c.dark})` } as React.CSSProperties) : undefined} title={tag.full}>
      {tag.copy ? <Copyable text={tag.copy} full={tag.full}>{tag.text}</Copyable> : tag.text}
      {tag.affix && <small>{tag.affix === 'prefix' ? '접두' : '접미'}</small>}
    </span>
  );
}

/** 등급 뱃지 — 게임 아이템 이름 색 (매직 파랑, 레어 노랑, 세트 초록, 유니크 황토, 일반 흰색) */
export function QualityBadge({ quality, text }: { quality: string; text: string }) {
  const c = QUALITY_COLOR[quality];
  return (
    <span className="slot quality" style={c ? ({ '--q-light': c.light, '--q-dark': c.dark } as React.CSSProperties) : undefined}>
      {text}
    </span>
  );
}

/** 브라우저로 여는 버튼 (트레더리). Tauri 창에서는 opener 플러그인이 window 에서 target=_blank 클릭을 받아 연다 — stopPropagation 을 하면 열리지 않는다 */
function OpenLinks({ actions }: { actions: Action[] }) {
  const links = actions.filter((a) => a.id === 'open');
  if (!links.length) return null;
  return (
    <div className="open-links">
      {links.map((a) => (
        <a key={a.payload} href={a.payload} target="_blank" rel="noreferrer">
          {a.label} ↗
        </a>
      ))}
    </div>
  );
}

/** 한 줄의 글자: 복사할 이름이 있으면 누르면 복사, 변동 수치(variable)는 진하게 + 색 */
function RowText({ r }: { r: Row }) {
  const text = r.spans ? r.spans.map((x, i) => (x.tone === 'variable' ? <b key={i} className="var">{x.text}</b> : <span key={i}>{x.text}</span>)) : r.text;
  return r.copy && r.value === undefined ? <Copyable text={r.copy} full={r.full}>{text}</Copyable> : <span title={r.full}>{text}</span>;
}

function RowItem({ r }: { r: Row }) {
  return (
    <li className={r.tone === 'pinned' ? 'pinned' : undefined}>
      {r.value !== undefined || r.children?.length ? <b><RowText r={r} /></b> : <RowText r={r} />}
      {r.value !== undefined && <> — {r.value}</>}
      {r.aside && <span className="muted"> ({r.aside})</span>}
      {!!r.children?.length && (
        <ul>
          {r.children.map((c, i) => (
            <RowItem key={i} r={c} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** 이름 + 태그 줄인 섹션 (나머지는 제목 + 본문) */
const FIELD_ROLES = new Set<Section['role']>(['core', 'extras', 'name', 'runes', 'sockets', 'patch', 'materials']);

function SectionView({ s }: { s: Section }) {
  if (FIELD_ROLES.has(s.role)) {
    return (
      <div className="fields">
        {s.rows.map((r, i) => (
          <div key={i} className="field-row">
            <span className="muted">{r.text}</span>
            <div className="tags">
              {r.tags?.map((x, j) => <TagChip key={j} tag={x} />) ?? (r.copy && r.value ? <b><Copyable text={r.copy}>{r.value}</Copyable></b> : r.value)}
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <section className={`block ${s.role}`}>
      <h3>
        {s.title}
        {s.note && <span> ({s.note})</span>}
      </h3>
      {s.look === 'table' ? (
        <table>
          <tbody>
            {s.rows.map((r) => (
              <tr key={r.text} className={r.tone === 'muted' ? 'muted' : undefined}>
                <td title={r.full}>{r.text}</td>
                <td className="num">{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : s.rows.length ? (
        <ul className={s.look}>
          {s.rows.map((r, i) => (
            <RowItem key={i} r={r} />
          ))}
        </ul>
      ) : (
        s.empty && <p className="muted">{s.empty}</p>
      )}
    </section>
  );
}

/** 결과 한 줄. 성립하는 규칙이 없는 묶음은 그 이유가 한 줄 */
export function ResultLine({ title, item, selected, onSelect }: { title: string; item?: ResultItem | undefined; selected: boolean; onSelect(): void }) {
  return (
    <button type="button" className={`result-line${selected ? ' sel' : ''}${item ? '' : ' none'}`} aria-pressed={selected} title={item?.tooltip} onClick={onSelect}>
      <span className="text">
        <b>{title}</b>
        {item?.subtitle && <small>{item.subtitle}</small>}
      </span>
      {item?.accessories.map((x) => <span key={x.text} className="muted" title={x.full}>{x.text}</span>)}
    </button>
  );
}

/** 고른 줄의 상세: 이름 → 항목 섹션 → 묶음 공통 섹션(세트·고정 옵션) → 링크 */
export function ResultDetail({ group, item }: { group: ResultGroup; item?: ResultItem | undefined }) {
  const sections = item ? [...item.detail, ...group.sections] : [...group.sections, ...(group.empty?.sections ?? [])];
  return (
    <article className="detail">
      {group.kind === 'item' ? (
        <h2 className="tags">{group.header.tags.map((x, i) => <TagChip key={i} tag={x} />)}</h2>
      ) : (
        <h2>{item?.title}</h2>
      )}
      {!item && group.empty && <p className="muted">{[group.empty.title, group.empty.description].filter(Boolean).join(' — ')}</p>}
      {sections
        .filter((s) => s.role !== 'name') // 이름은 제목에 이미 있다
        .map((s, i) => (
          <SectionView key={`${s.role}-${i}`} s={s} />
        ))}
      <OpenLinks actions={[...(item?.actions ?? []), ...group.actions]} />
    </article>
  );
}
