// 런타임(브라우저/Raycast 등)에서는 게임 데이터 JSON(game/) 의 타입만 필요하다.
// 빌드 함수는 scripts/build.ts 와 테스트에서 직접 import 한다.
export type * from './schema.ts';
export { DATASET_FILES } from './schema.ts';
