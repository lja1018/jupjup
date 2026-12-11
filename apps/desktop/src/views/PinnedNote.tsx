import { noteOutline } from '@jupjup/ui-core';

/** 종류 공통 설명 (📌). "제목 — 가 / 나 / 다" 꼴이면 항목마다 한 줄 */
export function PinnedNote({ note }: { note: string }) {
  const { head, items } = noteOutline(note);
  return (
    <div className="hint pinned-note">
      <p>📌 {head}</p>
      {items.length > 0 && (
        <ul>
          {items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
