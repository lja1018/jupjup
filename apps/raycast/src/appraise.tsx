import { Action, ActionPanel, Color, Detail, environment, showToast, Toast, getPreferenceValues, Icon, List } from '@raycast/api';
import { groupHits, quickAppraise, searchRunewords, slotRowTitle, type DisplayMode } from '@jupjup/core';
import { useEffect, useMemo, useState } from 'react';
import { baseTier, catalog, runewordView } from './data';
import { REPO_PATH } from './repo-path.generated';
import { emptyDetail, familyCore, familyDetail, familySlotRows, type SlotRow, familySubtitle, familyTitle, familyTooltip, groupTitle, headerTags, runewordDetail, type Loaded } from './render';
import type { QuickGroup, DisplayMode as Mode } from '@jupjup/core';
import { loadSideFiles, nodeRuleStore } from './rule-store';

interface Prefs {
  repoPath?: string;
  displayMode?: DisplayMode;
}

/** 접사 종류 뱃지 색 (접사 이름은 회색) */
const SLOT_COLOR = { prefix: Color.Blue, suffix: Color.Purple, auto: Color.Orange, superior: Color.Orange, staff: Color.Green, larzuk: Color.Yellow } as const;

/** 속성 옵션 색 (파레 주황, 라레 노랑, 콜레 하늘, 포레 초록, 올레·레지합 자홍, 피·라흡 빨강, 마나·마흡 남색(콜레 하늘색과 구분)) — 접사 종류 색보다 우선 */
const ELEMENT_COLOR = {
  fire: Color.Orange,
  light: Color.Yellow,
  cold: { light: '#1E9BD7', dark: '#5BC8F5' },
  poison: Color.Green,
  all: Color.Magenta,
  life: Color.Red,
  mana: { light: '#2A4FD6', dark: '#7B8CFF' },
} as const;

/** 접사 종류 한 줄: 제목 "핵심 · 접미", 태그 = 조건들 (은어 표시, 클릭하면 정확한 명칭) */
function slotRow(r: SlotRow, part: 'core' | 'extra', rooted: boolean) {
  const color = r.slot in SLOT_COLOR ? SLOT_COLOR[r.slot as keyof typeof SLOT_COLOR] : Color.SecondaryText;
  return (
    <List.Item.Detail.Metadata.TagList key={`${part}-${r.slot}`} title={slotRowTitle(r, part, rooted)}>
      {r.items.map((x) => (
        <List.Item.Detail.Metadata.TagList.Item
          key={x.text}
          text={x.text}
          color={x.element ? ELEMENT_COLOR[x.element] : color}
          onAction={() => showToast({ style: Toast.Style.Success, title: x.full })}
        />
      ))}
    </List.Item.Detail.Metadata.TagList>
  );
}

/** 아이템·등급·베이스 등급 뱃지 줄 */
function headerRow(g: QuickGroup, mode: Mode) {
  return (
    <List.Item.Detail.Metadata.TagList title="아이템">
      {headerTags(g, mode).map((h) => (
        <List.Item.Detail.Metadata.TagList.Item key={h.text} text={h.text} {...(h.color ? { color: h.color } : {})} />
      ))}
    </List.Item.Detail.Metadata.TagList>
  );
}

