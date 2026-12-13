/** 아이템 이름·옵션을 누르면 클립보드로 복사 — 플러그인 공용. 복사할 글자는 화면의 은어가 아니라 게임의 정식 이름(값 없이, 화면 언어 하나만) */

/** 복사한 뒤 알림: 무엇을 복사했는지 + 누른 조건의 정확한 내용(수치 포함) */
export function copyNotice(text: string, full?: string): { title: string; message?: string } {
  return { title: `복사됨: ${text}`, ...(full && full !== text ? { message: full } : {}) };
}
