import { Action, ActionPanel, Clipboard, Detail, environment, getPreferenceValues, Icon } from '@raycast/api';
import type { Rule } from '@jupjup/core';
import { LOOT_FILTER_TEXT as T, lootFilterScreen } from '@jupjup/ui-core';
import { useEffect, useMemo, useState } from 'react';
import { catalog } from './data';
import { lootFilterMarkdown } from './render';
import { REPO_PATH } from './repo-path.generated';
import { nodeRuleStore } from './rule-store';

/** 전리품 필터 내보내기. 쓰던 필터는 클립보드에 있으면 그대로 이어 쓴다 */
export default function Command() {
  const prefs = getPreferenceValues<{ repoPath?: string }>();
  const repoPath = environment.isDevelopment ? REPO_PATH : prefs.repoPath?.trim() || REPO_PATH;
  const [rules, setRules] = useState<Rule[]>();
  const [clipboard, setClipboard] = useState<string>();
  const [error, setError] = useState<string>();

  const readClipboard = () => Clipboard.readText().then((x) => setClipboard(x ?? ''), () => setClipboard(''));
  useEffect(() => {
    nodeRuleStore(repoPath)
      .load()
      .then(setRules, (e: unknown) => setError(String(e instanceof Error ? e.message : e)));
    void readClipboard();
  }, [repoPath]);

  const screen = useMemo(
    () => (rules && clipboard !== undefined ? lootFilterScreen(catalog, { rules, existingText: clipboard }) : undefined),
    [rules, clipboard],
  );

  if (error) return <Detail markdown={`# 규칙을 읽지 못했습니다\n\n저장소 경로: \`${repoPath}\`\n\n\`\`\`\n${error}\n\`\`\``} />;
  if (!screen) return <Detail isLoading />;
  return (
    <Detail
      markdown={lootFilterMarkdown(screen)}
      actions={
        <ActionPanel>
          <Action.CopyToClipboard title={T.copy} content={screen.payload} />
          <Action title="클립보드 다시 읽기" icon={Icon.Clipboard} onAction={readClipboard} />
        </ActionPanel>
      }
    />
  );
}