/** 키워드 한 줄 감정: "매직 모너크" → 모너크·매직에서 성립하는 규칙(쓸모있는 옵션)만 */
export default function Command() {
  const prefs = getPreferenceValues<Prefs>();
  // 개발 모드(ray develop): 설정과 무관하게 dev 를 띄운 워크트리 (코드와 규칙이 같은 워크트리에서 나오게)
  const repoPath = environment.isDevelopment ? REPO_PATH : prefs.repoPath?.trim() || REPO_PATH;
  const mode = prefs.displayMode ?? 'ko';
  const [text, setText] = useState('');
  const [data, setData] = useState<Loaded>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    Promise.all([nodeRuleStore(repoPath).load(), loadSideFiles(repoPath)])
      .then(([rules, side]) => setData({ rules, ...side }))
      .catch((e: unknown) => setError(String(e instanceof Error ? e.message : e)));
  }, [repoPath]);

  const result = useMemo(() => (data && text.trim() ? quickAppraise(catalog, data.rules, text) : undefined), [data, text]);
  // 룬워드 이름·은어 ("죽숨", "수수께끼") → 룬워드 정보 + 뼈대
  const runewords = useMemo(
    () => (data && text.trim() ? searchRunewords(catalog, text).slice(0, 8).map((rw) => runewordView(rw, data.rules, mode)) : []),
    [data, text, mode],
  );

  if (error) return <Detail markdown={`# 규칙을 읽지 못했습니다\n\n저장소 경로: \`${repoPath}\`\n\n\`\`\`\n${error}\n\`\`\``} />;

  const empty = !text.trim()
    ? { title: '등급 + 아이템을 입력하세요', description: '예: 매직 모너크 · 레어 반지 · 노멀 에테 콜로서스 블레이드 · 유니크 장갑' }
    : result && result.items.length === 0 && runewords.length === 0
      ? { title: '찾는 아이템이 없습니다', description: `"${result.query.text}"` }
      : { title: '쓸모있는 옵션 없음', description: '이 아이템은 어떤 등급에서도 규칙에 걸리지 않습니다' };

  return (
    <List isLoading={!data} filtering={false} throttle onSearchTextChange={setText} isShowingDetail={!!result?.groups.length || runewords.length > 0} searchBarPlaceholder="매직 모너크, 레어 반지, 에테 콜블 …">
      <List.EmptyView icon={Icon.MagnifyingGlass} title={empty.title} description={empty.description} />
      {runewords.length > 0 && (
        <List.Section title="룬워드">
          {runewords.map((v) => (
            <List.Item
              key={v.name}
              icon={Icon.Hashtag}
              title={{ value: v.name, tooltip: `${v.name} — ${v.runes.join(' ')}` }}
              accessories={[{ text: `${v.sockets}솟`, tooltip: v.runes.join(' ') }]}
              detail={
                <List.Item.Detail
                  markdown={runewordDetail(v)}
                  metadata={
                    <List.Item.Detail.Metadata>
                      <List.Item.Detail.Metadata.Label title="룬워드" text={v.name} />
                      <List.Item.Detail.Metadata.TagList title="룬">
                        {v.runes.map((r, i) => (
                          <List.Item.Detail.Metadata.TagList.Item key={`${r}-${i}`} text={r} color={Color.Orange} />
                        ))}
                      </List.Item.Detail.Metadata.TagList>
                      <List.Item.Detail.Metadata.TagList title="소켓 · 종류">
                        <List.Item.Detail.Metadata.TagList.Item text={`${v.sockets}소켓`} color={Color.Yellow} />
                        {v.types.map((x) => (
                          <List.Item.Detail.Metadata.TagList.Item key={x} text={x} color={Color.Blue} />
                        ))}
                        {v.excluded.map((x) => (
                          <List.Item.Detail.Metadata.TagList.Item key={`ex-${x}`} text={`${x} 제외`} color={Color.SecondaryText} />
                        ))}
                      </List.Item.Detail.Metadata.TagList>
                      {v.patch && <List.Item.Detail.Metadata.Label title="추가 패치" text={v.patch} />}
                    </List.Item.Detail.Metadata>
                  }
                />
              }
              actions={
                <ActionPanel>
                  <Action.CopyToClipboard title="룬 순서 복사" content={v.runes.join(' ')} />
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      )}
      {result?.groups.map((g) => (
        <List.Section key={`${g.item.kind}:${g.item.code}:${g.quality}`} title={groupTitle(g, mode)} subtitle={baseTier(g.item)}>
          {g.hits.length === 0 ? (
            <List.Item
              title="쓸모있는 옵션 없음"
              icon={Icon.XMarkCircle}
              detail={<List.Item.Detail markdown={emptyDetail(g, mode, data!)} metadata={<List.Item.Detail.Metadata>{headerRow(g, mode)}</List.Item.Detail.Metadata>} />}
            />
          ) : (
            groupHits(g.hits).map((f) => (
              <List.Item
                key={(f.root ?? f.variants[0]!).rule.id}
                title={{ value: familyTitle(f, mode), tooltip: familyTooltip(f, mode) }}
                {...(familySubtitle(f, mode) ? { subtitle: { value: familySubtitle(f, mode)!, tooltip: familyTooltip(f, mode) } } : {})}
                accessories={f.variants.length ? [{ text: f.root ? `+${f.variants.length}` : `${f.variants.length}종`, tooltip: f.root ? '추가 옵션 조합 수' : '함께 필요한 옵션 후보 수' }] : []}
                detail={
                  <List.Item.Detail
                    markdown={familyDetail(g, f, mode, data!)}
                    metadata={
                      <List.Item.Detail.Metadata>
                        {headerRow(g, mode)}
                        <List.Item.Detail.Metadata.Separator />
                        {familySlotRows(f, mode, g.quality).core.map((r) => slotRow(r, 'core', !!f.root))}
                        {familySlotRows(f, mode, g.quality).extras.length > 0 && <List.Item.Detail.Metadata.Separator />}
                        {familySlotRows(f, mode, g.quality).extras.map((r) => slotRow(r, 'extra', !!f.root))}
                      </List.Item.Detail.Metadata>
                    }
                  />
                }
                actions={
                  <ActionPanel>
                    <Action.CopyToClipboard title="핵심 옵션 복사" content={familyCore(f, mode).map((o) => o.text).join(' + ')} />
                  </ActionPanel>
                }
              />
            ))
          )}
        </List.Section>
      ))}
    </List>
  );
}
