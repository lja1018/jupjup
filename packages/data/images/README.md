# 아이템 그림

D2R 게임 파일의 아이템 그림을 작게 줄여 변환한 것이다 (`scripts/build-images.ts`, 색표 PNG). **MIT 대상이 아니다.**

아이템 그림의 저작권은 Blizzard Entertainment 에 있고, 줍줍은 Blizzard Entertainment 와 관련이 없다.

- 어느 아이템이 어느 그림인지는 `game/<patch>/item-images.json`
- 유니크·접사 색은 저장하지 않고 앱이 보여 줄 때 입힌다 (core `catalog/image-tint.ts`)
- 그림을 빼려면 이 폴더의 `.png` 만 지우면 된다. 앱은 그림이 없으면 글자만으로 카드를 그린다
