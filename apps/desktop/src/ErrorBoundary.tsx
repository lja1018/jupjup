import { Component, type ReactNode } from 'react';
import { clearUrlState } from './url-state';

/** 화면을 그리다 오류가 났을 때의 안내 (이것이 없으면 빈 화면만 남는다) */
export function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="error-screen">
      <section className="panel" role="alert">
        <h2>화면을 표시하지 못했습니다</h2>
        <p>다시 시도하면 검색어를 지우고 감정 화면부터 시작합니다. 최근 검색·즐겨찾기·설정은 그대로입니다.</p>
        <pre className="err">{message}</pre>
        <button type="button" className="primary" autoFocus onClick={onRetry}>
          다시 시도
        </button>
      </section>
    </main>
  );
}

interface State {
  /** 오류 내용. null = 정상 */
  message: string | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { message: null };

  static getDerivedStateFromError(error: unknown): State {
    return { message: String(error) };
  }

  /** 앱을 처음부터 다시 그린다. 주소에 남은 검색어·탭으로 시작하면 같은 오류가 또 나므로 먼저 지운다 */
  retry = () => {
    clearUrlState();
    this.setState({ message: null });
  };

  override render() {
    const { message } = this.state;
    return message === null ? this.props.children : <ErrorScreen message={message} onRetry={this.retry} />;
  }
}
