import { bundledCatalog } from '@jupjup/core/bundled';
import { createFormatter } from '@jupjup/ui-core';

export const catalog = bundledCatalog();

export const { ruleConditions, ruleHow, baseTier, familyLines, runewordView, uniqueOptions } = createFormatter(catalog);
