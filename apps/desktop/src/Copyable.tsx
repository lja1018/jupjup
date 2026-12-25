import { copyNotice } from '@jupjup/ui-core';
import { useEffect, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';

type Notice = { title: string; message?: string };
let show: (n: Notice) => void = () => {};
/** 복사 말고 다른 짧은 알림도 같은 자리에 */
export const showNotice = (n: Notice) => show(n);

/**
 * 누르면 text 를 클립보드로 복사 (키보드는 Tab 으로 옮겨 Enter·Space). 클릭은 막지 않는다 (카드 안에서는 카드 선택도 그대로).
 * button 이 아닌 이유: 버튼 안의 글자는 끌어서 선택할 수 없다
 */
export function Copyable({ text, full, className, children }: { text: string; full?: string; className?: string; children?: ReactNode }) {
  const copy = async (e: MouseEvent) => {
    // 글자를 끌어서 선택하던 중이면 복사하지 않는다 (detail 0 = 키보드로 누른 것이라 해당 없음)
    if (e.detail > 0 && window.getSelection()?.isCollapsed === false) return;
    try {
      await navigator.clipboard.writeText(text);
      show(copyNotice(text, full));
    } catch (error) {
      show({ title: '복사 실패', message: String(error) });
    }
  };
  /** 버튼처럼 Enter·Space 로 누르기. click 으로 바꿔서 바깥의 onClick(최근 검색에 남기기)도 마우스와 같게 */
  const press = (e: KeyboardEvent<HTMLElement>) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); // Space 로 화면이 내려가지 않게
    if (!e.repeat) e.currentTarget.click();
  };
  return (
    <span className={`copyable${className ? ` ${className}` : ''}`} title={full} role="button" tabIndex={0} onClick={copy} onKeyDown={press}>
      {children ?? text}
    </span>
  );
}

/** 복사 알림 (App 에 하나) */
export function CopyNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    show = setNotice;
    return () => {
      show = () => {};
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 1800);
    return () => clearTimeout(id);
  }, [notice]);
  return (
    <div className="copy-notice" role="status">
      {notice && (
        <div>
          <b>{notice.title}</b>
          {notice.message && <div className="muted">{notice.message}</div>}
        </div>
      )}
    </div>
  );
}
