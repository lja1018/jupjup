import type { DisplayMode, Rule } from '@jupjup/core';
import { DEFENSE_TEXT, DROP_TEXT, FCR_TEXT, FONT_NOTICE, GAMBLE_TEXT, IMAGE_NOTICE, LANGUAGE_OPTIONS, LANGUAGE_SETTING, LOOT_FILTER_TEXT, NARROW_SETTING, type NarrowBy, parseDisplayMode, parseNarrowBy, parseTraderieFilter, TRADERIE_SETTINGS, type TraderieFilter, versionText } from '@jupjup/ui-core';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef, useState } from 'react';
import { version } from '../../../package.json';
import { catalog } from './data';
import { CopyNotice } from './Copyable';
import { HoldLanguageButton } from './HoldLanguageButton';
import { isEscape, isOpenSelect } from './keyboard';
import { ruleStore } from './store';
import { readUrlParam, writeUrlParam } from './url-state';
import { UpdateBanner, UpdateCheckButton, useUpdate } from './update/update';
import { AppraiseView } from './views/AppraiseView';
import { DefenseView } from './views/DefenseView';
import { DropView } from './views/DropView';
import { FcrView } from './views/FcrView';
import { GambleView } from './views/GambleView';
import { LootFilterView } from './views/LootFilterView';

/** 탭 순서 = 단축키 번호 (⌘1~, Windows Ctrl+1~). 규칙 편집기(views/RuleEditor)는 쓰지 않아 노출하지 않는다 */
const TABS = [
  { id: 'appraise', title: '감정' },
  { id: 'filter', title: LOOT_FILTER_TEXT.title },
  { id: 'gamble', title: GAMBLE_TEXT.title },
  { id: 'fcr', title: FCR_TEXT.title },
  { id: 'defense', title: DEFENSE_TEXT.title },
  { id: 'drop', title: DROP_TEXT.title },
] as const;
type Tab = (typeof TABS)[number]['id'];

/** 주소의 tab (없거나 모르는 값이면 감정) */
function loadTab(): Tab {
  const id = readUrlParam('tab');
  return TABS.find((x) => x.id === id)?.id ?? 'appraise';
}

const IS_MAC = /Mac/.test(navigator.userAgent);
const MOD_LABEL = IS_MAC ? '⌘' : 'Ctrl+';

/** 데스크톱 앱(Tauri) 창 안인지. 웹 버전에는 전역 단축키가 없다 */
const IS_TAURI = '__TAURI_INTERNALS__' in window;

const MODE_KEY = 'jupjup.displayMode';

function loadMode(): DisplayMode {
  try {
    return parseDisplayMode(localStorage.getItem(MODE_KEY));
  } catch {
    return parseDisplayMode(null); // 저장소 사용 불가
  }
}

const TRADERIE_KEY = 'jupjup.traderie';

function loadTraderie(): TraderieFilter {
  try {
    return parseTraderieFilter(JSON.parse(localStorage.getItem(TRADERIE_KEY) ?? 'null'));
  } catch {
    return parseTraderieFilter(null); // 저장소 사용 불가·깨진 값
  }
}

const NARROW_KEY = 'jupjup.narrowBy';

function loadNarrowBy(): NarrowBy {
  try {
    return parseNarrowBy(localStorage.getItem(NARROW_KEY));
  } catch {
    return parseNarrowBy(null); // 저장소 사용 불가
  }
}

