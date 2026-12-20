import { QUALITY_COLOR } from '@jupjup/ui-core';

/** 등급 뱃지 — 게임 아이템 이름 색 (매직 파랑, 레어 노랑, 세트 초록, 유니크 황토, 일반 흰색) */
export function QualityBadge({ quality, text }: { quality: string; text: string }) {
  const c = QUALITY_COLOR[quality];
  return (
    <span className="slot quality" style={c ? ({ '--q-light': c.light, '--q-dark': c.dark } as React.CSSProperties) : undefined}>
      {text}
    </span>
  );
}
