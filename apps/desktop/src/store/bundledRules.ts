import type { RuleFiles } from '@jupjup/core';

const DIR = '../../../../packages/rules/';
const files = import.meta.glob<unknown>('../../../../packages/rules/*/*.json', { eager: true, import: 'default' });

/** 빌드 당시의 packages/rules/<등급>/<부위>.json 전부 (notes.json 은 화면이 직접 import 해서 함께 번들되고, not-valuable.json 은 앱이 읽지 않는다) */
export const RULE_FILES: RuleFiles = Object.fromEntries(Object.entries(files).map(([path, rules]) => [path.slice(DIR.length), rules]));
