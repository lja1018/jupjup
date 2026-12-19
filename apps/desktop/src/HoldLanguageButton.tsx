import type { DisplayMode } from '@jupjup/core';
import { languageSwitch } from '@jupjup/ui-core';
import { useEffect, useState } from 'react';

/** 누르고 있는 동안만 반대 언어로 (마우스·터치, 키보드는 Space·Enter). 떼면 기본 언어로 돌아온다 */
export function HoldLanguageButton({ mode, onHold }: { mode: DisplayMode; onHold(mode: DisplayMode | null): void }) {
  const [held, setHeld] = useState(false);
  const { hold, language, mode: opposite } = languageSwitch(mode);

  useEffect(() => {
    if (!held) return;
    onHold(opposite);
    // 버튼 밖에서 떼거나 창을 벗어나도 반드시 돌아오게
    const release = () => setHeld(false);
    const events = ['pointerup', 'pointercancel', 'keyup', 'blur'] as const;
    events.forEach((e) => window.addEventListener(e, release));
    return () => {
      events.forEach((e) => window.removeEventListener(e, release));
      onHold(null);
    };
  }, [held, opposite, onHold]);

  return (
    <button
      type="button"
      className={`hold-language${held ? ' active' : ''}`}
      aria-pressed={held}
      title={hold}
      onMouseDown={(e) => e.preventDefault()} // 검색창의 입력 위치를 뺏지 않게
      onPointerDown={(e) => {
        if (e.button === 0) setHeld(true);
      }}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') setHeld(true);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {language}
    </button>
  );
}
