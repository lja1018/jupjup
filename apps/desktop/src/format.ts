import { createFormatter } from '@jupjup/ui-core';
import { catalog } from './data';

export { COLOR_LABEL, CRAFT_LABEL, QUALITY_LABEL, range, t } from '@jupjup/ui-core';
export const { formatStat, formatMods, formatCondition, baseTier } = createFormatter(catalog);
