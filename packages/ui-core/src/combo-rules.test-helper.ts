// 테스트 전용: 필수가 조합마다 다른 규칙 (정리하기 전의 매직 클러·바바 투구 규칙). 실제 규칙이 바뀌어도 조합 표시를 검사할 수 있게 따로 둔다
import { expandRules, type Rule } from '@jupjup/core';
import { storedRules } from '../../core/src/rules/load-rules.test-helper';
import fixture from './combo-rules.fixture.json';

export const comboRules: Rule[] = expandRules([...storedRules.filter((r) => !/^magic-(claw|barb-helm)-/.test(r.id)), ...(fixture as Rule[])]);