export function App() {
  const [baseMode, setBaseMode] = useState<DisplayMode>(loadMode);
  /** 언어 전환 버튼을 누르고 있는 동안의 반대 언어 */
  const [heldMode, setHeldMode] = useState<DisplayMode | null>(null);
  const mode = heldMode ?? baseMode;
  const [traderie, setTraderie] = useState<TraderieFilter>(loadTraderie);
  const [narrowBy, setNarrowBy] = useState<NarrowBy>(loadNarrowBy);
  const update = useUpdate();
  const [tab, setTab] = useState<Tab>(loadTab);
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** 창을 불러오는 전역 단축키 (src-tauri/src/shortcut.rs, 등록하지 못했으면 null) */
  const [summonKeys, setSummonKeys] = useState<string | null>(null);
  /** 전역 단축키를 누를 때마다 바뀜 → 감정 검색창에 포커스 */
  const [summoned, setSummoned] = useState(0);

  useEffect(() => {
    if (!IS_TAURI) return;
    invoke<string | null>('summon_shortcut').then(setSummonKeys, () => {});
    const off = listen('focus-search', () => {
      setTab('appraise');
      setSummoned((n) => n + 1);
    });
    return () => void off.then((f) => f());
  }, []);

  useEffect(() => {
    ruleStore.load().then(setRules, (e) => setError(String(e)));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(MODE_KEY, baseMode);
    } catch {
      /* 무시 */
    }
  }, [baseMode]);

  useEffect(() => {
    try {
      localStorage.setItem(TRADERIE_KEY, JSON.stringify(traderie));
    } catch {
      /* 무시 */
    }
  }, [traderie]);

  useEffect(() => {
    try {
      localStorage.setItem(NARROW_KEY, narrowBy);
    } catch {
      /* 무시 */
    }
  }, [narrowBy]);

  // 주소에 탭 (감정은 생략)
  useEffect(() => writeUrlParam('tab', tab === 'appraise' ? '' : tab), [tab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
      if (!mod || e.shiftKey || e.altKey) return;
      // 한글 입력 중에도 되게 글자(key)가 아닌 자판 위치(code)로 본다
      const target = TABS[Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]) - 1];
      if (!target) return;
      e.preventDefault();
      setTab(target.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Esc: 설정이 열려 있으면 설정부터 닫는다. 감정 화면의 Esc(검색어 지우기)보다 먼저 받게 capture
  const settings = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!settings.current?.open || !isEscape(e) || isOpenSelect(document.activeElement)) return;
      e.preventDefault();
      settings.current.open = false;
      settings.current.querySelector('summary')?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <>
      <header className="top">
        <h1>줍줍</h1>
        <nav>
          {TABS.map((x, i) => (
            <button key={x.id} className={tab === x.id ? 'active' : ''} title={`${MOD_LABEL}${i + 1}`} onClick={() => setTab(x.id)}>
              {x.title}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        <HoldLanguageButton mode={baseMode} onHold={setHeldMode} />
        {/* 바깥을 누르면(포커스가 나가면) 닫는다. tabIndex: 패널 빈 곳을 눌러도 안 닫히게 */}
        <details
          ref={settings}
          className="settings"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
          }}
        >
          <summary>설정</summary>
          <div className="panel" tabIndex={-1}>
            {(['ladder', 'mode'] as const).map((k) => (
              <label key={k} className="setting">
                <span className="meta">{TRADERIE_SETTINGS[k].title}</span>
                <select value={traderie[k]} onChange={(e) => setTraderie(parseTraderieFilter({ ...traderie, [k]: e.target.value }))}>
                  {TRADERIE_SETTINGS[k].options.map((o) => (
                    <option key={o.value} value={o.value}>{o.title}</option>
                  ))}
                </select>
              </label>
            ))}
            <label className="setting">
              <span className="meta">{NARROW_SETTING.title}</span>
              <select value={narrowBy} onChange={(e) => setNarrowBy(parseNarrowBy(e.target.value))}>
                {NARROW_SETTING.options.map((o) => (
                  <option key={o.value} value={o.value}>{o.title}</option>
                ))}
              </select>
            </label>
            <label className="setting">
              <span className="meta">{LANGUAGE_SETTING}</span>
              <select value={baseMode} onChange={(e) => setBaseMode(parseDisplayMode(e.target.value, baseMode))}>
                {LANGUAGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.title}</option>
                ))}
              </select>
            </label>
            {summonKeys && <span className="meta">창 불러오기: {summonKeys}</span>}
            <span className="meta">{versionText(version, catalog.patch, import.meta.env.DEV)}</span>
            <UpdateCheckButton {...update} />
            <details className="meta font-notice">
              <summary>{FONT_NOTICE.title}</summary>
              {FONT_NOTICE.body.map((x) => <p key={x}>{x}</p>)}
            </details>
            <p className="meta image-notice">{IMAGE_NOTICE}</p>
          </div>
        </details>
      </header>
      <UpdateBanner {...update} />
      {error && <p className="err" style={{ padding: '0 20px' }}>규칙 불러오기 실패: {error}</p>}
      {rules === null ? (
        !error && <p className="muted" style={{ padding: '0 20px' }}>불러오는 중…</p>
      ) : tab === 'appraise' ? (
        <AppraiseView mode={mode} rules={rules} traderie={traderie} narrowBy={narrowBy} summoned={summoned} />
      ) : tab === 'filter' ? (
        <LootFilterView mode={mode} rules={rules} />
      ) : tab === 'gamble' ? (
        <GambleView mode={mode} />
      ) : tab === 'defense' ? (
        <DefenseView mode={mode} />
      ) : tab === 'drop' ? (
        <DropView mode={mode} />
      ) : (
        <FcrView mode={mode} />
      )}
      <CopyNotice />
    </>
  );
}
