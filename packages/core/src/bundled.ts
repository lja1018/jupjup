// 번들된 게임 데이터 (packages/data/game) → 카탈로그. 앱(데스크톱·Raycast)과 실데이터 테스트가 같은 패치를 쓴다.
// 패치를 바꾸려면 경로만 바꾼다. index 에 넣지 않음 (다른 데이터로 카탈로그를 만드는 쪽이 게임 데이터를 끌어오지 않게)
import affixes from '@jupjup/data/game/3.4.95032/affixes.json';
import bases from '@jupjup/data/game/3.4.95032/bases.json';
import crafts from '@jupjup/data/game/3.4.95032/crafts.json';
import drops from '@jupjup/data/game/3.4.95032/drops.json';
import gamble from '@jupjup/data/game/3.4.95032/gamble.json';
import itemImages from '@jupjup/data/game/3.4.95032/item-images.json';
import itemSkills from '@jupjup/data/game/3.4.95032/item-skills.json';
import itemTypes from '@jupjup/data/game/3.4.95032/item-types.json';
import meta from '@jupjup/data/game/3.4.95032/meta.json';
import properties from '@jupjup/data/game/3.4.95032/properties.json';
import propertyGroups from '@jupjup/data/game/3.4.95032/property-groups.json';
import runes from '@jupjup/data/game/3.4.95032/runes.json';
import runewords from '@jupjup/data/game/3.4.95032/runewords.json';
import sets from '@jupjup/data/game/3.4.95032/sets.json';
import skillTabs from '@jupjup/data/game/3.4.95032/skill-tabs.json';
import skills from '@jupjup/data/game/3.4.95032/skills.json';
import stats from '@jupjup/data/game/3.4.95032/stats.json';
import strings from '@jupjup/data/game/3.4.95032/strings.json';
import sunderCharms from '@jupjup/data/game/3.4.95032/sunder-charms.json';
import uniques from '@jupjup/data/game/3.4.95032/uniques.json';
import { createCatalog, type Catalog, type CatalogData } from './catalog/catalog';

let cached: Catalog | undefined;

/** 번들된 게임 데이터로 만든 카탈로그 (한 번만 만든다) */
export function bundledCatalog(): Catalog {
  cached ??= createCatalog({
    meta, itemTypes, bases, affixes, properties, propertyGroups, stats, skills, itemSkills, skillTabs, strings, uniques, sets, runewords, runes, crafts, sunderCharms, gamble, itemImages, drops,
  } as unknown as CatalogData);
  return cached;
}
