import type { ItemQuality, ItemSearchResult } from '@jupjup/core';
import { QUALITY_COLOR, type Action, type ResultGroup, type ResultItem, type Row, type Section, type Tag, type Tone } from '@jupjup/ui-core';

import { Fragment } from 'react';
import { Copyable } from '../Copyable';

/** 화면 구성(@jupjup/ui-core 레이아웃) → 감정 화면 카드 (빠른 결과·룬워드) */

type Select = { item: ItemSearchResult; quality: ItemQuality };

const section = (s: Section[], role: Section['role']) => s.find((x) => x.role === role);

/** 색 의미 → 뱃지 클래스 */
const TONE_CLASS: Partial<Record<Tone, string>> = { socket: 'slot larzuk', itemType: 'slot prefix', muted: 'slot', plain: 'slot' };

function TagSpan({ tag }: { tag: Tag }) {
  if (tag.tone === 'name') return <b>{tag.copy ? <Copyable text={tag.copy}>{tag.text}</Copyable> : tag.text}</b>;
  if (tag.tone.startsWith('quality.')) return <QualityBadge quality={tag.tone.slice('quality.'.length)} text={tag.text} />;
  return <span className={TONE_CLASS[tag.tone]}>{tag.text}</span>;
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

/** 브라우저로 여는 버튼 (트레더리). Tauri 창에서는 opener 플러그인이 window 에서 target=_blank 클릭을 받아 연다 — stopPropagation 을 하면 열리지 않으므로 카드 쪽에서 링크 클릭을 거른다 */
export function OpenLinks({ actions }: { actions: Action[] }) {
  const links = actions.filter((a) => a.id === 'open');
  if (!links.length) return null;
  return (
    <span className="open-links">
      {links.map((a) => (
        <a key={a.payload} href={a.payload} target="_blank" rel="noreferrer">
          {a.label} ↗
        </a>
      ))}
    </span>
  );
}

/** 접사 종류별 한 줄: "필수 접미 a · b" (레어는 종류 없이 한 줄). 은어 표시, 마우스를 올리면 정확한 명칭 */
function SlotRows({ rows }: { rows: Row[] }) {
  return (
    <>
      {rows.map((r) => (
        <div key={r.tone} className="slotrow">
          <span className={`muted rowtitle ${r.tone?.replace(/^slot\./, '')}`}>{r.text}</span>{' '}
          {r.tags?.map((x, i) => (
            <span key={x.text} className={x.tone.startsWith('element.') ? `el ${x.tone.slice('element.'.length)}` : undefined}>
              {i > 0 && ' · '}
              <Copyable text={x.copy ?? x.text} full={x.full} className={x.affix ? `affix-mark ${x.affix}` : undefined}>{x.text}</Copyable>
            </span>
          ))}
        </div>
      ))}
    </>
  );
}

/** 이름 여러 개를 이어 쓰기 (룬·재료·베이스) — 하나씩 눌러 복사 */
function CopyTags({ tags = [], sep }: { tags?: Tag[]; sep: string }) {
  return tags.map((x, i) => (
    <Fragment key={i}>
      {i > 0 && sep}
      <Copyable text={x.copy ?? x.text}>{x.text}</Copyable>
    </Fragment>
  ));
}

/** 옵션 한 줄의 글자: 변동 수치(variable)는 진하게 + 색 */
const spanNodes = (r: Row) =>
  r.spans
    ? r.spans.map((x, j) =>
        x.tone === 'variable' ? (
          <b key={j} className="var">
            {x.text}
          </b>
        ) : (
          <span key={j}>{x.text}</span>
        ),
      )
    : r.text;

/** 게임 툴팁식 옵션 줄 (look: 'tooltip'): 한 줄에 하나. both 모드 영문은 마우스 툴팁. 하위 줄 = "다음 중 하나" 의 후보 */
function TooltipLines({ s }: { s: Section }) {
  return (
    <ul className="opts tooltip">
      {s.rows.map((r, i) =>
        r.children?.length ? (
          <li key={i} className="pick">
            <span className="muted">{r.text}</span>
            <ul>
              {r.children.map((c, j) => (
                <TooltipOption key={j} r={c} />
              ))}
            </ul>
          </li>
        ) : (
          <TooltipOption key={i} r={r} />
        ),
      )}
    </ul>
  );
}

function TooltipOption({ r }: { r: Row }) {
  return (
    <li>
      <Copyable text={r.copy ?? r.text} full={r.full}>
        {spanNodes(r)}
      </Copyable>
    </li>
  );
}

/** 참고 메모 → 툴팁 한 줄씩 (종류 공통 설명 📌 제외) */
const notesTooltip = (s?: Section) =>
  (s?.rows ?? []).filter((r) => r.tone !== 'pinned').flatMap((r) => (r.children?.length ? r.children.map((c) => `${r.text} — ${c.text}`) : [r.text])).join('\n');

/** 규칙 묶음: 용도 + 필수/추가 옵션 줄 */
function Family({ item }: { item: ResultItem }) {
  const fixed = section(item.detail, 'fixed');
  const use = section(item.detail, 'use')?.rows[0]?.text;
  return (
    <div className="family" title={notesTooltip(section(item.detail, 'notes'))}>
      {use && <b>{use}</b>}
      <OpenLinks actions={item.actions} />
      <SlotRows rows={section(item.detail, 'core')?.rows ?? []} />
      <SlotRows rows={section(item.detail, 'extras')?.rows ?? []} />
      <DefenseTable s={section(item.detail, 'defense')} />
      {fixed && <TooltipLines s={fixed} />}
    </div>
  );
}

/** 최종 방어표 (접어 둠): 베이스 | 방어, 기준 미달은 흐리게 */
function DefenseTable({ s }: { s?: Section }) {
  if (!s) return null;
  return (
    <details className="defense" onClick={(e) => e.stopPropagation()}>
      <summary className="muted">
        {s.title} <span className="hint">({s.note})</span>
      </summary>
      <table>
        <tbody>
          {s.rows.map((r) => (
            <tr key={r.text} className={r.tone === 'muted' ? 'muted' : undefined}>
              <td>{r.text}</td>
              <td className="num">{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** 아이템 × 등급 카드. 누르면 오른쪽에 전체 옵션 */
export function ItemCard({ group, selected, onSelect }: { group: ResultGroup; selected: boolean; onSelect(s: Select): void }) {
  const select = group.actions.find((a) => a.id === 'select');
  const set = section(group.sections, 'set');
  const fixed = section(group.sections, 'fixed');
  return (
    <div className={`card ${selected ? 'sel' : ''}`} onClick={select ? (e) => (e.target as Element).closest('a') || onSelect(select.payload) : undefined}>
      {group.header.tags.map((tag) => (
        <TagSpan key={tag.tone} tag={tag} />
      ))}
      {set && <span className="muted"> · {set.rows[0]?.text}</span>}
      <OpenLinks actions={group.actions} />
      {group.empty && <div className="muted">{group.empty.title}</div>}
      {fixed && <TooltipLines s={fixed} />}
      {group.items.map((x) => (
        <Family key={x.key} item={x} />
      ))}
    </div>
  );
}

/** 크래프트 조합법 카드: 이름 / 재료 / 가능한 베이스·종류 / 고정 옵션 / 참고 */
export function CraftCard({ item }: { item: ResultItem }) {
  const [materials, choices] = section(item.detail, 'materials')?.rows ?? [];
  const fixed = section(item.detail, 'fixed');
  return (
    <div className="card craft">
      <b><Copyable text={section(item.detail, 'name')?.rows[0]?.copy ?? item.title}>{item.title}</Copyable></b>
      <div className="materials"><CopyTags tags={materials?.tags} sep=" + " /></div>
      {choices && (
        <div className="muted">
          {choices.text}: <CopyTags tags={choices.tags} sep=" · " />
        </div>
      )}
      <div className="muted">{fixed?.title}</div>
      {fixed && <TooltipLines s={fixed} />}
      {section(item.detail, 'notes')?.rows.map((r) => (
        <div key={r.text} className="hint">
          {r.text}
        </div>
      ))}
    </div>
  );
}

/** 룬 카드: 이름·룬워드 수 / 방어구에 박았을 때의 옵션 (투구·갑옷과 방패가 다르면 따로) / 참고 */
export function RuneCard({ item }: { item: ResultItem }) {
  return (
    <div className="card runeword">
      <b><Copyable text={section(item.detail, 'name')?.rows[0]?.copy ?? item.title}>{item.title}</Copyable></b> <span className="muted">{item.subtitle}</span>{' '}
      {item.accessories.map((x) => (
        <TagSpan key={x.text} tag={x} />
      ))}
      {item.detail
        .filter((s) => s.role === 'options')
        .map((s) => (
          <Fragment key={s.note}>
            <div className="muted">
              {s.title} ({s.note})
            </div>
            <TooltipLines s={s} />
          </Fragment>
        ))}
      {section(item.detail, 'notes')?.rows.map((r) => (
        <div key={r.text} className="hint">
          {r.text}
        </div>
      ))}
    </div>
  );
}

/** 룬워드 카드: 이름·소켓·종류·패치 / 룬 / 옵션 / 뼈대 */
export function RunewordCard({ item }: { item: ResultItem }) {
  const [socket, ...types] = section(item.detail, 'sockets')?.rows[0]?.tags ?? [];
  const patch = section(item.detail, 'patch')?.rows[0]?.value;
  const runes = section(item.detail, 'runes')?.rows[0]?.tags ?? [];
  const options = section(item.detail, 'options');
  const bases = section(item.detail, 'bases');
  return (
    <div className="card runeword">
      <b><Copyable text={section(item.detail, 'name')?.rows[0]?.copy ?? item.title}>{item.title}</Copyable></b> {socket && <TagSpan tag={socket} />}{' '}
      {types.map((x) => (
        <TagSpan key={x.text} tag={x} />
      ))}
      {patch && <span className="muted"> · {patch}</span>}
      <OpenLinks actions={item.actions} />
      <div className="runes"><CopyTags tags={runes} sep=" · " /></div>
      {options && <TooltipLines s={options} />}
      <div className="muted">{bases?.title}</div>
      {bases?.rows.length ? (
        <ul className="opts">
          {bases.rows.map((b, i) => (
            <li key={i} title={[b.full, ...(b.children ?? []).map((c) => c.text)].filter(Boolean).join('\n')}>
              <b>{b.text}</b> — {b.value}
            </li>
          ))}
        </ul>
      ) : (
        <div className="muted">{bases?.empty}</div>
      )}
    </div>
  );
}
