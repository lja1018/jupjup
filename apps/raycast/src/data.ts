// 번들된 게임 데이터 (dist) → 카탈로그. 데스크톱 앱과 같은 패치
import affixes from '@jupjup/data/dist/3.4.95032/affixes.json';
import bases from '@jupjup/data/dist/3.4.95032/bases.json';
import itemTypes from '@jupjup/data/dist/3.4.95032/item-types.json';
import meta from '@jupjup/data/dist/3.4.95032/meta.json';
import properties from '@jupjup/data/dist/3.4.95032/properties.json';
import propertyGroups from '@jupjup/data/dist/3.4.95032/property-groups.json';
import skillTabs from '@jupjup/data/dist/3.4.95032/skill-tabs.json';
import skills from '@jupjup/data/dist/3.4.95032/skills.json';
import stats from '@jupjup/data/dist/3.4.95032/stats.json';
import strings from '@jupjup/data/dist/3.4.95032/strings.json';
import uniques from '@jupjup/data/dist/3.4.95032/uniques.json';
import runewords from '@jupjup/data/dist/3.4.95032/runewords.json';
import { createCatalog, type CatalogData } from '@jupjup/core';
import { createFormatter } from '@jupjup/ui-core';

export const catalog = createCatalog({
  meta, itemTypes, bases, affixes, properties, propertyGroups, stats, skills, skillTabs, strings, uniques, runewords,
} as unknown as CatalogData);

export const { ruleConditions, ruleHow, baseTier, familyLines, runewordView, uniqueOptions } = createFormatter(catalog);
