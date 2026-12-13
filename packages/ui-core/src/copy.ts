/** 아이템 이름·옵션을 누르면 클립보드로 복사 — 플러그인 공용. 복사할 글자는 화면에 보이는 언어 그대로 */

/** 표시용 꾸밈(인기 조합 ★)을 뺀 글자 */
export const copyText = (shown: string) => shown.replace(/^★ /, '');

/** 복사한 뒤 알림: 무엇을 복사했는지 + 은어면 정확한 명칭 */
export function copyNotice(text: string, full?: string): { title: string; message?: string } {
  return { title: `복사됨: ${text}`, ...(full && full !== text ? { message: full } : {}) };
}
