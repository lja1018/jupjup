import { CARD_COLOR, ETHEREAL_OPACITY, IMAGE_GAP, subNote, type Action, type Card, type CardBlock, type CardLine, type SlotLine } from '@jupjup/ui-core';
import { Fragment } from 'react';
import { Copyable } from '../Copyable';
import { hasPicture, ItemPicture } from '../ItemPicture';

/** 카드(@jupjup/ui-core item-card) → HTML. 무엇을 어떤 순서로 보일지는 ui-core 가 정한다 */

/** 글자 하나: 복사할 이름이 있으면 누르면 복사, 굴림 수치는 조각 색으로 */
function Text({ line }: { line: CardLine }) {
  const text = line.spans ? line.spans.map((x, i) => <span key={i} style={{ color: CARD_COLOR[x.tone] }}>{x.text}</span>) : line.text;
  return (
    <span style={{ color: CARD_COLOR[line.tone] }}>
      {line.copy ? <Copyable text={line.copy} {...(line.full ? { full: line.full } : {})}>{text}</Copyable> : text}
    </span>
  );
}

/** 이어 쓰는 목록. label = 앞에 붙이는 묶음 이름 ("Crystal Red: ") */
function Flow({ items, sep = ', ', label }: { items: CardLine[]; sep?: string; label?: string }) {
  return (
    <div className={sep.trim() ? 'flow' : 'flow spaced'}>
      {label && <span style={{ color: CARD_COLOR.text }}>{label}: </span>}
      {items.map((x, i) => (
        <Fragment key={i}>
          <span className="item"><Text line={x} />{i < items.length - 1 && <span style={{ color: CARD_COLOR[x.tone] }}>{sep.trimEnd()}</span>}</span>{' '}
        </Fragment>
      ))}
    </div>
  );
}

/** 필수·선호 표의 칸 하나: 옵션 사이는 간격으로만, 접사 이름은 옆에 흰 글자로. 아이템 색 이름은 견본과 함께 왼쪽 열에 */
function SlotCells({ lines }: { lines: SlotLine[] }) {
  return lines.map((l, i) => {
    const cells = l.cells.map((c, j) => <span key={j} className="cell"><Text line={c} />{c.affix && <span className="affix">{c.affix}</span>}</span>);
    if (!l.color) return <div key={i} className={l.apart ? 'cells apart' : 'cells'}>{cells}</div>;
    return (
      <div key={i} className={l.apart ? 'colored apart' : 'colored'}>
        <span className="affix">{l.swatch && <i className="swatch" style={{ background: l.swatch }} />}{l.color}</span>
        <div className={l.cells.some((c) => c.affix) ? 'cells stacked' : 'cells'}>{cells}</div>
      </div>
    );
  });
}

function Block({ b }: { b: CardBlock }) {
  if (b.kind === 'image') {
    const shown = b.images.filter(hasPicture);
    const lines = b.beside?.map((x, i) => <div key={i}><Text line={x} /></div>);
    const pictures = shown.length ? <div className="item-images" style={{ gap: IMAGE_GAP, ...(b.ethereal ? { opacity: ETHEREAL_OPACITY } : {}) }}>{shown.map((x) => <ItemPicture key={x.id} image={x} />)}</div> : null;
    return pictures && lines ? <div className="head">{pictures}<div>{lines}</div></div> : <>{pictures}{lines}</>;
  }
  if (b.kind === 'slots') {
    const two = b.rows.some((r) => r.preferred.length);
    return (
      <table className="slots">
        {!b.untitled && <thead><tr><td />{['필수', ...(two ? ['선호'] : [])].map((x) => <th key={x} scope="col">{x}</th>)}</tr></thead>}
        <tbody>
          {b.rows.map((r, i) => (
            <tr key={i}>
              <th scope="row">{r.heads ? r.heads.map((x) => <div key={x.text}><Text line={x} /></div>) : r.label}{r.count && <small>{r.count}</small>}</th>
              <td><SlotCells lines={r.required} /></td>
              {two && <td><SlotCells lines={r.preferred} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  if (b.kind === 'uses')
    return (
      <div className="uses">
        <div>{b.title}</div>
        {b.items.map((u) => (
          <div key={u.name} className="use">
            <div>{u.name}</div>
            {u.required && <div><Text line={u.required} /></div>}
            {u.preferred && <SlotCells lines={[{ cells: [{ text: u.preferred.label, tone: 'text' }, ...u.preferred.cells] }]} />}
          </div>
        ))}
      </div>
    );
  if (b.kind === 'line') return <div><Text line={b.line} /></div>;
  if (b.kind === 'gap') return <div className="gap" />;
  if (b.kind === 'small') return <div className="small">{b.rows.map((r, i) => <Flow key={i} {...r} />)}</div>;
  if (b.kind === 'notes') return <ul className="notes">{b.items.map((x) => <li key={x} className={subNote(x) ? 'sub' : undefined}>{subNote(x) ?? x}</li>)}</ul>;
  if (b.kind === 'choice') return <fieldset className="choice"><legend>{b.title}</legend>{b.items.length > 0 && <Flow items={b.items} />}{b.lines?.map((x, i) => <Flow key={i} items={[x]} />)}{b.groups?.map((g) => <Flow key={g.label} label={g.label} items={g.items} />)}</fieldset>;
  if (b.kind === 'flow') return <Flow items={b.items} {...(b.sep ? { sep: b.sep } : {})} />;
  return (
    <div className="table">
      <table className={b.head ? 'dense' : undefined}>
        {b.head && <thead><tr>{b.head.map((x) => <th key={x}>{x}</th>)}</tr></thead>}
        <tbody>
          {b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c.text && <Text line={c} />}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

/** 검은 상자 하나 + 아래 안내 줄. 판매 목록(트레더리) 링크는 안내 줄에 */
export function CardView({ card, hint, actions }: { card: Card; hint: string; actions: Action[] }) {
  // Tauri 창에서는 opener 플러그인이 window 에서 target=_blank 클릭을 받아 연다 — stopPropagation 을 하면 열리지 않는다
  const links = actions.filter((a) => a.id === 'open');
  return (
    <article className="item-card">
      <div className="body">{card.blocks.map((b, i) => <Block key={i} b={b} />)}</div>
      <footer>
        {hint}
        {links.map((a) => <a key={a.payload} href={a.payload} target="_blank" rel="noreferrer">{a.label} ↗</a>)}
      </footer>
    </article>
  );
}
