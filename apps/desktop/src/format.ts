import { createFormatter } from '@jupjup/core';
import { catalog } from './data';

export { COLOR_LABEL, QUALITY_LABEL, range, t } from '@jupjup/core';
export const { formatStat, formatMods, formatCondition, ruleConditions, ruleHow, baseTier, familyLines, runewordView, uniqueOptions } = createFormatter(catalog);
