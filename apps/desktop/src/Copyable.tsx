import { copyNotice } from '@jupjup/ui-core';
import { useEffect, useState, type ReactNode } from 'react';

type Notice = { title: string; message?: string };
let show: (n: Notice) => void = () => {};
/** 복사 말고 다른 짧은 알림도 같은 자리에 */
export const showNotice = (n: Notice) => show(n);

/** 누르면 text 를 클립보드로 복사. 클릭은 막지 않는다 (카드 안에서는 카드 선택도 그대로) */
export function Copyable({ text, full, className, children }: { text: string; full?: string; className?: string; children?: ReactNode }) {
  const copy = async () => {
    // 글자를 끌어서 선택하던 중이면 복사하지 않는다
    if (window.getSelection()?.isCollapsed === false) return;
    try {
      await navigator.clipboard.writeText(text);
      show(copyNotice(text, full));
    } catch (e) {
      show({ title: '복사 실패', message: String(e) });
    }
  };
  return (
    <span className={`copyable${className ? ` ${className}` : ''}`} title={full} onClick={copy}>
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
