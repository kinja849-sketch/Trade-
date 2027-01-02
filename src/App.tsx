import { AuthModal, type AuthModalMode } from './components/AuthModal';
import {
  AlarmClock,
  BarChart3,
  BookOpen,
  BrainCircuit,
  Camera,
  CandlestickChart,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FlaskConical,
  Lightbulb,
  Lock,
  LogIn,
  LogOut,
  Magnet,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Percent,
  Plus,
  Redo2,
  Rewind,
  Ruler,
  Search,
  Settings,
  Star,
  Sun,
  Trash2,
  TrendingDown,
  TrendingUp,
  Undo2,
  Unlock,
  Upload,
  X,
  Crosshair,
  Layers,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiChatPanel } from './components/AiChatPanel';
import { BacktesterView } from './components/BacktesterView';
import { BehaviorCoachView } from './components/BehaviorCoachView';
import { BottomTradingDock } from './components/BottomTradingDock';
import { DrawingToolbar } from './components/DrawingToolbar';
import { IndicatorSettingsModal } from './components/IndicatorSettingsModal';
import { IndicatorsModal } from './components/IndicatorsModal';
import { KnowledgeBaseView } from './components/KnowledgeBaseView';
import { OnboardingModal } from './components/OnboardingModal';
import { ReplaySimulatorBar } from './components/ReplaySimulatorBar';
import { ReplaySummaryModal } from './components/ReplaySummaryModal';
import { RightIconRail } from './components/RightIconRail';
import { SettingsView } from './components/SettingsView';
import { SymbolSearchModal } from './components/SymbolSearchModal';
import { TradeLedgerView } from './components/TradeLedgerView';
import {
  TradingViewChart,
  type ComputedCustomStudyClient,
  type TradingViewChartImperativeApi,
} from './components/TradingViewChart';
import { WatchlistAlertsDock } from './components/WatchlistAlertsDock';
import {
  onAuthUserChanged,
  signOutUser,
  type AppUser as User,
} from './lib/backend';
import {
  canInlineDocumentFile,
  readFileAsBase64,
  uploadFileInChunks,
} from './lib/chunkedUpload';
import { authFetch } from './lib/authFetch';
import { resolveUserRegion } from './lib/brokerCatalog';
import { evaluateCausalReplaySignal } from './lib/liveReplayEngine';
import {
  applyLiveTickToBarSeries,
  mergeRefreshedHistoryWithLiveBars,
} from './lib/liveTickBarEngine';
import {
  buildTopDownTimeframeCascade,
  resolveTraderTimeframeHierarchy,
  stepDownTimeframe,
} from './lib/marketStructureEngine';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_BEHAVIOR_PROFILE,
  DEFAULT_CHART_INDICATORS,
  DEFAULT_TRADING_SETTINGS,
  DEFAULT_WATCHLISTS,
  INITIAL_STRATEGIES,
  approveStrategyVersionInFirestore,
  closeTradeInFirestore,
  createBehaviorProposalToFirestore,
  createTradeInFirestore,
  deleteAlertFromFirestore,
  deleteBacktestFromFirestore,
  deleteKnowledgeDocFromFirestore,
  deleteStrategyFromFirestore,
  deleteWatchlistFromFirestore,
  ensureUserProfileAndSettings,
  fetchStrategyHistory,
  loadEvidenceCacheWithArtifactFromFirestore,
  loadIngestionJobWithSegmentsFromFirestore,
  loadIngestionJobsFromFirestore,
  migrateLegacyStrategyToV2,
  persistExtractedKnowledgeAtomically,
  recordStrategyAuditInFirestore,
  recordStrategyParityInFirestore,
  recordStrategyRevisionInFirestore,
  recordStrategyValidationInFirestore,
  recordTradingViewVerificationInFirestore,
  resolveBehaviorProposalInFirestore,
  saveAlertToFirestore,
  saveBacktestToFirestore,
  saveBehaviorProfileToFirestore,
  saveChatMessageToFirestore,
  saveEvidenceArtifactAndCacheToFirestore,
  saveStrategyToFirestore,
  saveUserTradingSettings,
  saveWatchlistToFirestore,
  saveWorkflowRunToFirestore,
  saveWorkspaceCommandAuditToFirestore,
  saveWorkspaceVisualsToFirestore,
  subscribeUserCollections,
  syncIngestionJobSegmentToFirestore,
  syncIngestionJobToFirestore,
  syncPaperOrderToFirestore,
  syncPaperTradingSessionToFirestore,
  updateAlertStatusInFirestore,
  updateKnowledgeDocAnalysisInFirestore,
  updateStrategyChartConfigInFirestore,
  updateStrategyParamsInFirestore,
  updateStrategyPineInFirestore,
  updateTradeBracketsInFirestore,
} from './lib/firestoreStore';
import {
  DEFAULT_AI_BREAKEVEN_CONFIG,
  DEFAULT_AI_TRAILING_STOP,
  detectPendingLimitSetupsOnBars,
  evaluateAiAgentCausalTimeline,
  evaluateAiAgentSignalOnBars,
  evaluateTopDownAnalysisSnapshot,
  evaluateTrailingStopStep,
  inferStrategyTrailingStopConfig,
  operationalizeStrategyForAiAgent,
} from './lib/aiTradingAgent';
import {
  buildProactiveNewsDayAlert,
  deriveNewsPolicyFromStrategy,
  evaluateForexFactoryNewsAtTime,
  generateVerifiedHistoricalMacroCalendar,
} from './lib/forexFactoryNews';
import { pineAtr } from './lib/canonicalStrategyIR';
import { applySavedPositionStyleDefaults, resolvePositionMetrics } from './lib/drawingEngine';
import {
  evaluatePendingOrderTrigger,
  inferOrderTypeFromPrice,
  type ActivePositionOverlayItem,
} from './lib/positionEngine';
import {
  buildPendingExtractionPayload,
  clearPendingPersistenceDraft,
  loadPendingPersistenceDraft,
} from './lib/atomicPersistence';
import {
  computeExecutionRestricted,
  computeHexFingerprint,
  inferTraderNameFromStrategy,
  makeDeterministicTraderId,
  mergeLocalCacheAsFallbackOnly,
  needsLegacyMigration,
  normalizeSourceKey,
} from './lib/strategyPersistence';
import {
  computeBacktestExecutionFingerprint,
  computeIsomorphicDatasetIdentity,
  doesBacktestOverlayMatchPane,
  resolveAccountCapital,
  resolveUnifiedBacktestConfig,
  validateBacktestEligibility,
} from './lib/backtestConfig';
import {
  ALL_TIMEFRAMES,
  TIMEFRAME_GROUPS,
  TIMEFRAME_SHORT_LABELS,
  TIMEFRAME_TO_UDF_RESOLUTION,
  type AgentStageNumber,
  type BacktestLifecycleState,
  type BacktestResult,
  type DeepDiveAnalysisReport,
  type ForexFactoryEvent,
  type TrailingStopConfig,
  type BehaviorProposal,
  type ChartAppearanceConfig,
  type ChartDrawing,
  type ChartIndicatorInstance,
  type ChartLayoutMode,
  type ChartStyle,
  type ChatMessage,
  type CompiledStrategySpec,
  type CustomWatchlist,
  type DrawingToolType,
  type IndicatorOverlayData,
  type IpLocationInfo,
  type MagnetMode,
  type PendingExtractionPersistencePayload,
  type PersistedIngestionJobRecord,
  type KnowledgeDocument,
  type MarketAnalysisReport,
  type MarketDataProvenance,
  type OHLCVBar,
  type OrderType,
  type PendingOrder,
  type PineCodeAuditReport,
  type PriceAlert,
  type ReplaySessionSummary,
  type ReplayTrade,
  type SessionStatusSnapshot,
  type StrategyParityReport,
  type ExternalTradingViewVerificationReport,
  type StrategyValidationReport,
  type StrategyVisualSpec,
  type Timeframe,
  type TradeRecord,
  type TraderBehaviorProfile,
  type TraderBehaviorReport,
  type TraderMethodologyProfile,
  type TraderProfile,
  type TradingSessionId,
  type TradingSettings,
  type TradingStrategy,
  type TradingViewSymbolMeta,
  type WorkflowRun,
} from './types/trading';

type WorkspaceTab = 'workspace' | 'knowledge' | 'backtester' | 'coach' | 'ledger' | 'settings';
type RightDrawerTab = 'none' | 'watchlist' | 'alerts' | 'order' | 'objects' | 'ai_chat';

interface RegionPreset {
  region: string;
  timezone: string;
  defaultSessions: TradingSessionId[];
}

interface ChartPaneConfig {
  id: string;
  symbol: string;
  timeframe: Timeframe;
}

const LOCAL_STORAGE_KEY = 'stratview_local_state_v4';
const TRADER_PROFILE_STORAGE_PREFIX = 'stratview_trader_profile_v1';
const WATCHLIST_PREFS_PREFIX = 'stratview_wl_prefs_v1';
const WL_CUSTOMIZED_PREFIX = 'stratview_wl_customized_v1';
const WORKSPACE_PREFS_PREFIX = 'stratview_workspace_v1';
const ALLOWED_MARKETS_PREFIX = 'stratview_allowed_markets_v1';
const FAV_TIMEFRAMES_PREFIX = 'stratview_fav_tfs_v1';
const STRATEGY_PINE_CACHE_KEY = 'stratview_pine_cache_v1';
const MANUAL_TZ_STORAGE_KEY = 'stratview_tz_manual_v1';

function getBrowserDefaultTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function readManualTimezoneFlag(): boolean {
  try {
    return localStorage.getItem(MANUAL_TZ_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeManualTimezoneFlag(isManual: boolean) {
  try {
    if (isManual) localStorage.setItem(MANUAL_TZ_STORAGE_KEY, '1');
    else localStorage.removeItem(MANUAL_TZ_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

const DEFAULT_FAVORITE_TIMEFRAMES: Timeframe[] = ['15m', '1h', '4h', '1d'];
const DEFAULT_PANES: ChartPaneConfig[] = [
  { id: 'pane-0', symbol: 'FX_IDC:EURUSD', timeframe: '1h' },
  { id: 'pane-1', symbol: 'CRYPTO:BTCUSD', timeframe: '1h' },
  { id: 'pane-2', symbol: 'NASDAQ:NVDA', timeframe: '1h' },
  { id: 'pane-3', symbol: 'SP:SPX', timeframe: '1h' },
];

interface StrategyPineCacheEntry {
  pineScript?: string;
  visualSpec?: StrategyVisualSpec;
  engineType?: TradingStrategy['engineType'];
  compilerSpec?: CompiledStrategySpec;
}

function readStrategyPineCache(): Record<string, StrategyPineCacheEntry> {
  try {
    const raw = localStorage.getItem(STRATEGY_PINE_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StrategyPineCacheEntry>) : {};
  } catch {
    return {};
  }
}

function writeStrategyPineMeta(keys: string[], entry: StrategyPineCacheEntry): void {
  try {
    const cache = readStrategyPineCache();
    for (const key of keys) {
      if (!key) continue;
      cache[key] = { ...cache[key], ...entry };
    }
    localStorage.setItem(STRATEGY_PINE_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota
  }
}

function hydrateStrategyPineMeta(s: TradingStrategy): TradingStrategy {
  const cache = readStrategyPineCache();
  const cached = cache[s.id] ?? cache[`name:${s.name}`];
  return mergeLocalCacheAsFallbackOnly(s, cached);
}

function readFavoriteTimeframes(uidKey: string): Timeframe[] {
  try {
    const raw = localStorage.getItem(`${FAV_TIMEFRAMES_PREFIX}:${uidKey}`);
    if (!raw) return DEFAULT_FAVORITE_TIMEFRAMES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_FAVORITE_TIMEFRAMES;
    const valid = parsed.filter((tf): tf is Timeframe => ALL_TIMEFRAMES.includes(tf as Timeframe));
    return valid.length > 0 ? valid : DEFAULT_FAVORITE_TIMEFRAMES;
  } catch {
    return DEFAULT_FAVORITE_TIMEFRAMES;
  }
}

function writeFavoriteTimeframes(uidKey: string, list: Timeframe[]): void {
  try {
    localStorage.setItem(`${FAV_TIMEFRAMES_PREFIX}:${uidKey}`, JSON.stringify(list));
  } catch {
    // ignore quota
  }
}

function parseTimeframeShortcut(raw: string): Timeframe | null {
  const clean = raw.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  const directMap: Record<string, Timeframe> = {
    '1': '1m',
    '1m': '1m',
    '2': '2m',
    '2m': '2m',
    '3': '3m',
    '3m': '3m',
    '5': '5m',
    '5m': '5m',
    '15': '15m',
    '15m': '15m',
    '30': '30m',
    '30m': '30m',
    '45': '45m',
    '45m': '45m',
    '60': '1h',
    '1h': '1h',
    '120': '2h',
    '2h': '2h',
    '180': '3h',
    '3h': '3h',
    '240': '4h',
    '4h': '4h',
    'd': '1d',
    '1d': '1d',
    'w': '1w',
    '1w': '1w',
    '1mo': '1M',
    '3mo': '3M',
    '6mo': '6M',
    '12mo': '12M',
    '1y': '12M',
  };
  if (clean === '1M' || clean === '3M' || clean === '6M' || clean === '12M') return clean;
  if (directMap[lower]) return directMap[lower];
  return null;
}

function readDeletedWatchlistIds(uidKey: string): string[] {
  try {
    const raw = localStorage.getItem(`${WATCHLIST_PREFS_PREFIX}:${uidKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeDeletedWatchlistIds(uidKey: string, ids: string[]): void {
  try {
    localStorage.setItem(`${WATCHLIST_PREFS_PREFIX}:${uidKey}`, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore quota
  }
}

function readSavedAllowedMarkets(uidKey: string): TradingSettings['allowedMarkets'] | null {
  try {
    const raw = localStorage.getItem(`${ALLOWED_MARKETS_PREFIX}:${uidKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as TradingSettings['allowedMarkets'];
    }
    return null;
  } catch {
    return null;
  }
}

function writeSavedAllowedMarkets(uidKey: string, markets: TradingSettings['allowedMarkets']): void {
  try {
    if (Array.isArray(markets) && markets.length > 0) {
      localStorage.setItem(`${ALLOWED_MARKETS_PREFIX}:${uidKey}`, JSON.stringify(markets));
    }
  } catch {
    // ignore quota
  }
}

function isWatchlistCustomized(uidKey: string): boolean {
  try {
    return localStorage.getItem(`${WL_CUSTOMIZED_PREFIX}:${uidKey}`) === '1';
  } catch {
    return false;
  }
}

function markWatchlistCustomized(uidKey: string): void {
  try {
    localStorage.setItem(`${WL_CUSTOMIZED_PREFIX}:${uidKey}`, '1');
  } catch {
    // ignore quota
  }
}

interface WorkspacePrefsPayload {
  panes?: ChartPaneConfig[];
  activePaneIdx?: number;
  layoutMode?: ChartLayoutMode;
  activeWatchlistId?: string;
  drawings?: ChartDrawing[];
  chartStyle?: ChartStyle;
  appearance?: ChartAppearanceConfig;
  indicators?: ChartIndicatorInstance[];
  darkMode?: boolean;
  stayInDrawingMode?: boolean;
  magnetEnabled?: boolean;
  magnetMode?: MagnetMode;
  drawingsLocked?: boolean;
  drawingsHidden?: boolean;
}

function readWorkspacePrefs(uidKey: string): WorkspacePrefsPayload | null {
  try {
    const raw = localStorage.getItem(`${WORKSPACE_PREFS_PREFIX}:${uidKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspacePrefsPayload;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeWorkspacePrefs(uidKey: string, payload: WorkspacePrefsPayload): void {
  try {
    localStorage.setItem(`${WORKSPACE_PREFS_PREFIX}:${uidKey}`, JSON.stringify(payload));
  } catch {
    // ignore quota
  }
}

const DEFAULT_TRADER_PROFILE: TraderProfile = {
  preferredName: '',
  traderType: 'intraday',
  tradesPerDay: 3,
  targetRr: 2,
  riskPerTradePct: 1,
  fictionalCapital: 200,
  allowedMarkets: ['forex', 'crypto', 'stocks', 'futures'],
  activeSessions: ['london', 'new_york'],
  detectedLocation: null,
  onboardingCompleted: false,
  updatedAt: new Date(0).toISOString(),
};

function normalizeStrategyEngine(s: TradingStrategy): TradingStrategy {
  const text = `${s.name} ${s.methodology} ${s.description} ${s.entryRules.join(' ')}`.toLowerCase();
  const explicitlyForbidsMa =
    /\b(no|without|avoid|zero|pure|naked)\s+(?:\w+\s+){0,2}(ema|sma|moving average|ma|indicator)/i.test(
      text,
    ) || /\bpure price action\b|\bnaked chart\b/.test(text);
  const hasExplicitMaRule = /\b(\d+\s*[- ]?(?:ema|sma|wma)|ema\s*\(\d+\)|sma\s*\(\d+\)|ema crossover|moving average crossover)\b/i.test(
    text,
  );
  const isPriceActionConcept =
    /\b(price action|top[- ]?down|htf|ltf|smc|smart money|ict|order block|fair value gap|fvg|break of structure|bos|choch|change of character|liquidity sweep|supply and demand|support and resistance|support\/resistance|key level|key zone|zone|breaker|candlestick|pin bar|engulfing|market structure)\b/i.test(
      text,
    );
  if (explicitlyForbidsMa || (isPriceActionConcept && !hasExplicitMaRule)) {
    return s.engineType === 'price_action' ? s : { ...s, engineType: 'price_action' };
  }
  return s;
}

export default function App() {
  const initialGuestPrefsEarly = useMemo(() => readWorkspacePrefs('guest'), []);
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    typeof initialGuestPrefsEarly?.darkMode === 'boolean' ? initialGuestPrefsEarly.darkMode : true,
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('workspace');
  const [rightDrawer, setRightDrawer] = useState<RightDrawerTab>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'watchlist' : 'none',
  );
  const [aiHealth, setAiHealth] = useState<{ ok: boolean; model?: string; checked: boolean }>({
    ok: false,
    checked: false,
  });

  useEffect(() => {
    let active = true;
    fetch('/api/ai/health')
      .then((r) => r.json())
      .then((d: { ok?: boolean; model?: string }) => {
        if (active) setAiHealth({ ok: Boolean(d?.ok), model: d?.model, checked: true });
      })
      .catch(() => {
        if (active) setAiHealth({ ok: false, checked: true });
      });
    return () => {
      active = false;
    };
  }, []);
  const [headerPopover, setHeaderPopover] = useState<{
    id: 'tv' | 'tf' | 'style' | 'layout' | 'save';
    top: number;
    left: number;
    alignRight?: boolean;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const headerPopoverRef = useRef<HTMLDivElement | null>(null);
  const deletedWatchlistIdsRef = useRef<Set<string>>(new Set());
  const migratedStrategyIdsRef = useRef<Set<string>>(new Set());
  const refetchingHistoryKeysRef = useRef<Map<string, number>>(new Map());
  const workspaceHydratedUidRef = useRef<string | null>(null);
  const prevAuthUidRef = useRef<string | null>(null);

  // Auth & Firestore Readiness
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('sign-in');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [persistenceWarning, setPersistenceWarning] = useState<PendingExtractionPersistencePayload | null>(null);
  const [retryingPersistence, setRetryingPersistence] = useState(false);
  const [, setCloudIngestionJobs] = useState<PersistedIngestionJobRecord[]>([]);

  const handleRetryPersistence = async () => {
    if (!persistenceWarning || !user?.uid || retryingPersistence) return;
    setRetryingPersistence(true);
    try {
      const saved = await persistExtractedKnowledgeAtomically(user.uid, persistenceWarning, {
        persistKnowledgeDoc: Boolean(persistenceWarning.docId),
        changeNote: `Extracted and persisted from ${persistenceWarning.docData.title}`,
      });
      migratedStrategyIdsRef.current.add(saved.strategyId);
      setActiveStrategyId(saved.strategyId);
      setPersistenceWarning(null);
      clearPendingPersistenceDraft(user.uid);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPersistenceWarning((prev) =>
        prev ? { ...prev, lastError: msg, attemptCount: (prev.attemptCount || 0) + 1 } : prev,
      );
      console.error('Retry persistence failed:', err);
    } finally {
      setRetryingPersistence(false);
    }
  };

  // Market & Supercharts State (hydrated from saved workspace prefs immediately to prevent refresh reset)
  const initialWorkspacePrefs = useMemo(() => readWorkspacePrefs('guest'), []);
  const [symbols, setSymbols] = useState<TradingViewSymbolMeta[]>([]);
  const [layoutMode, setLayoutMode] = useState<ChartLayoutMode>(() =>
    initialWorkspacePrefs?.layoutMode &&
    (['1x1', '2x1', '2x2'] as ChartLayoutMode[]).includes(initialWorkspacePrefs.layoutMode)
      ? initialWorkspacePrefs.layoutMode
      : '1x1',
  );
  const [activePaneIdx, setActivePaneIdx] = useState(() =>
    typeof initialWorkspacePrefs?.activePaneIdx === 'number' &&
    initialWorkspacePrefs.activePaneIdx >= 0 &&
    initialWorkspacePrefs.activePaneIdx < 4
      ? initialWorkspacePrefs.activePaneIdx
      : 0,
  );
  const [panes, setPanes] = useState<ChartPaneConfig[]>(() => {
    if (
      Array.isArray(initialWorkspacePrefs?.panes) &&
      initialWorkspacePrefs.panes.length === 4 &&
      initialWorkspacePrefs.panes.every((p) => typeof p?.symbol === 'string' && typeof p?.timeframe === 'string')
    ) {
      return initialWorkspacePrefs.panes;
    }
    return DEFAULT_PANES;
  });

  const activePane = panes[activePaneIdx] ?? panes[0];
  const activeSymbol = activePane.symbol;
  const timeframe = activePane.timeframe;

  const setActiveSymbol = useCallback(
    (sym: string) => {
      setPanes((prev) =>
        prev.map((p, idx) => (idx === activePaneIdx ? { ...p, symbol: sym } : p)),
      );
    },
    [activePaneIdx],
  );

  const setTimeframe = useCallback(
    (tf: Timeframe) => {
      setPanes((prev) =>
        prev.map((p, idx) => (idx === activePaneIdx ? { ...p, timeframe: tf } : p)),
      );
    },
    [activePaneIdx],
  );

  const [favoriteTimeframes, setFavoriteTimeframes] = useState<Timeframe[]>(() =>
    readFavoriteTimeframes('guest'),
  );
  const [tfSearchQuery, setTfSearchQuery] = useState('');

  const toggleFavoriteTimeframe = useCallback(
    (tf: Timeframe) => {
      setFavoriteTimeframes((prev) => {
        const exists = prev.includes(tf);
        const next = exists
          ? prev.length > 1
            ? prev.filter((item) => item !== tf)
            : prev
          : ALL_TIMEFRAMES.filter((item) => item === tf || prev.includes(item));
        writeFavoriteTimeframes(user?.uid || 'guest', next);
        return next;
      });
    },
    [user?.uid],
  );

  const pinnedTopBarTimeframes = useMemo(() => {
    const pinned = ALL_TIMEFRAMES.filter((tf) => favoriteTimeframes.includes(tf) || tf === timeframe);
    return pinned.length > 0 ? pinned : [timeframe];
  }, [favoriteTimeframes, timeframe]);

  const [barsByKey, setBarsByKey] = useState<Record<string, OHLCVBar[]>>({});
  const [provenanceByKey, setProvenanceByKey] = useState<Record<string, MarketDataProvenance>>({});
  const [overlays, setOverlays] = useState<IndicatorOverlayData | null>(null);
  const [customStudies, setCustomStudies] = useState<ComputedCustomStudyClient[]>([]);
  const [marketAnalysis, setMarketAnalysis] = useState<MarketAnalysisReport | null>(null);
  const [chartMode, setChartMode] = useState<'strategy' | 'tradingview_widget'>('strategy');
  const [chartStyle, setChartStyle] = useState<ChartStyle>(() =>
    initialWorkspacePrefs?.chartStyle &&
    (['candles', 'hollow_candles', 'heikin_ashi', 'bars', 'line', 'area', 'baseline'] as ChartStyle[]).includes(
      initialWorkspacePrefs.chartStyle,
    )
      ? initialWorkspacePrefs.chartStyle
      : 'candles',
  );
  const [appearance, setAppearance] = useState<ChartAppearanceConfig>(() => {
    const saved = initialWorkspacePrefs?.appearance;
    if (!saved) return DEFAULT_APPEARANCE;
    const baseGrid = typeof saved.showGrid === 'boolean' ? saved.showGrid : true;
    return {
      ...DEFAULT_APPEARANCE,
      ...saved,
      showVertGrid: typeof saved.showVertGrid === 'boolean' ? saved.showVertGrid : baseGrid,
      showHorzGrid: typeof saved.showHorzGrid === 'boolean' ? saved.showHorzGrid : baseGrid,
    };
  });
  const [indicators, setIndicators] = useState<ChartIndicatorInstance[]>(() =>
    Array.isArray(initialWorkspacePrefs?.indicators)
      ? initialWorkspacePrefs.indicators
      : DEFAULT_CHART_INDICATORS,
  );
  const chartApiRef = useRef<TradingViewChartImperativeApi | null>(null);
  const [activeTool, setActiveTool] = useState<DrawingToolType>('cursor');
  const [magnetMode, setMagnetMode] = useState<MagnetMode>(() =>
    initialWorkspacePrefs?.magnetMode ??
    (initialWorkspacePrefs?.magnetEnabled ? 'weak' : 'off'),
  );
  const [stayInDrawingMode, setStayInDrawingMode] = useState<boolean>(() =>
    Boolean(initialWorkspacePrefs?.stayInDrawingMode),
  );
  const [drawingsLocked, setDrawingsLocked] = useState<boolean>(() =>
    Boolean(initialWorkspacePrefs?.drawingsLocked),
  );
  const [drawingsHidden, setDrawingsHidden] = useState<boolean>(() =>
    Boolean(initialWorkspacePrefs?.drawingsHidden),
  );
  const [drawings, setDrawings] = useState<ChartDrawing[]>(() =>
    Array.isArray(initialWorkspacePrefs?.drawings) ? initialWorkspacePrefs.drawings : [],
  );
  const [drawingUndoStack, setDrawingUndoStack] = useState<ChartDrawing[][]>([]);
  const [drawingRedoStack, setDrawingRedoStack] = useState<ChartDrawing[][]>([]);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [openSettingsDrawingId, setOpenSettingsDrawingId] = useState<string | null>(null);
  const [favoriteTools, setFavoriteTools] = useState<DrawingToolType[]>([
    'trendline',
    'horizontal',
    'fib',
    'long_pos',
    'short_pos',
    'rect',
  ]);
  const [showFavoritesToolbar, setShowFavoritesToolbar] = useState(false);
  const [loadingChart, setLoadingChart] = useState(false);
  const [loadingMoreByKey, setLoadingMoreByKey] = useState<Record<string, boolean>>({});
  const [pendingRangeZoom, setPendingRangeZoom] = useState<{
    nonce: number;
    daysBack?: number | 'all';
    targetDateSec?: number;
  } | null>(null);
  const [focusTimestamp, setFocusTimestamp] = useState<number | null>(null);
  const [currentPrices, setCurrentPrices] = useState<Record<string, number>>({});
  const [quotesBySymbol, setQuotesBySymbol] = useState<
    Record<string, { price: number; change?: number; changePct: number }>
  >({});

  // Trader Onboarding & Real IP Location State
  const [traderProfile, setTraderProfile] = useState<TraderProfile>(DEFAULT_TRADER_PROFILE);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);

  // Bar Replay & Persistent Multi-Timeframe Practice Simulator State
  const [replayMode, setReplayMode] = useState<'idle' | 'selecting' | 'playing'>('idle');
  const [replayTime, setReplayTime] = useState<number | null>(null);
  const [replayStartTime, setReplayStartTime] = useState<number | null>(null);
  const [replayTimeframesUsed, setReplayTimeframesUsed] = useState<Timeframe[]>(['1h']);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<number>(1);
  const [replayTrades, setReplayTrades] = useState<ReplayTrade[]>([]);
  const [replayStartingCapital, setReplayStartingCapital] = useState<number>(200);
  const [replayEquity, setReplayEquity] = useState<number>(200);
  const [replaySummaryOpen, setReplaySummaryOpen] = useState(false);
  const [lastReplaySummary, setLastReplaySummary] = useState<ReplaySessionSummary | null>(null);
  const [replayPresetLoading, setReplayPresetLoading] = useState(false);
  const [replayPresetNotice, setReplayPresetNotice] = useState<string | null>(null);
  const [backtesterInitialPreset, setBacktesterInitialPreset] = useState<
    '1M' | '2M' | '6M' | '1Y' | '2Y' | '3Y' | '5Y' | 'ALL'
  >('1Y');
  const [externalTesterSubTab, setExternalTesterSubTab] = useState<{
    tab: 'overview' | 'log' | 'history';
    nonce: number;
  } | null>(null);
  const [aiReplayStatus, setAiReplayStatus] = useState<string | null>(null);
  const [aiNewsAlertBanner, setAiNewsAlertBanner] = useState<{
    severity: 'danger' | 'warning' | 'info';
    headline: string;
  } | null>(null);
  const [aiOrderPreview, setAiOrderPreview] = useState<{
    side: 'LONG' | 'SHORT';
    orderType?: OrderType;
    entryPrice?: string;
    stopLoss: string;
    takeProfit: string;
    riskPct: number;
    actionLabel: string;
    focusedControl?: 'buy_btn' | 'sell_btn' | 'submit_order_btn' | null;
  } | null>(null);
  const [aiFocusedControl, setAiFocusedControl] = useState<
    'replay_btn' | 'period_selector' | 'step_btn' | null
  >(null);
  const aiReplayTokenRef = useRef(0);
  const replaySpeedRef = useRef<number>(1);
  const replayPlayingRef = useRef<boolean>(false);
  const replayModeRef = useRef<'idle' | 'selecting' | 'playing'>('idle');
  replayModeRef.current = replayMode;
  const replayTimeRef = useRef<number | null>(null);
  replayTimeRef.current = replayTime;
  const replayStartTimeRef = useRef<number | null>(null);
  replayStartTimeRef.current = replayStartTime;
  const activePaneKeysRef = useRef<Set<string>>(new Set());
  activePaneKeysRef.current = new Set(panes.map((p) => `${p.symbol}:${p.timeframe}`));
  const [autoTradeEnabled, setAutoTradeEnabled] = useState<boolean>(false);
  const [trailingStopConfig, setTrailingStopConfig] = useState<TrailingStopConfig>(() => ({
    enabled: false,
    mode: 'off',
    triggerRr: 1.0,
    lockRr: 0.05,
    trailAtrMult: 1.25,
    swingLookback: 5,
  }));
  const [showEconomicNews, setShowEconomicNews] = useState<boolean>(true);
  const [forexFactoryBySymbol, setForexFactoryBySymbol] = useState<
    Record<string, ForexFactoryEvent[]>
  >({});
  const baseHistoricalHighImpactNews = useMemo(
    () => generateVerifiedHistoricalMacroCalendar(2024, 2026).filter((e) => e.impact === 'High'),
    [],
  );
  const trailingStopConfigRef = useRef<TrailingStopConfig>(trailingStopConfig);
  trailingStopConfigRef.current = trailingStopConfig;
  const activePaperSessionIdRef = useRef<string | null>(null);
  const lastAutoTradeBarKeyRef = useRef<string>('');
  const autoEnterInFlightRef = useRef<boolean>(false);
  const autoCloseInFlightRef = useRef<Set<string>>(new Set());
  const autoTrailInFlightRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    replaySpeedRef.current = replaySpeed;
  }, [replaySpeed]);

  useEffect(() => {
    replayPlayingRef.current = replayPlaying;
  }, [replayPlaying]);

  // Modals & Bottom Dock (closed by default so chart keeps full TradingView height)
  const [symbolSearchOpen, setSymbolSearchOpen] = useState(false);
  const [indicatorsModalOpen, setIndicatorsModalOpen] = useState(false);
  const [indicatorsModalTab, setIndicatorsModalTab] = useState<'studies' | 'appearance'>('studies');
  const [editingIndicatorId, setEditingIndicatorId] = useState<string | null>(null);
  const [bottomDockOpen, setBottomDockOpen] = useState(false);
  const [bottomDockTab, setBottomDockTab] = useState<'pine' | 'screener' | 'tester' | 'trading'>(
    'pine',
  );
  const [externalPineDraft, setExternalPineDraft] = useState<{
    code: string;
    title: string;
    nonce: number;
  } | null>(null);

  // Persistent Platform State (Strategies strictly empty until uploaded from PDF/book/YouTube/Pine)
  const [settings, setSettings] = useState<TradingSettings>(() => ({
    ...DEFAULT_TRADING_SETTINGS,
    timezone: getBrowserDefaultTimezone(),
    region: getBrowserDefaultTimezone(),
  }));
  const [sessionStatus, setSessionStatus] = useState<SessionStatusSnapshot | null>(null);
  const [regionPresets, setRegionPresets] = useState<RegionPreset[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [strategies, setStrategies] = useState<TradingStrategy[]>(INITIAL_STRATEGIES);
  const [traders, setTraders] = useState<TraderMethodologyProfile[]>([]);
  const [activeStrategyId, setActiveStrategyId] = useState<string>('');
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const pendingOrdersRef = useRef<PendingOrder[]>([]);
  pendingOrdersRef.current = pendingOrders;
  const pendingOrderTriggerInFlightRef = useRef<Set<string>>(new Set());
  const [positionToast, setPositionToast] = useState<string | null>(null);
  const showPositionToast = useCallback((msg: string) => {
    setPositionToast(msg);
    window.setTimeout(() => {
      setPositionToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [backtestHistory, setBacktestHistory] = useState<BacktestResult[]>(() => {
    try {
      const raw = window.localStorage.getItem('stratview.backtest_history.v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 40);
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [latestBacktest, setLatestBacktest] = useState<BacktestResult | null>(null);
  const [selectedBrokerId, setSelectedBrokerId] = useState<import('./types/trading').BrokerProviderId>('paper');
  const [brokersCatalog, setBrokersCatalog] = useState<import('./types/trading').BrokerProfile[]>([]);
  const [requestedBrokerConnect, setRequestedBrokerConnect] = useState<{
    brokerId: import('./types/trading').BrokerProviderId;
    nonce: number;
  } | null>(null);
  const autoTradeSessionStrategyIdRef = useRef<string>('');
  const visualsHydratedFromCloudRef = useRef<boolean>(false);
  const [overlayBacktestOnChart, setOverlayBacktestOnChart] = useState(false);
  const [backtestLifecycle, setBacktestLifecycle] = useState<BacktestLifecycleState>('idle');
  const [backtestStatusMessage, setBacktestStatusMessage] = useState<string | null>(null);
  const [backtestError, setBacktestError] = useState<string | null>(null);
  const [backtestRetryNonce, setBacktestRetryNonce] = useState(0);
  const completedBacktestCacheRef = useRef<Map<string, BacktestResult>>(new Map());
  const inFlightBacktestFpRef = useRef<string>('');
  const htfInFlightKeysRef = useRef<Set<string>>(new Set());
  const htfRetryCountRef = useRef<Map<string, number>>(new Map());
  const barsByKeyRef = useRef<Record<string, OHLCVBar[]>>({});
  barsByKeyRef.current = barsByKey;
  const symbolsByIdRef = useRef<Map<string, TradingViewSymbolMeta>>(new Map());
  symbolsByIdRef.current = useMemo(() => new Map(symbols.map((s) => [s.symbol, s])), [symbols]);
  const lastSseTickAtRef = useRef<number>(0);
  const defaultUnifiedCapital = useMemo(
    () => resolveAccountCapital(traderProfile).initialCapital,
    [traderProfile],
  );
  const defaultRiskPerTradePct = settings.riskPerTradePct || traderProfile.riskPerTradePct || 1;
  const [watchlists, setWatchlists] = useState<CustomWatchlist[]>(DEFAULT_WATCHLISTS);
  const [activeWatchlistId, setActiveWatchlistId] = useState<string>(DEFAULT_WATCHLISTS[0].id);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);

  // Behavior & Multi-Agent State
  const [behaviorProfile, setBehaviorProfile] = useState<TraderBehaviorProfile>(
    DEFAULT_BEHAVIOR_PROFILE,
  );
  const [behaviorReport, setBehaviorReport] = useState<TraderBehaviorReport | null>(null);
  const [proposals, setProposals] = useState<BehaviorProposal[]>([]);
  const [workflowRuns, setWorkflowRuns] = useState<WorkflowRun[]>([]);
  const [analyzingBehavior, setAnalyzingBehavior] = useState(false);

  const activeBars = useMemo(
    () => barsByKey[`${activeSymbol}:${timeframe}`] ?? [],
    [barsByKey, activeSymbol, timeframe],
  );

  // Dynamic index aligned to the timestamp anchor so switching timeframes keeps replay intact
  const replayIndex = useMemo(() => {
    if (activeBars.length === 0) return 0;
    if (replayTime === null) return activeBars.length - 1;
    let idx = 0;
    for (let i = 0; i < activeBars.length; i++) {
      if (activeBars[i].time <= replayTime) idx = i;
      else break;
    }
    return idx;
  }, [activeBars, replayTime]);

  const currentReplayBar = activeBars[replayIndex] ?? null;
  const openReplayTrade = useMemo(
    () => replayTrades.find((t) => t.status === 'OPEN') ?? null,
    [replayTrades],
  );

  // Close fixed header popovers on outside click, Escape, or resize
  useEffect(() => {
    if (!headerPopover) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        headerPopoverRef.current?.contains(target) ||
        headerRef.current?.contains(target)
      ) {
        return;
      }
      setHeaderPopover(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeaderPopover(null);
    };
    const onResize = () => setHeaderPopover(null);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [headerPopover]);

  const resolvedUserRegion = useMemo(
    () =>
      resolveUserRegion({
        countryCode: traderProfile.detectedLocation?.countryCode,
        timezone: settings.timezone,
        regionLabel: settings.region,
      }),
    [traderProfile.detectedLocation?.countryCode, settings.timezone, settings.region],
  );

  // Fetch TradingView-style broker catalog filtered for the user's region & auth state
  useEffect(() => {
    let cancelled = false;
    authFetch(`/api/brokers/catalog?region=${encodeURIComponent(resolvedUserRegion.region)}`)
      .then((r) => r.json())
      .then((json: { brokers?: import('./types/trading').BrokerProfile[] }) => {
        if (!cancelled && Array.isArray(json.brokers)) {
          setBrokersCatalog(json.brokers);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, resolvedUserRegion.region]);

  const handleSelectSymbolWithBroker = useCallback(
    (nextSymbol: string, brokerId?: import('./types/trading').BrokerProviderId) => {
      const clean = nextSymbol.trim().toUpperCase();
      // Ensure dynamically chosen broker-scoped symbols (e.g. FXCM:EURUSD, IBKR:AAPL, TRADOVATE:ES1!) exist in symbols state
      setSymbols((prev) => {
        if (prev.some((s) => s.symbol.toUpperCase() === clean)) return prev;
        const parts = clean.split(':');
        const exch = parts.length > 1 ? parts[0] : 'MARKET';
        const rawTicker = parts.length > 1 ? parts[1] : parts[0];
        const baseMatch = prev.find(
          (s) => s.name.toUpperCase() === rawTicker || s.name.toUpperCase() === rawTicker.replace(/USDT$/i, 'USD'),
        );
        if (baseMatch) {
          return [
            ...prev,
            {
              ...baseMatch,
              symbol: clean,
              ticker: clean,
              name: rawTicker,
              exchange: exch,
              description: `${baseMatch.description} (${exch})`,
            },
          ];
        }
        return prev;
      });
      setActiveSymbol(clean);
      setOverlayBacktestOnChart(false);
      if (brokerId) setSelectedBrokerId(brokerId);
    },
    [],
  );

  const handleConnectBrokerForSymbol = useCallback(
    (nextSymbol: string, brokerId: import('./types/trading').BrokerProviderId) => {
      handleSelectSymbolWithBroker(nextSymbol, brokerId);
      setActiveTab('workspace');
      setBottomDockTab('trading');
      setBottomDockOpen(true);
      setRequestedBrokerConnect({ brokerId, nonce: Date.now() });
    },
    [handleSelectSymbolWithBroker],
  );

  // Sync dark class
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Load local preview state when signed out (respecting deleted watchlists & saved allowedMarkets)
  useEffect(() => {
    try {
      const deletedIds = new Set(readDeletedWatchlistIds('guest'));
      deletedWatchlistIdsRef.current = deletedIds;
      const savedMarkets = readSavedAllowedMarkets('guest');
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.settings || savedMarkets) {
          const loadedMarkets =
            savedMarkets ??
            (Array.isArray(parsed.settings?.allowedMarkets) && parsed.settings.allowedMarkets.length > 0
              ? parsed.settings.allowedMarkets
              : DEFAULT_TRADER_PROFILE.allowedMarkets);
          const isManualTz = readManualTimezoneFlag();
          const loadedTz = parsed.settings?.timezone;
          const resolvedTz =
            isManualTz || (loadedTz && loadedTz !== DEFAULT_TRADING_SETTINGS.timezone)
              ? loadedTz || getBrowserDefaultTimezone()
              : getBrowserDefaultTimezone();
          setSettings({
            ...DEFAULT_TRADING_SETTINGS,
            ...(parsed.settings || {}),
            timezone: resolvedTz,
            allowedMarkets: loadedMarkets,
          });
        }
        if (Array.isArray(parsed.documents)) setDocuments(parsed.documents);
        if (Array.isArray(parsed.strategies)) {
          const normalized = parsed.strategies.map((s: TradingStrategy) =>
            hydrateStrategyPineMeta(normalizeStrategyEngine(s)),
          );
          setStrategies(normalized);
          if (normalized.length > 0 && parsed.activeStrategyId) {
            setActiveStrategyId(parsed.activeStrategyId);
          }
        }
        if (Array.isArray(parsed.trades)) setTrades(parsed.trades);
        if (Array.isArray(parsed.pendingOrders)) {
          setPendingOrders(
            parsed.pendingOrders.filter((o: PendingOrder) => o && o.mode === 'live'),
          );
        }
        if (Array.isArray(parsed.messages)) setMessages(parsed.messages);
        if (Array.isArray(parsed.watchlists)) {
          const filtered = parsed.watchlists.filter((w: CustomWatchlist) => !deletedIds.has(w.id));
          setWatchlists(filtered);
          if (filtered.length > 0) {
            setActiveWatchlistId((prev) =>
              filtered.some((w: CustomWatchlist) => w.id === prev) ? prev : filtered[0].id,
            );
          }
        } else if (isWatchlistCustomized('guest')) {
          setWatchlists([]);
          setActiveWatchlistId('');
        } else if (deletedIds.size > 0) {
          const filteredDefaults = DEFAULT_WATCHLISTS.filter((w) => !deletedIds.has(w.id));
          setWatchlists(filteredDefaults);
          if (filteredDefaults.length > 0) setActiveWatchlistId(filteredDefaults[0].id);
        }
        if (Array.isArray(parsed.alerts)) setAlerts(parsed.alerts);
        if (Array.isArray(parsed.drawings) && parsed.drawings.length > 0) {
          setDrawings((prev) => (prev.length > 0 ? prev : parsed.drawings));
        }
        if (parsed.behaviorProfile) setBehaviorProfile(parsed.behaviorProfile);
        if (Array.isArray(parsed.proposals)) setProposals(parsed.proposals);
      } else if (savedMarkets) {
        setSettings((prev) => ({ ...prev, allowedMarkets: savedMarkets }));
      }
    } catch {
      // ignore local storage issues
    }
  }, []);

  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify({
          settings,
          documents,
          strategies,
          activeStrategyId,
          trades,
          pendingOrders: pendingOrders.filter((o) => o.mode === 'live'),
          messages: messages.slice(-60),
          watchlists,
          alerts,
          drawings,
          behaviorProfile,
          proposals,
        }),
      );
    } catch {
      // ignore quota
    }
  }, [
    user,
    settings,
    documents,
    strategies,
    activeStrategyId,
    trades,
    pendingOrders,
    messages,
    watchlists,
    alerts,
    drawings,
    behaviorProfile,
    proposals,
  ]);

  // Hydrate & Persist per-user workspace preferences (chart style, appearance, indicators, symbols, layouts, active watchlist, drawings, drawing toggles)
  useEffect(() => {
    if (!authReady) return;
    const uidKey = user?.uid || 'guest';
    const saved = readWorkspacePrefs(uidKey);
    if (saved) {
      if (
        Array.isArray(saved.panes) &&
        saved.panes.length === 4 &&
        saved.panes.every((p) => typeof p?.symbol === 'string' && typeof p?.timeframe === 'string')
      ) {
        setPanes(saved.panes);
      }
      if (saved.layoutMode && (['1x1', '2x1', '2x2'] as ChartLayoutMode[]).includes(saved.layoutMode)) {
        setLayoutMode(saved.layoutMode);
      }
      if (typeof saved.activePaneIdx === 'number' && saved.activePaneIdx >= 0 && saved.activePaneIdx < 4) {
        setActivePaneIdx(saved.activePaneIdx);
      }
      if (typeof saved.activeWatchlistId === 'string' && saved.activeWatchlistId) {
        setActiveWatchlistId(saved.activeWatchlistId);
      }
      if (Array.isArray(saved.drawings)) {
        setDrawings(saved.drawings);
      }
      if (
        saved.chartStyle &&
        (['candles', 'hollow_candles', 'heikin_ashi', 'bars', 'line', 'area', 'baseline'] as ChartStyle[]).includes(saved.chartStyle)
      ) {
        setChartStyle(saved.chartStyle);
      }
      if (saved.appearance && typeof saved.appearance === 'object') {
        const baseGrid = typeof saved.appearance.showGrid === 'boolean' ? saved.appearance.showGrid : true;
        setAppearance({
          ...DEFAULT_APPEARANCE,
          ...saved.appearance,
          showVertGrid:
            typeof saved.appearance.showVertGrid === 'boolean'
              ? saved.appearance.showVertGrid
              : baseGrid,
          showHorzGrid:
            typeof saved.appearance.showHorzGrid === 'boolean'
              ? saved.appearance.showHorzGrid
              : baseGrid,
        });
      }
      if (Array.isArray(saved.indicators)) {
        setIndicators(saved.indicators);
      }
      if (typeof saved.darkMode === 'boolean') setDarkMode(saved.darkMode);
      if (typeof saved.stayInDrawingMode === 'boolean') setStayInDrawingMode(saved.stayInDrawingMode);
      if (saved.magnetMode === 'off' || saved.magnetMode === 'weak' || saved.magnetMode === 'strong') {
        setMagnetMode(saved.magnetMode);
      } else if (typeof saved.magnetEnabled === 'boolean') {
        setMagnetMode(saved.magnetEnabled ? 'weak' : 'off');
      }
      if (typeof saved.drawingsLocked === 'boolean') setDrawingsLocked(saved.drawingsLocked);
      if (typeof saved.drawingsHidden === 'boolean') setDrawingsHidden(saved.drawingsHidden);
    }
    workspaceHydratedUidRef.current = uidKey;
  }, [authReady, user?.uid]);

  useEffect(() => {
    if (!authReady) return;
    const uidKey = user?.uid || 'guest';
    if (workspaceHydratedUidRef.current !== uidKey) return;
    writeWorkspacePrefs(uidKey, {
      panes,
      activePaneIdx,
      layoutMode,
      activeWatchlistId,
      drawings,
      chartStyle,
      appearance,
      indicators,
      darkMode,
      stayInDrawingMode,
      magnetEnabled: magnetMode !== 'off',
      magnetMode,
      drawingsLocked,
      drawingsHidden,
    });
  }, [
    authReady,
    user?.uid,
    panes,
    activePaneIdx,
    layoutMode,
    activeWatchlistId,
    drawings,
    chartStyle,
    appearance,
    indicators,
    darkMode,
    stayInDrawingMode,
    magnetMode,
    drawingsLocked,
    drawingsHidden,
  ]);

  // Load Trader Profile & Favorite Timeframes (per-user UID or guest) & auto-open onboarding on first visit
  useEffect(() => {
    if (!authReady) return;
    const uidKey = user?.uid || 'guest';
    setFavoriteTimeframes(readFavoriteTimeframes(uidKey));
    const key = `${TRADER_PROFILE_STORAGE_PREFIX}:${uidKey}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<TraderProfile>;
        const merged: TraderProfile = {
          ...DEFAULT_TRADER_PROFILE,
          ...parsed,
          preferredName: parsed.preferredName || user?.displayName || '',
        };
        setTraderProfile(merged);
        setReplayStartingCapital(merged.fictionalCapital || 200);
        setReplayEquity(merged.fictionalCapital || 200);
        if (!merged.onboardingCompleted) setOnboardingOpen(true);
      } else {
        const initial: TraderProfile = {
          ...DEFAULT_TRADER_PROFILE,
          preferredName: user?.displayName || '',
        };
        setTraderProfile(initial);
        setReplayStartingCapital(initial.fictionalCapital);
        setReplayEquity(initial.fictionalCapital);
        setOnboardingOpen(true);
      }
    } catch {
      setOnboardingOpen(true);
    }
  }, [authReady, user?.uid, user?.displayName]);

  // Real-time IP Geolocation detector (browser ipwho.is FIRST so Cloud Run proxy IP is never used!)
  const detectIpLocation = useCallback(async (applyToSettings = true): Promise<IpLocationInfo | null> => {
    setDetectingLocation(true);
    try {
      let loc: IpLocationInfo | null = null;
      // 1. Direct browser lookup sees the user's actual public ISP IP
      try {
        const browserGeo = await fetch('https://ipwho.is/');
        if (browserGeo.ok) {
          const data = (await browserGeo.json()) as {
            success?: boolean;
            ip?: string;
            city?: string;
            region?: string;
            country?: string;
            country_code?: string;
            timezone?: { id?: string } | string;
            latitude?: number;
            longitude?: number;
            connection?: { isp?: string; org?: string };
          };
          if (data && data.success !== false && data.ip) {
            const tz =
              typeof data.timezone === 'string'
                ? data.timezone
                : data.timezone?.id || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
            loc = {
              ip: data.ip,
              city: data.city || '',
              region: data.region || '',
              country: data.country || '',
              countryCode: data.country_code || '',
              timezone: tz,
              latitude: typeof data.latitude === 'number' ? data.latitude : undefined,
              longitude: typeof data.longitude === 'number' ? data.longitude : undefined,
              isp: data.connection?.isp || data.connection?.org || undefined,
              source: 'client_ip',
              detectedAt: new Date().toISOString(),
            };
          }
        }
      } catch {
        // fallback below if blocked by adblocker/network
      }

      // 2. Fallback to backend header-based IP detection
      if (!loc) {
        try {
          const res = await fetch('/api/location/detect');
          if (res.ok) {
            const data = (await res.json()) as { location?: IpLocationInfo; usedFallback?: boolean };
            if (data?.location && !data.usedFallback) {
              loc = data.location;
            }
          }
        } catch {
          // fallback below
        }
      }

      // 3. Final fallback to browser Intl timezone
      if (!loc) {
        const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        loc = {
          ip: 'Unknown',
          city: '',
          region: '',
          country: '',
          countryCode: '',
          timezone: browserTz,
          source: 'browser_tz',
          detectedAt: new Date().toISOString(),
        };
      }

      setTraderProfile((prev) => {
        const next = { ...prev, detectedLocation: loc, updatedAt: new Date().toISOString() };
        try {
          localStorage.setItem(`${TRADER_PROFILE_STORAGE_PREFIX}:${user?.uid || 'guest'}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      if (applyToSettings && loc.timezone) {
        writeManualTimezoneFlag(false);
        const regionLabel = [loc.city, loc.country].filter(Boolean).join(', ') || loc.timezone;
        setSettings((prev) => ({
          ...prev,
          region: regionLabel,
          timezone: loc!.timezone,
        }));
      }

      return loc;
    } finally {
      setDetectingLocation(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    if (!authReady) return;
    if (!traderProfile.detectedLocation || traderProfile.detectedLocation.source !== 'client_ip') {
      detectIpLocation(true).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady]);

  // Clerk Auth Subscription (bridged via ClerkAuthBridge)
  useEffect(() => {
    const unsub = onAuthUserChanged(async (u) => {
      const nextUid = u?.uid ?? null;
      const switchedAccount = prevAuthUidRef.current !== null && prevAuthUidRef.current !== nextUid;
      prevAuthUidRef.current = nextUid;
      setUser(u);
      setAuthReady(true);

      if (switchedAccount) {
        setPersistenceWarning(null);
        setDocuments([]);
        setStrategies(INITIAL_STRATEGIES);
        setTraders([]);
        setActiveStrategyId('');
        setCloudIngestionJobs([]);
      }

      if (u) {
        setAuthError(null);
        deletedWatchlistIdsRef.current = new Set(readDeletedWatchlistIds(u.uid));
        const pendingDraft = loadPendingPersistenceDraft(u.uid);
        setPersistenceWarning(pendingDraft || null);
        loadIngestionJobsFromFirestore(u.uid)
          .then((jobs) => setCloudIngestionJobs(jobs))
          .catch(() => {});
        try {
          const loadedSettings = await ensureUserProfileAndSettings(u);
          const localMarkets = readSavedAllowedMarkets(u.uid);
          const isManualTz = readManualTimezoneFlag();
          const hasCustomLoadedTz =
            Boolean(loadedSettings.timezone) &&
            loadedSettings.timezone !== DEFAULT_TRADING_SETTINGS.timezone;
          setSettings((prev) => {
            const keepDetectedTz = !isManualTz && !hasCustomLoadedTz && Boolean(prev.timezone);
            return {
              ...loadedSettings,
              ...(localMarkets ? { allowedMarkets: localMarkets } : {}),
              ...(keepDetectedTz ? { timezone: prev.timezone, region: prev.region } : {}),
            };
          });
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Failed to initialize profile.');
        }
      } else {
        deletedWatchlistIdsRef.current = new Set(readDeletedWatchlistIds('guest'));
      }
    });
    return unsub;
  }, []);

  // Auth-gated Firestore Subscriptions
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const uid = user.uid;
    deletedWatchlistIdsRef.current = new Set(readDeletedWatchlistIds(uid));
    const unsub = subscribeUserCollections(uid, {
      onSettings: (s) => {
        const localMarkets = readSavedAllowedMarkets(uid);
        const isManualTz = readManualTimezoneFlag();
        const hasCustomLoadedTz =
          Boolean(s.timezone) && s.timezone !== DEFAULT_TRADING_SETTINGS.timezone;
        setSettings((prev) => {
          const keepDetectedTz = !isManualTz && !hasCustomLoadedTz && Boolean(prev.timezone);
          return {
            ...s,
            ...(localMarkets ? { allowedMarkets: localMarkets } : {}),
            ...(keepDetectedTz ? { timezone: prev.timezone, region: prev.region } : {}),
          };
        });
      },
      onDocs: (docs) => setDocuments(docs),
      onTraders: (list) => setTraders(list),
      onStrategies: (userStrats) => {
        const normalizedCloud = userStrats.map((s) =>
          hydrateStrategyPineMeta(normalizeStrategyEngine(s)),
        );
        // Preserve any locally-extracted / unsynced strategies (e.g., while cloud sync is pending retry)
        // AND merge any locally saved per-strategy chart configs so switching strategies never loses indicators/rules!
        let localConfigs: Record<string, import('./types/trading').StrategySavedChartConfig> = {};
        try {
          const rawCfg = window.localStorage.getItem('stratview.strategy_configs.v1');
          if (rawCfg) localConfigs = JSON.parse(rawCfg);
        } catch {
          // ignore
        }
        setStrategies((prev) => {
          const cloudIds = new Set(normalizedCloud.map((s) => s.id));
          const unsyncedLocal = prev.filter((s) => !cloudIds.has(s.id) && s.id && !s.id.startsWith('demo-'));
          const merged = [...unsyncedLocal, ...normalizedCloud].map((s) => {
            const localCfg = localConfigs[s.id];
            if (!localCfg) return s;
            const cloudTs = s.savedChartConfig?.updatedAt ? Date.parse(s.savedChartConfig.updatedAt) : 0;
            const localTs = localCfg.updatedAt ? Date.parse(localCfg.updatedAt) : 0;
            return localTs >= cloudTs ? { ...s, savedChartConfig: { ...(s.savedChartConfig || {}), ...localCfg } } : s;
          });
          return merged;
        });
        setActiveStrategyId((prev) => {
          if (prev === '') return '';
          return prev;
        });
      },
      onTrades: (t) => setTrades(t),
      onMessages: (msgs) => {
        if (msgs.length > 0) setMessages(msgs);
      },
      onWatchlists: (lists) => {
        const deletedIds = deletedWatchlistIdsRef.current;
        if (lists.length > 0) {
          const visible = lists.filter((w) => !deletedIds.has(w.id));
          setWatchlists(visible);
          setActiveWatchlistId((prev) =>
            visible.some((w) => w.id === prev) ? prev : visible[0]?.id ?? '',
          );
        } else if (isWatchlistCustomized(uid)) {
          setWatchlists([]);
          setActiveWatchlistId('');
        } else {
          // Only seed defaults that the user has never explicitly deleted
          const seed = DEFAULT_WATCHLISTS.filter((dw) => !deletedIds.has(dw.id));
          setWatchlists(seed);
          setActiveWatchlistId((prev) =>
            seed.some((w) => w.id === prev) ? prev : seed[0]?.id ?? '',
          );
        }
      },
      onAlerts: (a) => setAlerts(a),
      onBehaviorProfile: (p) => setBehaviorProfile(p),
      onProposals: (props) => setProposals(props),
      onWorkflowRuns: (runs) => setWorkflowRuns(runs),
      onBacktestHistory: (runs) => {
        setBacktestHistory(runs);
      },
      onLatestBacktest: (bt) => {
        if (bt) setLatestBacktest((prev) => prev || bt);
      },
      onWorkspaceVisuals: (visuals) => {
        if (visualsHydratedFromCloudRef.current) return;
        visualsHydratedFromCloudRef.current = true;
        if (visuals.appearance) {
          setAppearance((prev) => ({ ...DEFAULT_APPEARANCE, ...prev, ...visuals.appearance }));
        }
        if (Array.isArray(visuals.drawings) && visuals.drawings.length > 0) {
          setDrawings((prev) => (prev.length > 0 ? prev : visuals.drawings!));
        }
        if (typeof visuals.activeStrategyId === 'string') {
          setActiveStrategyId(visuals.activeStrategyId);
        }
        if (visuals.selectedBrokerId) {
          setSelectedBrokerId(visuals.selectedBrokerId as import('./types/trading').BrokerProviderId);
        }
      },
    });
    return unsub;
  }, [authReady, user?.uid]);

  // Persist Chart Appearance, Drawings, Active Strategy & Broker Selection to Supabase (debounced)
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const uid = user.uid;
    const timer = window.setTimeout(() => {
      void saveWorkspaceVisualsToFirestore(uid, {
        appearance,
        drawings,
        activeStrategyId,
        selectedBrokerId,
      }).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authReady, user?.uid, appearance, drawings, activeStrategyId, selectedBrokerId]);

  // Persist guest backtest history locally
  useEffect(() => {
    try {
      window.localStorage.setItem(
        'stratview.backtest_history.v1',
        JSON.stringify(backtestHistory.slice(0, 40)),
      );
    } catch {
      // ignore quota errors
    }
  }, [backtestHistory]);

  // Idempotent legacy v1 -> v2 Firestore strategy migration (sequential, single-attempt per session per doc)
  useEffect(() => {
    if (!authReady || !user?.uid || strategies.length === 0) return;
    const uid = user.uid;
    const pending = strategies.filter(
      (s) => s.ownerId === uid && needsLegacyMigration(s) && !migratedStrategyIdsRef.current.has(s.id),
    );
    if (pending.length === 0) return;

    let cancelled = false;
    const cache = readStrategyPineCache();
    (async () => {
      for (const strat of pending) {
        if (cancelled) break;
        if (migratedStrategyIdsRef.current.has(strat.id)) continue;
        migratedStrategyIdsRef.current.add(strat.id);
        const cached = cache[strat.id] ?? cache[`name:${strat.name}`];
        try {
          await migrateLegacyStrategyToV2(uid, strat, cached);
        } catch (err) {
          console.warn('[Migration] Failed to migrate strategy to v2:', strat.id, err);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, strategies]);

  // Fetch TradingView UDF Symbol Directory
  useEffect(() => {
    fetch('/api/datafeed/search?limit=50')
      .then((r) => r.json())
      .then((rows) => {
        if (Array.isArray(rows)) {
          const mapped: TradingViewSymbolMeta[] = rows.map((row) => ({
            symbol: row.symbol,
            ticker: row.ticker,
            name: row.symbol.split(':')[1] || row.symbol,
            description: row.description,
            exchange: row.exchange,
            market: row.market,
            type: row.type,
            session: '0930-1600',
            timezone: 'America/New_York',
            pricescale:
              typeof row.pricescale === 'number' && row.pricescale > 0
                ? row.pricescale
                : row.market === 'forex'
                  ? /JPY/i.test(row.symbol)
                    ? 1000
                    : 100000
                  : 100,
            minmov: typeof row.minmov === 'number' && row.minmov > 0 ? row.minmov : 1,
            supported_resolutions: ['15', '60', '240', '1D'],
            has_intraday: true,
            data_status: 'streaming',
            basePrice: 0,
          }));
          setSymbols(mapped);
        }
      })
      .catch(() => {});
  }, []);

  // Session Status Refresh
  const refreshSessionStatus = useCallback(() => {
    fetch('/api/sessions/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        timezone: settings.timezone,
        region: settings.region,
        activeSessions: settings.activeSessions,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.snapshot) setSessionStatus(data.snapshot);
        if (data.presets) setRegionPresets(data.presets);
      })
      .catch(() => {});
  }, [settings.timezone, settings.region, settings.activeSessions]);

  useEffect(() => {
    refreshSessionStatus();
    const timer = setInterval(refreshSessionStatus, 60000);
    return () => clearInterval(timer);
  }, [refreshSessionStatus]);

  // Strictly scope visible assets, watchlists, and active panes to user's selected allowedMarkets
  const allowedSymbols = useMemo(() => {
    if (!settings.allowedMarkets || settings.allowedMarkets.length === 0) return symbols;
    const filtered = symbols.filter((s) => settings.allowedMarkets.includes(s.market));
    return filtered.length > 0 ? filtered : symbols;
  }, [symbols, settings.allowedMarkets]);

  const allowedSymbolSet = useMemo(
    () => new Set(allowedSymbols.map((s) => s.symbol)),
    [allowedSymbols],
  );

  const allowedWatchlists = useMemo(() => {
    if (symbols.length === 0 || !settings.allowedMarkets || settings.allowedMarkets.length === 0) {
      return watchlists;
    }
    return watchlists
      .map((wl) => ({
        ...wl,
        symbols: wl.symbols.filter((sym) => allowedSymbolSet.has(sym)),
        flaggedSymbols: wl.flaggedSymbols.filter((sym) => allowedSymbolSet.has(sym)),
      }))
      .filter((wl) => wl.symbols.length > 0);
  }, [watchlists, symbols.length, settings.allowedMarkets, allowedSymbolSet]);

  useEffect(() => {
    if (allowedWatchlists.length === 0) return;
    if (!allowedWatchlists.some((w) => w.id === activeWatchlistId)) {
      setActiveWatchlistId(allowedWatchlists[0].id);
    }
  }, [allowedWatchlists, activeWatchlistId]);

  useEffect(() => {
    if (allowedSymbols.length === 0) return;
    const fallbackSym = allowedSymbols[0].symbol;
    setPanes((prev) => {
      const needsFix = prev.some((p) => !allowedSymbolSet.has(p.symbol));
      if (!needsFix) return prev;
      return prev.map((p, idx) =>
        allowedSymbolSet.has(p.symbol)
          ? p
          : { ...p, symbol: allowedSymbols[idx % allowedSymbols.length]?.symbol || fallbackSym },
      );
    });
  }, [allowedSymbols, allowedSymbolSet]);

  const activeStrategy = useMemo(
    () => strategies.find((s) => s.id === activeStrategyId) ?? null,
    [strategies, activeStrategyId],
  );

  // Sync trailing stop / break-even strictly from per-strategy saved config first, then documented exit rules
  // (off unless document/video explicitly stipulates trailing stop or breakeven, or user saved a preference)
  useEffect(() => {
    const resolved = activeStrategy?.savedChartConfig?.trailingStop
      ? activeStrategy.savedChartConfig.trailingStop
      : inferStrategyTrailingStopConfig(activeStrategy);
    setTrailingStopConfig(resolved);
    trailingStopConfigRef.current = resolved;
  }, [activeStrategy?.id]);

  // Fetch & cache live + archived High-Impact Forex Factory events per visible pane symbol
  const paneSymbolsKey = panes.map((p) => p.symbol).join(',');
  useEffect(() => {
    let cancelled = false;
    const uniqueSyms = Array.from(new Set(panes.map((p) => p.symbol).filter(Boolean)));
    for (const sym of uniqueSyms) {
      if (forexFactoryBySymbol[sym]) continue;
      void (async () => {
        try {
          const resp = await authFetch(
            `/api/news/forex-factory?symbol=${encodeURIComponent(sym)}&minImpact=High&startDate=2024-01-01&endDate=2027-01-01`,
          );
          if (!resp.ok || cancelled) return;
          const json = (await resp.json()) as { events?: ForexFactoryEvent[] };
          if (!cancelled && Array.isArray(json.events)) {
            setForexFactoryBySymbol((prev) => ({ ...prev, [sym]: json.events! }));
          }
        } catch {
          // baseHistoricalHighImpactNews fallback remains active
        }
      })();
    }
    return () => {
      cancelled = true;
    };
  }, [paneSymbolsKey, authFetch]);

  const handleToggleAutoTradeSession = useCallback(() => {
    setAutoTradeEnabled((prev) => {
      const next = !prev;
      if (next) {
        if (!activeStrategy) {
          showPositionToast('Select or upload a strategy first to enable Auto-Trade AI.');
          return false;
        }
        const opCheck = operationalizeStrategyForAiAgent(activeStrategy, timeframe);
        if (!opCheck.ok) {
          const reason =
            opCheck.profile.cannotOperationalizeReason ||
            `Strategy "${activeStrategy.name}" lacks documented rules for Auto-Trade.`;
          showPositionToast(`Auto-Trade Blocked: ${reason}`);
          return false;
        }
        void authFetch('/api/paper-trading/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ownerId: user?.uid || 'guest',
            strategy: activeStrategy,
            symbol: activeSymbol,
            timeframe,
            useAiAgentMode: true,
            trailingStop: trailingStopConfigRef.current,
            riskConfig: {
              initialCapital: traderProfile.fictionalCapital || 10000,
              riskPerTradePct: settings.riskPerTradePct,
              maxTradesPerDay: settings.maxTradesPerDay,
              enforceSessionSchedule: settings.enforceSessionSchedule,
              activeSessions: settings.activeSessions,
              timezone: settings.timezone,
              useAiAgentMode: true,
              trailingStop: trailingStopConfigRef.current,
            },
          }),
        })
          .then(async (r) => {
            const json = (await r.json()) as {
              session?: import('./types/trading').PaperTradingSessionTask;
              error?: string;
            };
            if (!r.ok) {
              throw new Error(json.error || 'Failed to activate server paper trading session.');
            }
            return json;
          })
          .then((json) => {
            if (json?.session) {
              activePaperSessionIdRef.current = json.session.id;
              autoTradeSessionStrategyIdRef.current = activeStrategy.id;
              if (user?.uid) void syncPaperTradingSessionToFirestore(user.uid, json.session);
            }
            const trailLabel = trailingStopConfigRef.current.enabled
              ? `Trailing: ${trailingStopConfigRef.current.mode.replace('_', ' ')}`
              : 'Static SL/TP';
            showPositionToast(
              `Auto-Trade ON · ${activeStrategy.name} (${timeframe.toUpperCase()}) · ${trailLabel}`,
            );
            const activeNote: ChatMessage = {
              id: `msg-autotrade-on-${Date.now()}`,
              role: 'assistant',
              content: `Auto-Trade AI enabled for "${activeStrategy.name}" on ${activeSymbol.split(':')[1] || activeSymbol} (${timeframe.toUpperCase()}). Enforcing ${opCheck.profile.regulations.activeRegulationDescriptions.length} video/chart regulation(s) with ${trailLabel}. The AI will automatically draw zones, place Long/Short Position tools, enter qualifying setups, and trail stop losses.`,
              symbol: activeSymbol,
              createdAt: new Date().toISOString(),
            };
            setMessages((prevMsgs) => [...prevMsgs, activeNote]);
            if (user?.uid) void saveChatMessageToFirestore(user.uid, activeNote);
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : 'Unable to start Auto-Trade session.';
            showPositionToast(`Auto-Trade Warning: ${msg}`);
          });
      } else {
        autoTradeSessionStrategyIdRef.current = '';
        if (activePaperSessionIdRef.current) {
          const sid = activePaperSessionIdRef.current;
          activePaperSessionIdRef.current = null;
          void authFetch(`/api/paper-trading/sessions/${encodeURIComponent(sid)}/pause`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ownerId: user?.uid || 'guest' }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((json: { session?: import('./types/trading').PaperTradingSessionTask } | null) => {
              if (json?.session && user?.uid) {
                void syncPaperTradingSessionToFirestore(user.uid, json.session);
              }
            })
            .catch(() => {});
        }
        showPositionToast('Auto-Trade OFF · Autonomous execution paused.');
      }
      return next;
    });
  }, [activeStrategy, activeSymbol, timeframe, settings, traderProfile.fictionalCapital, user?.uid, showPositionToast]);
  void syncPaperOrderToFirestore;

  const buildDefaultStrategyIndicators = useCallback((strat: TradingStrategy): ChartIndicatorInstance[] => {
    const exec = strat.compilerSpec?.executable_logic;
    const specIndicators = exec?.indicators ?? [];
    const condTypes = new Set([
      ...(exec?.long_conditions ?? []).map((c) => c.type),
      ...(exec?.short_conditions ?? []).map((c) => c.type),
    ]);
    const supported = new Set<ChartIndicatorInstance['type']>([
      'ema',
      'sma',
      'bb',
      'rsi',
      'macd',
      'stoch',
      'supertrend',
      'vwap',
    ]);
    const palette: Partial<Record<ChartIndicatorInstance['type'], string>> = {
      ema: '#2962FF',
      sma: '#F59E0B',
      bb: '#8B5CF6',
      rsi: '#AB47BC',
      macd: '#26A69A',
      stoch: '#FF6D00',
      supertrend: '#089981',
      vwap: '#E91E63',
    };
    const mapped: ChartIndicatorInstance[] = [];
    const seen = new Set<string>();
    const addStudy = (
      type: ChartIndicatorInstance['type'],
      period: number,
      label?: string,
      colorHex?: string,
    ) => {
      const p = Math.max(2, Math.round(period));
      const key = `${type}:${p}`;
      if (seen.has(key)) return;
      seen.add(key);
      const validHex =
        colorHex && /^#[0-9a-f]{3,8}$/i.test(colorHex.trim())
          ? colorHex.trim()
          : palette[type] || '#2962FF';
      mapped.push({
        id: `strat-ind-${strat.id}-${type}-${p}`,
        type,
        label: label || `${type.toUpperCase()}(${p})`,
        period: p,
        color: validHex,
        visible: true,
      });
    };

    for (const spec of specIndicators) {
      const t = spec.type as ChartIndicatorInstance['type'];
      if (!supported.has(t)) continue;
      const defaultPeriod = t === 'rsi' ? 14 : t === 'bb' ? 20 : t === 'stoch' ? 14 : t === 'supertrend' ? 10 : 20;
      addStudy(t, spec.period || defaultPeriod, spec.label, spec.color_hex);
    }
    if (condTypes.has('price_above_vwap') || condTypes.has('price_below_vwap')) {
      addStudy('vwap', 20, 'VWAP');
    }
    if (condTypes.has('supertrend_bull') || condTypes.has('supertrend_bear')) {
      addStudy('supertrend', 10, 'Supertrend(10,3)');
    }
    if (
      condTypes.has('stoch_cross_up') ||
      condTypes.has('stoch_cross_down') ||
      condTypes.has('stoch_oversold') ||
      condTypes.has('stoch_overbought')
    ) {
      addStudy('stoch', 14, 'Stochastic(14)');
    }
    return mapped;
  }, []);

  const syncStrategyIndicatorsToChart = useCallback(
    (strat: TradingStrategy | null) => {
      if (!strat) {
        setIndicators((prev) => prev.filter((ind) => !ind.id.startsWith('strat-ind-')));
        return;
      }
      // Restore previously customized strategy-owned indicators if saved on the strategy, otherwise derive defaults once
      const rawRestored =
        Array.isArray(strat.savedChartConfig?.indicators) && strat.savedChartConfig.indicators.length > 0
          ? strat.savedChartConfig.indicators.filter((ind) => ind.id.startsWith('strat-ind-'))
          : [];
      const restored = rawRestored.length > 0 ? rawRestored : buildDefaultStrategyIndicators(strat);

      setIndicators((prev) => {
        const manual = prev.filter((ind) => !ind.id.startsWith('strat-ind-'));
        return [...manual, ...restored];
      });
    },
    [buildDefaultStrategyIndicators],
  );

  const handleUpdateStrategyChartConfig = useCallback(
    (strategyId: string, config: import('./types/trading').StrategySavedChartConfig) => {
      setStrategies((prev) =>
        prev.map((s) =>
          s.id === strategyId
            ? {
                ...s,
                savedChartConfig: config,
                visualSpec: config.visualSpec
                  ? ({ ...(s.visualSpec || {}), ...config.visualSpec } as StrategyVisualSpec)
                  : s.visualSpec,
              }
            : s,
        ),
      );
      if (strategyId === activeStrategyId && config.timeframe && replayMode === 'idle') {
        setTimeframe(config.timeframe);
      }
      if (user?.uid) {
        void updateStrategyChartConfigInFirestore(strategyId, config).catch(() => {});
      }
    },
    [activeStrategyId, replayMode, user?.uid],
  );

  const persistLocalStrategyConfig = useCallback(
    (strategyId: string, config: import('./types/trading').StrategySavedChartConfig) => {
      try {
        const key = 'stratview.strategy_configs.v1';
        const existing = JSON.parse(window.localStorage.getItem(key) || '{}') as Record<
          string,
          import('./types/trading').StrategySavedChartConfig
        >;
        existing[strategyId] = config;
        window.localStorage.setItem(key, JSON.stringify(existing));
      } catch {
        // ignore storage quota errors
      }
    },
    [],
  );

  const handleSwitchActiveStrategy = useCallback(
    (nextStrategyId: string) => {
      // 1. Snapshot outgoing strategy's FULL chart state (indicators, timeframe, visualSpec, break-even/trailing config)
      // so the trader can switch to another trade/strategy and return later with everything intact!
      if (activeStrategyId && activeStrategyId !== nextStrategyId) {
        const outgoingStrat = strategies.find((s) => s.id === activeStrategyId);
        if (outgoingStrat) {
          const strategyOwnedInds = indicators.filter((ind) => ind.id.startsWith('strat-ind-'));
          const snapshotConfig: import('./types/trading').StrategySavedChartConfig = {
            ...(outgoingStrat.savedChartConfig || {}),
            timeframe,
            indicators:
              strategyOwnedInds.length > 0
                ? strategyOwnedInds
                : outgoingStrat.savedChartConfig?.indicators,
            visualSpec: outgoingStrat.visualSpec,
            trailingStop: trailingStopConfigRef.current,
            updatedAt: new Date().toISOString(),
          };
          persistLocalStrategyConfig(outgoingStrat.id, snapshotConfig);
          setStrategies((prev) =>
            prev.map((s) => (s.id === outgoingStrat.id ? { ...s, savedChartConfig: snapshotConfig } : s)),
          );
          if (user?.uid) {
            void updateStrategyChartConfigInFirestore(outgoingStrat.id, snapshotConfig).catch(() => {});
          }
        }
      }

      // 2. Deactivate stale chart backtest overlays & activate incoming strategy cleanly on the main chart
      setOverlayBacktestOnChart(false);
      setActiveStrategyId(nextStrategyId);

      const nextStrat = nextStrategyId ? strategies.find((s) => s.id === nextStrategyId) ?? null : null;
      if (nextStrat) {
        setChartMode('strategy');
        syncStrategyIndicatorsToChart(nextStrat);
        const matchingHistorical = backtestHistory.find((bt) => bt.strategyId === nextStrat.id) ?? null;
        setLatestBacktest(matchingHistorical);
        const savedTf = nextStrat.savedChartConfig?.timeframe || nextStrat.timeframe;
        if (replayMode === 'idle' && savedTf) {
          setTimeframe(savedTf);
        }
        if (nextStrat.savedChartConfig?.trailingStop) {
          setTrailingStopConfig(nextStrat.savedChartConfig.trailingStop);
        }
      } else {
        syncStrategyIndicatorsToChart(null);
        setLatestBacktest(null);
      }
    },
    [
      activeStrategyId,
      strategies,
      indicators,
      timeframe,
      backtestHistory,
      replayMode,
      user?.uid,
      persistLocalStrategyConfig,
      syncStrategyIndicatorsToChart,
    ],
  );

  const cleanupTemporaryBacktestAndReplayArtifacts = useCallback(() => {
    setOverlayBacktestOnChart(false);
    setReplayPlaying(false);
    replayPlayingRef.current = false;
    setReplayMode('idle');
    setReplayTime(null);
    setReplayStartTime(null);
    setReplayTrades([]);
    setAiFocusedControl(null);
    setAiOrderPreview(null);
    setAiReplayStatus(null);
    setAiNewsAlertBanner(null);
    setPendingOrders((prev) => prev.filter((o) => o.mode !== 'replay'));
    // Remove ONLY temporary AI/backtest replay drawings; preserve manual user drawings & active strategy indicator
    setDrawings((prev) =>
      prev.filter(
        (d) =>
          !d.id.startsWith('ai-pos-') &&
          !d.id.startsWith('ai-replay-') &&
          !d.id.includes('-ctx-'),
      ),
    );
  }, []);

  const archiveBacktestRun = useCallback(
    (run: BacktestResult) => {
      setBacktestHistory((prev) => {
        const deduped = prev.filter((item) => item.id !== run.id);
        return [run, ...deduped].slice(0, 40);
      });
      if (user?.uid) {
        void saveBacktestToFirestore(user.uid, run).catch(() => {});
      }
    },
    [user?.uid],
  );

  const handleSelectHistoricalBacktest = useCallback(
    (bt: BacktestResult, showOnChart = false) => {
      setLatestBacktest(bt);
      if (showOnChart) {
        if (bt.strategyId && bt.strategyId !== activeStrategyId && strategies.some((s) => s.id === bt.strategyId)) {
          setActiveStrategyId(bt.strategyId);
        }
        setPanes((prev) =>
          prev.map((p, idx) =>
            idx === activePaneIdx ? { ...p, symbol: bt.symbol, timeframe: bt.timeframe } : p,
          ),
        );
        setOverlayBacktestOnChart(true);
        setChartMode('strategy');
        setActiveTab('workspace');
        if (bt.trades.length > 0) {
          setFocusTimestamp(bt.trades[bt.trades.length - 1].entryTime);
        }
      }
    },
    [activePaneIdx, activeStrategyId, strategies],
  );

  const handleUpdateIndicator = useCallback(
    (id: string, patch: Partial<ChartIndicatorInstance>) => {
      setIndicators((prev) => {
        const next = prev.map((ind) => (ind.id === id ? { ...ind, ...patch } : ind));
        if (id.startsWith('strat-ind-') && activeStrategy) {
          const stratInds = next.filter((ind) => ind.id.startsWith('strat-ind-'));
          handleUpdateStrategyChartConfig(activeStrategy.id, {
            ...(activeStrategy.savedChartConfig || {}),
            indicators: stratInds,
            updatedAt: new Date().toISOString(),
          });
        }
        return next;
      });
    },
    [activeStrategy, handleUpdateStrategyChartConfig],
  );

  const handleToggleIndicator = useCallback(
    (id: string) => {
      setIndicators((prev) => {
        const next = prev.map((ind) => (ind.id === id ? { ...ind, visible: !ind.visible } : ind));
        if (id.startsWith('strat-ind-') && activeStrategy) {
          const stratInds = next.filter((ind) => ind.id.startsWith('strat-ind-'));
          handleUpdateStrategyChartConfig(activeStrategy.id, {
            ...(activeStrategy.savedChartConfig || {}),
            indicators: stratInds,
            updatedAt: new Date().toISOString(),
          });
        }
        return next;
      });
    },
    [activeStrategy, handleUpdateStrategyChartConfig],
  );

  const handleDeleteHistoricalBacktest = useCallback(
    (backtestId: string) => {
      setBacktestHistory((prev) => prev.filter((bt) => bt.id !== backtestId));
      setLatestBacktest((prev) => {
        if (prev?.id === backtestId) {
          setOverlayBacktestOnChart(false);
          return null;
        }
        return prev;
      });
      if (user?.uid) {
        void deleteBacktestFromFirestore(backtestId).catch(() => {});
      }
    },
    [user?.uid],
  );

  const lastSyncedStratIdRef = useRef<string>('');
  useEffect(() => {
    if (!activeStrategyId) {
      if (lastSyncedStratIdRef.current) {
        lastSyncedStratIdRef.current = '';
        syncStrategyIndicatorsToChart(null);
      }
      return;
    }
    if (activeStrategy && lastSyncedStratIdRef.current !== activeStrategy.id) {
      lastSyncedStratIdRef.current = activeStrategy.id;
      syncStrategyIndicatorsToChart(activeStrategy);
    }
  }, [activeStrategyId, activeStrategy, syncStrategyIndicatorsToChart]);

  // Prefetch trader-specific HTF bias & setup bars without spinning on barsByKey state changes
  useEffect(() => {
    if (!activeStrategy) return;
    let cancelled = false;
    const hierarchy = resolveTraderTimeframeHierarchy(activeStrategy, timeframe);
    const needed = [hierarchy.biasTimeframe, hierarchy.setupTimeframe].filter(
      (tf): tf is Timeframe => Boolean(tf && tf !== timeframe),
    );
    const uniqueTfs = Array.from(new Set(needed));
    for (const tf of uniqueTfs) {
      const cacheKey = `${activeSymbol}:${tf}`;
      if (barsByKeyRef.current[cacheKey]?.length) continue;
      if (htfInFlightKeysRef.current.has(cacheKey)) continue;
      const attempts = htfRetryCountRef.current.get(cacheKey) || 0;
      if (attempts >= 2) continue;
      const resStr = TIMEFRAME_TO_UDF_RESOLUTION[tf];
      if (!resStr) continue;
      htfInFlightKeysRef.current.add(cacheKey);
      fetch(`/api/datafeed/history?symbol=${encodeURIComponent(activeSymbol)}&resolution=${resStr}`)
        .then(async (r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((json) => {
          if (!cancelled && json.s === 'ok' && Array.isArray(json.bars) && json.bars.length > 0) {
            htfRetryCountRef.current.delete(cacheKey);
            setBarsByKey((prev) => (prev[cacheKey]?.length ? prev : { ...prev, [cacheKey]: json.bars }));
          } else {
            htfRetryCountRef.current.set(cacheKey, attempts + 1);
          }
        })
        .catch(() => {
          htfRetryCountRef.current.set(cacheKey, attempts + 1);
        })
        .finally(() => {
          htfInFlightKeysRef.current.delete(cacheKey);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [activeStrategy, activeSymbol, timeframe]);

  // Load OHLCV history for visible panes + active 2M analysis
  const visiblePanesCount = layoutMode === '1x1' ? 1 : layoutMode === '2x1' ? 2 : 4;
  const visiblePaneSpecs = panes.slice(0, visiblePanesCount);

  useEffect(() => {
    let cancelled = false;
    const resMap = TIMEFRAME_TO_UDF_RESOLUTION;

    const fetchHistoryWithRetry = async (url: string) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(url);
          if (res.ok) {
            const ct = res.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
              const data = await res.json();
              if (data && data.s === 'ok' && Array.isArray(data.bars) && data.bars.length > 0) {
                return data;
              }
            }
          }
        } catch {
          // retry on transient network or cold-start errors
        }
        if (attempt < 2 && !cancelled) {
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        }
      }
      return null;
    };

    const loadAll = async () => {
      setLoadingChart(true);
      try {
        await Promise.all(
          visiblePaneSpecs.map(async (pane) => {
            const key = `${pane.symbol}:${pane.timeframe}`;
            // When switching timeframes during active Replay (e.g. 1H -> 15m or 15m -> 4H),
            // anchor startDate prior to replayTime so the newly selected timeframe ALWAYS covers the replay timestamp!
            let replayStartQuery = '';
            if (replayModeRef.current === 'playing' && replayTimeRef.current) {
              const anchorSec = Math.min(
                replayStartTimeRef.current ?? replayTimeRef.current,
                replayTimeRef.current,
              );
              const paddedIso = new Date((anchorSec - 45 * 86400) * 1000).toISOString().slice(0, 10);
              replayStartQuery = `&startDate=${encodeURIComponent(paddedIso)}`;
            }
            const histJson = await fetchHistoryWithRetry(
              `/api/datafeed/history?symbol=${encodeURIComponent(pane.symbol)}&resolution=${resMap[pane.timeframe]}${replayStartQuery}`,
            );
            if (!cancelled && histJson && histJson.s === 'ok' && Array.isArray(histJson.bars)) {
              setBarsByKey((prev) => {
                const existing = prev[key] ?? [];
                const merged = mergeRefreshedHistoryWithLiveBars(existing, histJson.bars, pane.timeframe);
                return { ...prev, [key]: merged };
              });
              if (histJson.dataSource) {
                setProvenanceByKey((prev) => ({
                  ...prev,
                  [key]: {
                    dataSource: histJson.dataSource,
                    provider: histJson.provider || (histJson.dataSource === 'live_feed' ? 'Yahoo Finance' : 'Historical Model'),
                    fetchedAt: typeof histJson.fetchedAt === 'number' ? histJson.fetchedAt : Date.now(),
                    earliestTime: typeof histJson.earliestTime === 'number' ? histJson.earliestTime : histJson.bars[0]?.time,
                    latestTime: typeof histJson.latestTime === 'number' ? histJson.latestTime : histJson.bars[histJson.bars.length - 1]?.time,
                    hasMoreHistory: Boolean(histJson.hasMoreHistory),
                  },
                }));
              }
              const lastClose = histJson.bars[histJson.bars.length - 1]?.close;
              if (lastClose) {
                setCurrentPrices((prev) => ({ ...prev, [pane.symbol]: lastClose }));
              }
            }
          }),
        );

        // Prefetch Daily (1d) bars for active intraday symbols so HTF Supply/Demand zones persist across timeframe shifts
        const dailyKey = `${activeSymbol}:1d`;
        const dailyAttempts = htfRetryCountRef.current.get(dailyKey) || 0;
        if (
          !['1d', '1w', '1M', '3M', '6M', '12M'].includes(timeframe) &&
          !(barsByKeyRef.current[dailyKey]?.length) &&
          !htfInFlightKeysRef.current.has(dailyKey) &&
          dailyAttempts < 2
        ) {
          htfInFlightKeysRef.current.add(dailyKey);
          fetch(`/api/datafeed/history?symbol=${encodeURIComponent(activeSymbol)}&resolution=1D`)
            .then((r) => r.json())
            .then((htfJson) => {
              if (!cancelled && htfJson.s === 'ok' && Array.isArray(htfJson.bars) && htfJson.bars.length > 0) {
                setBarsByKey((prev) => ({ ...prev, [dailyKey]: htfJson.bars }));
              } else {
                htfRetryCountRef.current.set(dailyKey, dailyAttempts + 1);
              }
            })
            .catch(() => {
              htfRetryCountRef.current.set(dailyKey, dailyAttempts + 1);
            })
            .finally(() => {
              htfInFlightKeysRef.current.delete(dailyKey);
            });
        }

        const analysisRes = await fetch(
          `/api/market/analysis?symbol=${encodeURIComponent(activeSymbol)}&timeframe=${timeframe}`,
        );
        const analysisJson = await analysisRes.json();
        if (!cancelled && analysisJson.symbol) {
          setMarketAnalysis(analysisJson);
        }
      } finally {
        if (!cancelled) setLoadingChart(false);
      }
    };

    loadAll();
    const resStr = resMap[timeframe];
    const silentTimer = setInterval(() => {
      fetch(`/api/datafeed/history?symbol=${encodeURIComponent(activeSymbol)}&resolution=${resStr}`)
        .then((r) => r.json())
        .then((histJson) => {
          if (!cancelled && histJson.s === 'ok' && Array.isArray(histJson.bars)) {
            const k = `${activeSymbol}:${timeframe}`;
            setBarsByKey((prev) => {
              const existing = prev[k] ?? [];
              // Preserve both earlier backfilled history AND live real-time streaming ticks/rolled-over candles!
              const merged = mergeRefreshedHistoryWithLiveBars(existing, histJson.bars, timeframe);
              return { ...prev, [k]: merged };
            });
            if (histJson.dataSource) {
              setProvenanceByKey((prev) => ({
                ...prev,
                [k]: {
                  ...(prev[k] ?? {}),
                  dataSource: histJson.dataSource,
                  provider: histJson.provider || (histJson.dataSource === 'live_feed' ? 'Yahoo Finance' : 'Historical Model'),
                  fetchedAt: typeof histJson.fetchedAt === 'number' ? histJson.fetchedAt : Date.now(),
                  latestTime: typeof histJson.latestTime === 'number' ? histJson.latestTime : histJson.bars[histJson.bars.length - 1]?.time,
                },
              }));
            }
            const lastClose = histJson.bars[histJson.bars.length - 1]?.close;
            if (lastClose && Date.now() - lastSseTickAtRef.current > 10_000) {
              setCurrentPrices((prev) => ({ ...prev, [activeSymbol]: lastClose }));
            }
          }
        })
        .catch(() => {});
    }, 30000);

    return () => {
      cancelled = true;
      clearInterval(silentTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSymbol, timeframe, layoutMode, panes[0].symbol, panes[1].symbol, panes[2].symbol, panes[3].symbol]);

  // Infinite Scroll-Left Historical Backfill Handler (fetches older bars before earliest loaded timestamp)
  const handleLoadMoreHistory = useCallback(async (sym: string, tf: Timeframe, beforeTime: number) => {
    const key = `${sym}:${tf}`;
    if (loadingMoreByKey[key]) return;
    setLoadingMoreByKey((prev) => ({ ...prev, [key]: true }));
    try {
      const resStr = TIMEFRAME_TO_UDF_RESOLUTION[tf] || '60';
      const resp = await fetch(
        `/api/datafeed/history?symbol=${encodeURIComponent(sym)}&resolution=${resStr}&before=${beforeTime}`,
      );
      const json = await resp.json();
      if (json.s === 'ok' && Array.isArray(json.bars) && json.bars.length > 0) {
        setBarsByKey((prev) => {
          const existing = prev[key] ?? [];
          const existingMin = existing[0]?.time ?? Infinity;
          const older = (json.bars as OHLCVBar[]).filter((b) => b.time < existingMin);
          if (older.length === 0) return prev;
          return { ...prev, [key]: [...older, ...existing] };
        });
        setProvenanceByKey((prev) => ({
          ...prev,
          [key]: {
            ...(prev[key] ?? { dataSource: 'live_feed', provider: 'Yahoo Finance', fetchedAt: Date.now() }),
            earliestTime: json.earliestTime ?? json.bars[0]?.time,
            hasMoreHistory: Boolean(json.hasMoreHistory),
          },
        }));
      } else {
        setProvenanceByKey((prev) => ({
          ...prev,
          [key]: {
            ...(prev[key] ?? { dataSource: 'live_feed', provider: 'Yahoo Finance', fetchedAt: Date.now() }),
            hasMoreHistory: false,
          },
        }));
      }
    } catch {
      // ignore transient backfill error
    } finally {
      setLoadingMoreByKey((prev) => ({ ...prev, [key]: false }));
    }
  }, [loadingMoreByKey]);

  // TradingView Global Keyboard Shortcuts (Alt+T/H/J/V/C/F/L/I, Ctrl+K search, Ctrl+Z/Y undo/redo)
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSymbolSearchOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        setDrawingUndoStack((undoPrev) => {
          if (undoPrev.length === 0) return undoPrev;
          const prevSnapshot = undoPrev[undoPrev.length - 1];
          setDrawings((curr) => {
            setDrawingRedoStack((r) => [...r.slice(-39), curr]);
            return prevSnapshot;
          });
          return undoPrev.slice(0, -1);
        });
        return;
      }
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        setDrawingRedoStack((redoPrev) => {
          if (redoPrev.length === 0) return redoPrev;
          const nextSnapshot = redoPrev[redoPrev.length - 1];
          setDrawings((curr) => {
            setDrawingUndoStack((u) => [...u.slice(-39), curr]);
            return nextSnapshot;
          });
          return redoPrev.slice(0, -1);
        });
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === 't') {
          e.preventDefault();
          setActiveTool('trendline');
        } else if (k === 'h') {
          e.preventDefault();
          setActiveTool('horizontal');
        } else if (k === 'j') {
          e.preventDefault();
          setActiveTool('horizontal_ray');
        } else if (k === 'v') {
          e.preventDefault();
          setActiveTool('vertical');
        } else if (k === 'c') {
          e.preventDefault();
          setActiveTool('cross_line');
        } else if (k === 'f') {
          e.preventDefault();
          setActiveTool('fib');
        } else if (k === 'l') {
          e.preventDefault();
          setAppearance((prev) => ({ ...prev, logScale: !prev.logScale }));
        } else if (k === 'i') {
          e.preventDefault();
          setAppearance((prev) => ({ ...prev, invertScale: !prev.invertScale }));
        }
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [activeSymbol]);

  // Live 10s Watchlist & Chart Price Quote Feed (patches latest candle close in-place without chart reload!)
  const trackedSymbolsKey = useMemo(() => {
    const all = new Set<string>();
    for (const p of panes) all.add(p.symbol);
    for (const wl of watchlists) {
      for (const s of wl.symbols) all.add(s);
    }
    return Array.from(all).slice(0, 35).join(',');
  }, [watchlists, panes]);

  // Real-Time SSE Live Market Tick Stream (sub-second Yahoo WS & Binance WS ticks across ALL timeframes + candle rollover!)
  useEffect(() => {
    if (!trackedSymbolsKey || typeof EventSource === 'undefined') return;
    let cancelled = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let backoffMs = 1500;

    const triggerThrottledHistoryRefetch = (key: string, sym: string, tf: Timeframe) => {
      const lastAttempt = refetchingHistoryKeysRef.current.get(key) ?? 0;
      if (Date.now() - lastAttempt < 20_000) return;
      refetchingHistoryKeysRef.current.set(key, Date.now());
      const resCode = TIMEFRAME_TO_UDF_RESOLUTION[tf] ?? '60';
      fetch(`/api/datafeed/history?symbol=${encodeURIComponent(sym)}&resolution=${resCode}`)
        .then((r) => r.json())
        .then((histJson) => {
          if (!cancelled && histJson?.s === 'ok' && Array.isArray(histJson.bars) && histJson.bars.length > 0) {
            setBarsByKey((prev) => ({
              ...prev,
              [key]: mergeRefreshedHistoryWithLiveBars(prev[key] ?? [], histJson.bars, tf),
            }));
          }
        })
        .catch(() => {});
    };

    const connect = () => {
      if (cancelled) return;
      const url = `/api/market/stream?symbols=${encodeURIComponent(trackedSymbolsKey)}`;
      const source = new EventSource(url);
      es = source;

      source.onopen = () => {
        backoffMs = 1500;
      };

      source.onmessage = (event) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(String(event.data || '{}')) as {
            type?: string;
            symbol?: string;
            price?: number;
            change?: number;
            changePct?: number;
            ts?: number;
          };
          if (msg.type !== 'tick' || !msg.symbol || typeof msg.price !== 'number' || msg.price <= 0) {
            return;
          }
          const sym = msg.symbol;
          const livePrice = msg.price;
          const tickSec =
            typeof msg.ts === 'number' && Number.isFinite(msg.ts) && msg.ts > 0
              ? msg.ts
              : Math.floor(Date.now() / 1000);
          lastSseTickAtRef.current = Date.now();

          setCurrentPrices((prev) => (prev[sym] === livePrice ? prev : { ...prev, [sym]: livePrice }));
          setQuotesBySymbol((prev) => {
            const existing = prev[sym];
            const nextChg = typeof msg.change === 'number' ? msg.change : existing?.change;
            const nextChgPct =
              typeof msg.changePct === 'number' ? msg.changePct : existing?.changePct ?? 0;
            if (
              existing &&
              existing.price === livePrice &&
              existing.change === nextChg &&
              existing.changePct === nextChgPct
            ) {
              return prev;
            }
            return {
              ...prev,
              [sym]: {
                price: livePrice,
                change: nextChg,
                changePct: nextChgPct,
              },
            };
          });

          // Never mutate historical bar arrays while Bar Replay is active!
          if (replayModeRef.current !== 'idle') return;

          const visibleKeys = activePaneKeysRef.current;
          const meta = symbolsByIdRef.current.get(sym);
          const inferredPricescale =
            meta?.pricescale ??
            (sym.startsWith('FX_IDC:') ? (sym.includes('JPY') ? 1000 : 100000) : 100);
          const staleKeysToRefetch: Array<{ key: string; sym: string; tf: Timeframe }> = [];

          setBarsByKey((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const key of visibleKeys) {
              const splitIdx = key.lastIndexOf(':');
              if (splitIdx <= 0) continue;
              const paneSym = key.slice(0, splitIdx);
              if (paneSym !== sym) continue;
              const tf = key.slice(splitIdx + 1) as Timeframe;
              const barList = prev[key];
              if (!barList || barList.length === 0) continue;

              const applied = applyLiveTickToBarSeries(barList, {
                price: livePrice,
                timeSec: tickSec,
                tf,
                pricescale: inferredPricescale,
                market: meta?.market,
                symbol: sym,
              });
              if (applied.needsHistoryRefetch) {
                staleKeysToRefetch.push({ key, sym, tf });
                continue;
              }
              if (applied.changed) {
                next[key] = applied.bars;
                changed = true;
              }
            }
            return changed ? next : prev;
          });

          for (const item of staleKeysToRefetch) {
            triggerThrottledHistoryRefetch(item.key, item.sym, item.tf);
          }
        } catch {
          // ignore malformed SSE frame
        }
      };

      source.onerror = () => {
        if (cancelled) return;
        try {
          source.close();
        } catch {
          // ignore
        }
        if (es === source) es = null;
        if (!reconnectTimer) {
          const delay = backoffMs;
          backoffMs = Math.min(15_000, backoffMs * 2);
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, delay);
        }
      };
    };

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (es) {
        try {
          es.close();
        } catch {
          // ignore
        }
        es = null;
      }
    };
  }, [trackedSymbolsKey]);

  // Fallback REST Quote Feed (seeds watchlist & backs up SSE if running in serverless/non-streaming environments)
  useEffect(() => {
    if (!trackedSymbolsKey) return;
    let cancelled = false;
    const pollQuotes = (forceInitial = false) => {
      if (document.hidden) return;
      // Skip redundant REST polling while real-time SSE ticks are actively streaming
      if (!forceInitial && Date.now() - lastSseTickAtRef.current < 12_000) return;
      fetch(`/api/market/quotes?symbols=${encodeURIComponent(trackedSymbolsKey)}`)
        .then((r) => r.json())
        .then((data) => {
          if (cancelled || !data?.quotes) return;
          setQuotesBySymbol((prev) => ({ ...prev, ...data.quotes }));
          const flat: Record<string, number> = {};
          for (const [sym, q] of Object.entries(data.quotes as Record<string, { price: number }>)) {
            if (q && typeof q.price === 'number') flat[sym] = q.price;
          }
          setCurrentPrices((prev) => ({ ...prev, ...flat }));
          // Never mutate historical bar arrays while Bar Replay is active!
          if (replayModeRef.current !== 'idle') return;
          const staleKeysToRefetch: Array<{ key: string; sym: string; tf: Timeframe }> = [];
          const visibleKeys = activePaneKeysRef.current;
          const nowSec = Math.floor(Date.now() / 1000);
          setBarsByKey((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const [key, barList] of Object.entries(prev)) {
              if (!visibleKeys.has(key)) continue;
              const splitIdx = key.lastIndexOf(':');
              const sym = key.slice(0, splitIdx);
              const tf = key.slice(splitIdx + 1) as Timeframe;
              const livePrice = flat[sym];
              if (!livePrice || !barList || barList.length === 0) continue;
              const meta = symbolsByIdRef.current.get(sym);
              const inferredPricescale =
                meta?.pricescale ??
                (sym.startsWith('FX_IDC:') ? (sym.includes('JPY') ? 1000 : 100000) : 100);
              const applied = applyLiveTickToBarSeries(barList, {
                price: livePrice,
                timeSec: nowSec,
                tf,
                pricescale: inferredPricescale,
                market: meta?.market,
                symbol: sym,
              });
              if (applied.needsHistoryRefetch) {
                staleKeysToRefetch.push({ key, sym, tf });
                continue;
              }
              if (applied.changed) {
                next[key] = applied.bars;
                changed = true;
              }
            }
            return changed ? next : prev;
          });
          for (const item of staleKeysToRefetch) {
            const lastAttempt = refetchingHistoryKeysRef.current.get(item.key) ?? 0;
            if (Date.now() - lastAttempt < 20000) continue;
            refetchingHistoryKeysRef.current.set(item.key, Date.now());
            const resCode = TIMEFRAME_TO_UDF_RESOLUTION[item.tf] ?? '60';
            fetch(`/api/datafeed/history?symbol=${encodeURIComponent(item.sym)}&resolution=${resCode}`)
              .then((r) => r.json())
              .then((histJson) => {
                if (!cancelled && histJson?.s === 'ok' && Array.isArray(histJson.bars) && histJson.bars.length > 0) {
                  setBarsByKey((prev) => ({
                    ...prev,
                    [item.key]: mergeRefreshedHistoryWithLiveBars(prev[item.key] ?? [], histJson.bars, item.tf),
                  }));
                }
              })
              .catch(() => {});
          }
        })
        .catch(() => {});
    };
    pollQuotes(true);
    const id = setInterval(() => pollQuotes(false), 10000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [trackedSymbolsKey]);

  // Compute Strategy Overlays ONLY when a user-uploaded strategy exists & Custom Studies when added
  useEffect(() => {
    if (activeBars.length === 0) return;

    if (activeStrategy) {
      fetch('/api/market/overlays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: activeSymbol,
          timeframe,
          strategy: activeStrategy,
        }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.overlays) setOverlays(data.overlays);
        })
        .catch(() => {});
    } else {
      setOverlays(null);
    }

    if (indicators.length > 0) {
      fetch('/api/market/indicators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: activeSymbol,
          timeframe,
          indicators,
        }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data.studies)) setCustomStudies(data.studies);
        })
        .catch(() => {});
    } else {
      setCustomStudies([]);
    }
  }, [activeSymbol, timeframe, activeStrategy, indicators, activeBars.length]);

  // Evaluate Price & RSI Alerts live against latest market telemetry
  useEffect(() => {
    if (!marketAnalysis) return;
    const activeForSymbol = alerts.filter(
      (a) => a.symbol === marketAnalysis.symbol && a.status === 'ACTIVE',
    );
    for (const al of activeForSymbol) {
      const triggered =
        (al.condition === 'crossing_up' && marketAnalysis.currentPrice >= al.targetValue) ||
        (al.condition === 'crossing_down' && marketAnalysis.currentPrice <= al.targetValue) ||
        (al.condition === 'rsi_overbought' && marketAnalysis.rsi14 >= al.targetValue) ||
        (al.condition === 'rsi_oversold' && marketAnalysis.rsi14 <= al.targetValue);

      if (triggered) {
        if (user?.uid) {
          updateAlertStatusInFirestore(al.id, 'TRIGGERED').catch(() => {});
        } else {
          setAlerts((prev) =>
            prev.map((item) => (item.id === al.id ? { ...item, status: 'TRIGGERED' } : item)),
          );
        }
      }
    }
  }, [marketAnalysis, alerts, user?.uid]);

  // Bar Replay Execution Engine: advance by timestamp anchor so switching timeframes keeps replay alive!
  const processReplayStep = useCallback(
    (bar: OHLCVBar | undefined) => {
      if (!bar) return;

      // 1. Evaluate any pending replay Limit / Stop orders against this stepped candle
      const matchingPending = pendingOrdersRef.current.filter(
        (o) => o.mode === 'replay' && o.symbol === activeSymbol,
      );
      const triggeredOrders: PendingOrder[] = [];
      for (const ord of matchingPending) {
        if (evaluatePendingOrderTrigger(ord, bar.low, bar.high)) {
          triggeredOrders.push(ord);
        }
      }
      if (triggeredOrders.length > 0) {
        const triggeredIds = new Set(triggeredOrders.map((o) => o.id));
        setPendingOrders((prev) => prev.filter((o) => !triggeredIds.has(o.id)));
      }

      const barIdxInActive = activeBars.findIndex((b) => b.time === bar.time);
      // Full causal chart visibility (zero 260-bar blindness!)
      const visibleSlice =
        barIdxInActive >= 0 ? activeBars.slice(0, barIdxInActive + 1) : activeBars;
      const atrSeriesStep = visibleSlice.length > 14 ? pineAtr(visibleSlice, 14) : [];
      const curAtrStep = atrSeriesStep[atrSeriesStep.length - 1] ?? null;
      const symMetaStep = symbols.find((s) => s.symbol === activeSymbol);
      const decStep = symMetaStep?.pricescale
        ? Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, symMetaStep.pricescale)))))
        : activeSymbol.startsWith('FX_IDC:')
          ? activeSymbol.includes('JPY')
            ? 3
            : 5
          : 2;

      let trailedDrawingPatch: Array<{ id: string; newSl: number; barTime: number }> = [];
      let trailToastMsg: string | null = null;
      let hasOpenAfterUpdate = false;

      setReplayTrades((prev) => {
        let equityDelta = 0;
        const newlyOpened: ReplayTrade[] = triggeredOrders.map((ord) => ({
          id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          symbol: ord.symbol,
          side: ord.side,
          entryTime: bar.time,
          entryPrice: ord.entryPrice,
          stopLoss: ord.stopLoss,
          initialStopLoss: ord.stopLoss,
          takeProfit: ord.takeProfit,
          quantity: ord.quantity,
          status: 'OPEN',
          pnl: 0,
          orderType: ord.orderType,
          linkedDrawingId: ord.linkedDrawingId,
        }));

        const next = prev.map((t) => {
          if (t.status !== 'OPEN') return t;

          let hitPrice: number | null = null;
          let exitReason: ReplayTrade['exitReason'] | undefined;

          if (t.side === 'LONG') {
            if (t.stopLoss > 0 && bar.low <= t.stopLoss) {
              hitPrice = t.stopLoss;
              exitReason = t.breakEvenActive && Math.abs(t.stopLoss - t.entryPrice) <= Math.abs(t.entryPrice - (t.initialStopLoss ?? t.stopLoss)) * 0.25
                ? 'BREAK_EVEN'
                : t.trailingActive
                  ? 'TRAILING_STOP'
                  : 'STOP_LOSS';
            } else if (t.takeProfit > 0 && bar.high >= t.takeProfit) {
              hitPrice = t.takeProfit;
              exitReason = 'TAKE_PROFIT';
            }
          } else {
            if (t.stopLoss > 0 && bar.high >= t.stopLoss) {
              hitPrice = t.stopLoss;
              exitReason = t.breakEvenActive && Math.abs(t.stopLoss - t.entryPrice) <= Math.abs(t.entryPrice - (t.initialStopLoss ?? t.stopLoss)) * 0.25
                ? 'BREAK_EVEN'
                : t.trailingActive
                  ? 'TRAILING_STOP'
                  : 'STOP_LOSS';
            } else if (t.takeProfit > 0 && bar.low <= t.takeProfit) {
              hitPrice = t.takeProfit;
              exitReason = 'TAKE_PROFIT';
            }
          }

          if (hitPrice !== null && exitReason) {
            const diff = t.side === 'LONG' ? hitPrice - t.entryPrice : t.entryPrice - hitPrice;
            const pnl = Number((diff * t.quantity).toFixed(2));
            equityDelta += pnl;
            return {
              ...t,
              status: 'CLOSED' as const,
              exitTime: bar.time,
              exitPrice: hitPrice,
              pnl,
              exitReason,
            };
          }

          // Apply causal trailing stop update on open replay trade
          if (trailingStopConfigRef.current.enabled && t.stopLoss > 0 && bar.time > t.entryTime) {
            const trailRes = evaluateTrailingStopStep({
              side: t.side,
              entryPrice: t.entryPrice,
              initialStopLoss: t.initialStopLoss ?? t.stopLoss,
              currentStopLoss: t.stopLoss,
              bar,
              recentBars: visibleSlice.slice(-20),
              atr: curAtrStep,
              config: trailingStopConfigRef.current,
              decimals: decStep,
            });
            if (trailRes.updated && trailRes.update) {
              if (t.linkedDrawingId) {
                trailedDrawingPatch.push({
                  id: t.linkedDrawingId,
                  newSl: trailRes.newStopLoss,
                  barTime: bar.time,
                });
              }
              trailToastMsg = `Trailing SL updated to ${trailRes.newStopLoss} (${trailRes.update.reason})`;
              hasOpenAfterUpdate = true;
              return {
                ...t,
                initialStopLoss: t.initialStopLoss ?? t.stopLoss,
                stopLoss: trailRes.newStopLoss,
                trailingActive: true,
                breakEvenActive: t.breakEvenActive || Boolean(trailRes.isBreakEvenMove),
                trailingUpdates: [...(t.trailingUpdates ?? []), trailRes.update],
              };
            }
          }

          hasOpenAfterUpdate = true;
          return t;
        });

        if (newlyOpened.length > 0) hasOpenAfterUpdate = true;
        if (equityDelta !== 0) {
          setReplayEquity((eq) => Number((eq + equityDelta).toFixed(2)));
        }
        return newlyOpened.length > 0 ? [...next, ...newlyOpened] : next;
      });

      if (trailedDrawingPatch.length > 0) {
        const patches = trailedDrawingPatch;
        setDrawings((prev) =>
          prev.map((d) => {
            const match = patches.find((p) => p.id === d.id);
            if (!match) return d;
            return {
              ...d,
              stopPrice: match.newSl,
              p2: d.p2 ? { ...d.p2, time: match.barTime } : d.p2,
              p3: d.p3 ? { ...d.p3, price: match.newSl } : { time: match.barTime, price: match.newSl },
              points: [{ time: match.barTime, price: match.newSl }],
            };
          }),
        );
      }
      if (trailToastMsg) {
        showPositionToast(trailToastMsg);
      }

      if (triggeredOrders.length > 0) {
        const first = triggeredOrders[0];
        showPositionToast(
          `Replay ${first.side === 'LONG' ? 'BUY' : 'SELL'} ${first.orderType} triggered @ ${first.entryPrice}`,
        );
      }

      // If Auto-Trade AI is ON during manual Replay stepping, auto-take qualifying setups with drawings!
      if (autoTradeEnabled && !aiReplayStatus && !hasOpenAfterUpdate && activeStrategy && visibleSlice.length >= 25) {
        const riskPct = Math.max(0.25, Math.min(5, settings.riskPerTradePct || 1));
        const evalRes = evaluateAiAgentSignalOnBars({
          visibleBars: visibleSlice,
          strategy: activeStrategy,
          symbol: activeSymbol,
          timeframe,
          accountCapital: replayEquity,
          riskPct,
          decimals: decStep,
        });
        if (evalRes.signal) {
          const sig = evalRes.signal;
          const drawId = `ai-rp-auto-${Date.now()}`;
          const createdDrawings: ChartDrawing[] = sig.recommendedDrawings.map((d, dIdx) => ({
            ...d,
            id: d.tool === 'long_pos' || d.tool === 'short_pos' ? drawId : `${drawId}-ctx-${dIdx}`,
          }));
          setDrawings((prev) => [...prev, ...createdDrawings]);
          const riskDollars = replayEquity * (riskPct / 100);
          const stopDist = Math.max(1e-6, Math.abs(sig.entryPrice - sig.stopLoss));
          const qty = Number((riskDollars / stopDist).toFixed(symMetaStep?.market === 'forex' ? 0 : 4));
          setReplayTrades((prev) => [
            ...prev,
            {
              id: `rt-ai-${Date.now()}`,
              symbol: activeSymbol,
              side: sig.side,
              entryTime: bar.time,
              entryPrice: sig.entryPrice,
              stopLoss: sig.stopLoss,
              initialStopLoss: sig.stopLoss,
              takeProfit: sig.takeProfit,
              quantity: qty,
              status: 'OPEN',
              pnl: 0,
              linkedDrawingId: drawId,
              rationale: sig.comprehension.summary,
              comprehension: sig.comprehension,
              newsContext: sig.newsContext,
            },
          ]);
          showPositionToast(
            `AI Replay Auto-Trade ${sig.side} @ ${sig.entryPrice} (${sig.newsContext?.status ?? 'CLEAR'})`,
          );
        }
      }
    },
    [
      activeBars,
      activeStrategy,
      activeSymbol,
      aiReplayStatus,
      autoTradeEnabled,
      replayEquity,
      settings.riskPerTradePct,
      showPositionToast,
      symbols,
      timeframe,
    ],
  );

  // Build accurate post-session replay summary report
  const buildAndOpenReplaySummary = useCallback(
    (finalTrades: ReplayTrade[], finalEquity: number, endBarTime: number | null) => {
      const closed = finalTrades.filter((t) => t.status === 'CLOSED');
      const wins = closed.filter((t) => t.pnl > 0);
      const losses = closed.filter((t) => t.pnl < 0);
      const breakeven = closed.filter((t) => t.pnl === 0).length;
      const grossProfit = wins.reduce((sum, t) => sum + t.pnl, 0);
      const grossLoss = Math.abs(losses.reduce((sum, t) => sum + t.pnl, 0));
      const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;
      const avgWin = wins.length > 0 ? grossProfit / wins.length : 0;
      const avgLoss = losses.length > 0 ? grossLoss / losses.length : 0;
      const avgRr = avgLoss > 0 ? avgWin / avgLoss : 0;

      // Max drawdown from realized equity curve
      let running = replayStartingCapital;
      let peak = running;
      let maxDdPct = 0;
      for (const t of closed) {
        running += t.pnl;
        if (running > peak) peak = running;
        const dd = peak > 0 ? ((peak - running) / peak) * 100 : 0;
        if (dd > maxDdPct) maxDdPct = dd;
      }

      const netPnl = Number((finalEquity - replayStartingCapital).toFixed(2));
      const netPnlPct =
        replayStartingCapital > 0
          ? Number(((netPnl / replayStartingCapital) * 100).toFixed(2))
          : 0;
      const pnls = closed.map((t) => t.pnl);
      const summary: ReplaySessionSummary = {
        id: `rs-${Date.now()}`,
        symbol: activeSymbol,
        startingCapital: replayStartingCapital,
        endingBalance: Number(finalEquity.toFixed(2)),
        netPnl,
        netPnlPct,
        totalTrades: closed.length,
        wins: wins.length,
        losses: losses.length,
        breakeven,
        winRate: closed.length > 0 ? Number(((wins.length / closed.length) * 100).toFixed(1)) : 0,
        profitFactor: Number.isFinite(profitFactor) ? Number(profitFactor.toFixed(2)) : Infinity,
        avgRr: Number(avgRr.toFixed(2)),
        maxDrawdownPct: Number(maxDdPct.toFixed(2)),
        bestTradePnl: pnls.length ? Math.max(...pnls) : 0,
        worstTradePnl: pnls.length ? Math.min(...pnls) : 0,
        timeframesUsed: replayTimeframesUsed.length ? replayTimeframesUsed : [timeframe],
        startTime: replayStartTime,
        endTime: endBarTime,
        trades: closed,
        completedAt: new Date().toISOString(),
      };
      setLastReplaySummary(summary);
      setReplaySummaryOpen(true);

      // Archive completed replay/backtest session into dedicated History (Fix #4)
      if (closed.length > 0 || summary.startTime) {
        let eqRun = replayStartingCapital;
        const eqCurve: Array<{ time: number; equity: number }> = [];
        if (summary.startTime) eqCurve.push({ time: summary.startTime, equity: replayStartingCapital });
        const btTrades: import('./types/trading').BacktestTrade[] = closed.map((t) => {
          eqRun = Number((eqRun + t.pnl).toFixed(2));
          if (t.exitTime) eqCurve.push({ time: t.exitTime, equity: eqRun });
          return {
            id: t.id,
            side: t.side,
            entryTime: t.entryTime,
            exitTime: t.exitTime ?? t.entryTime,
            entryPrice: t.entryPrice,
            exitPrice: t.exitPrice ?? t.entryPrice,
            stopLoss: t.stopLoss,
            takeProfit: t.takeProfit,
            pnl: t.pnl,
            pnlPct: replayStartingCapital > 0 ? Number(((t.pnl / replayStartingCapital) * 100).toFixed(2)) : 0,
            rr: t.stopLoss && Math.abs(t.entryPrice - t.stopLoss) > 0
              ? Number(
                  (
                    ((t.side === 'LONG' ? (t.exitPrice ?? t.entryPrice) - t.entryPrice : t.entryPrice - (t.exitPrice ?? t.entryPrice)) /
                      Math.abs(t.entryPrice - t.stopLoss))
                  ).toFixed(2),
                )
              : 0,
            session: 'new_york',
            exitReason: t.exitReason === 'TP' ? 'TP' : t.exitReason === 'SL' ? 'SL' : 'SIGNAL_EXIT',
            reason: t.rationale || 'Replay session execution',
            comprehension: t.comprehension,
          };
        });
        const archivedReplay: BacktestResult = {
          id: `bt-replay-${summary.id}`,
          strategyId: activeStrategy?.id || 'manual-replay',
          strategyVersion: activeStrategy?.strategyVersion ?? 1,
          strategyName: activeStrategy ? `${activeStrategy.name} (Replay)` : 'Bar Replay Session',
          symbol: summary.symbol,
          timeframe,
          windowStart: summary.startTime ? new Date(summary.startTime * 1000).toISOString().slice(0, 10) : '',
          windowEnd: summary.endTime ? new Date(summary.endTime * 1000).toISOString().slice(0, 10) : '',
          initialCapital: summary.startingCapital,
          finalEquity: summary.endingBalance,
          totalReturnPct: summary.netPnlPct,
          winRate: summary.winRate,
          profitFactor: Number.isFinite(summary.profitFactor) ? summary.profitFactor : 0,
          maxDrawdownPct: summary.maxDrawdownPct,
          sharpeRatio: 0,
          totalTrades: summary.totalTrades,
          winningTrades: summary.wins,
          losingTrades: summary.losses,
          skippedBySession: 0,
          skippedByDailyCap: 0,
          sessionRespect: settings.enforceSessionSchedule,
          sessionBreakdown: [],
          equityCurve: eqCurve,
          trades: btTrades,
          verdict: summary.netPnlPct >= 5 && summary.profitFactor >= 1.3 ? 'PROMISING' : summary.netPnlPct >= 0 ? 'MODERATE' : 'NEEDS_REFINEMENT',
          verdictReason: `Archived Replay session (${summary.totalTrades} trades, ${summary.winRate}% win rate, ${summary.netPnlPct >= 0 ? '+' : ''}${summary.netPnlPct}% return).`,
          status: 'COMPLETED',
          configUsed: {
            initialCapital: summary.startingCapital,
            riskPerTradePct: settings.riskPerTradePct || 1,
            enforceSessionSchedule: settings.enforceSessionSchedule,
            timezone: settings.timezone,
            activeSessions: settings.activeSessions,
            maxTradesPerDay: settings.maxTradesPerDay,
            sourceOfTruth: 'manual_override',
          },
          createdAt: summary.completedAt,
        };
        archiveBacktestRun(archivedReplay);
      }
    },
    [
      activeStrategy,
      activeSymbol,
      archiveBacktestRun,
      replayStartingCapital,
      replayStartTime,
      replayTimeframesUsed,
      settings.activeSessions,
      settings.enforceSessionSchedule,
      settings.maxTradesPerDay,
      settings.riskPerTradePct,
      settings.timezone,
      timeframe,
    ],
  );

  const handleFinishReplay = useCallback(() => {
    setReplayPlaying(false);
    const bar = activeBars[replayIndex] ?? activeBars[activeBars.length - 1] ?? null;
    let equityDelta = 0;
    const finalizedTrades: ReplayTrade[] = replayTrades.map((t) => {
      if (t.status !== 'OPEN' || !bar) return t;
      const diff = t.side === 'LONG' ? bar.close - t.entryPrice : t.entryPrice - bar.close;
      const pnl = Number((diff * t.quantity).toFixed(2));
      equityDelta += pnl;
      return {
        ...t,
        status: 'CLOSED' as const,
        exitTime: bar.time,
        exitPrice: bar.close,
        pnl,
        exitReason: 'SESSION_END' as const,
      };
    });
    const finalEquity = Number((replayEquity + equityDelta).toFixed(2));
    buildAndOpenReplaySummary(finalizedTrades, finalEquity, bar?.time ?? replayTime);
    cleanupTemporaryBacktestAndReplayArtifacts();
    setReplayEquity(replayStartingCapital);
  }, [
    activeBars,
    buildAndOpenReplaySummary,
    cleanupTemporaryBacktestAndReplayArtifacts,
    replayEquity,
    replayIndex,
    replayStartingCapital,
    replayTime,
    replayTrades,
  ]);

  useEffect(() => {
    if (replayMode !== 'playing' || !replayPlaying || aiReplayStatus) return;
    const delayMs = Math.max(120, Math.round(1200 / Math.max(0.25, replaySpeed)));
    const timer = setInterval(() => {
      if (replayIndex >= activeBars.length - 1) {
        handleFinishReplay();
        return;
      }
      const nextBar = activeBars[replayIndex + 1];
      if (!nextBar) {
        setReplayPlaying(false);
        return;
      }
      setReplayTime(nextBar.time);
      processReplayStep(nextBar);
    }, delayMs);
    return () => clearInterval(timer);
  }, [replayMode, replayPlaying, replaySpeed, replayIndex, activeBars, processReplayStep, handleFinishReplay, aiReplayStatus]);

  // Track every timeframe the trader switches across during the SAME active replay session
  useEffect(() => {
    if (replayMode === 'playing') {
      setReplayTimeframesUsed((prev) => (prev.includes(timeframe) ? prev : [...prev, timeframe]));
    }
  }, [replayMode, timeframe]);

  // Reset replay ONLY when symbol changes — NEVER when timeframe changes!
  const prevReplaySymbolRef = useRef(activeSymbol);
  useEffect(() => {
    if (prevReplaySymbolRef.current !== activeSymbol) {
      prevReplaySymbolRef.current = activeSymbol;
      cleanupTemporaryBacktestAndReplayArtifacts();
      setReplayEquity(replayStartingCapital);
    }
  }, [activeSymbol, cleanupTemporaryBacktestAndReplayArtifacts, replayStartingCapital]);

  const handleToggleReplayMode = () => {
    setActiveTab('workspace');
    setChartMode('strategy');
    if (replayMode === 'idle') {
      const cap = Math.max(10, traderProfile.fictionalCapital || replayStartingCapital || 200);
      setReplayStartingCapital(cap);
      setReplayEquity(cap);
      setReplayMode('selecting');
      setReplayPlaying(false);
      setReplayTime(null);
      setReplayStartTime(null);
      setReplayTrades([]);
      setReplayTimeframesUsed([timeframe]);
    } else {
      cleanupTemporaryBacktestAndReplayArtifacts();
    }
  };

  const handleSelectReplayStartTime = (barTime: number) => {
    if (activeBars.length < 5) return;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < activeBars.length; i++) {
      const dist = Math.abs(activeBars[i].time - barTime);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const clamped = Math.min(Math.max(bestIdx, Math.min(5, activeBars.length - 2)), activeBars.length - 2);
    const chosenTime = activeBars[clamped].time;
    setReplayTime(chosenTime);
    setReplayStartTime(chosenTime);
    setReplayTimeframesUsed([timeframe]);
    setReplayMode('playing');
    setReplayPlaying(false);
    setReplayTrades([]);
    setReplayEquity(replayStartingCapital);
  };

  const handleJumpReplayPreset = async (daysBack: number) => {
    if (activeBars.length < 5) return;
    setReplayPresetNotice(null);
    let workingBars = activeBars;
    const latestTime = workingBars[workingBars.length - 1].time;
    const targetSec = latestTime - daysBack * 86400;

    // If requested lookback (e.g. 1Y / 2Y / 3Y) predates currently loaded bars, fetch deeper history automatically
    if (workingBars[0].time > targetSec + 5 * 86400) {
      setReplayPresetLoading(true);
      try {
        const resStr = TIMEFRAME_TO_UDF_RESOLUTION[timeframe] || '60';
        const startIso = new Date((targetSec - 14 * 86400) * 1000).toISOString().slice(0, 10);
        const resp = await fetch(
          `/api/datafeed/history?symbol=${encodeURIComponent(activeSymbol)}&resolution=${encodeURIComponent(resStr)}&startDate=${encodeURIComponent(startIso)}`,
        );
        const json = await resp.json();
        if (json.s === 'ok' && Array.isArray(json.bars) && json.bars.length > 0) {
          const fetched = json.bars as OHLCVBar[];
          const mergedMap = new Map<number, OHLCVBar>();
          for (const b of fetched) mergedMap.set(b.time, b);
          for (const b of workingBars) mergedMap.set(b.time, b);
          workingBars = Array.from(mergedMap.values()).sort((a, b) => a.time - b.time);
          const key = `${activeSymbol}:${timeframe}`;
          setBarsByKey((prev) => ({ ...prev, [key]: workingBars }));
          if (json.dataSource) {
            setProvenanceByKey((prev) => ({
              ...prev,
              [key]: {
                ...(prev[key] ?? {
                  dataSource: json.dataSource,
                  provider: json.provider || 'Yahoo Finance',
                  fetchedAt: Date.now(),
                }),
                earliestTime: workingBars[0]?.time,
                latestTime: workingBars[workingBars.length - 1]?.time,
                hasMoreHistory: Boolean(json.hasMoreHistory),
              },
            }));
          }
        }
      } catch {
        // Proceed with currently available bars
      } finally {
        setReplayPresetLoading(false);
      }
    }

    // Find bar closest to targetSec while leaving a small warmup window at the left edge
    const minStartIdx = Math.min(10, Math.max(1, workingBars.length - 2));
    const maxStartIdx = workingBars.length - 2;
    let bestIdx = minStartIdx;
    let bestDist = Infinity;
    for (let i = minStartIdx; i <= maxStartIdx; i++) {
      const dist = Math.abs(workingBars[i].time - targetSec);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }

    if (workingBars[0].time > targetSec + 14 * 86400) {
      const earliestIso = new Date(workingBars[0].time * 1000).toISOString().slice(0, 10);
      setReplayPresetNotice(
        `${timeframe.toUpperCase()} provider history starts ${earliestIso}; started replay at earliest real bar (switch to 1D for 20+ years).`,
      );
    }

    const chosenTime = workingBars[bestIdx].time;
    setReplayTime(chosenTime);
    setReplayStartTime(chosenTime);
    setReplayTimeframesUsed([timeframe]);
    setReplayMode('playing');
    setReplayPlaying(false);
    setReplayTrades([]);
    setReplayEquity(replayStartingCapital);
  };

  const handleStepForwardReplay = () => {
    if (replayIndex >= activeBars.length - 1) return;
    const nextBar = activeBars[replayIndex + 1];
    if (!nextBar) return;
    setReplayTime(nextBar.time);
    processReplayStep(nextBar);
  };

  const handlePlaceReplayOrder = (order: {
    side: 'LONG' | 'SHORT';
    orderType?: OrderType;
    entryPrice?: number;
    stopLoss: number;
    takeProfit: number;
    riskPct: number;
    linkedDrawingId?: string;
  }) => {
    const bar = activeBars[replayIndex];
    if (!bar) return;
    const meta = symbols.find((s) => s.symbol === activeSymbol);
    const decimals = meta?.pricescale
      ? Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, meta.pricescale)))))
      : 4;
    const requestedType: OrderType = order.orderType ?? 'MARKET';
    const entry =
      requestedType === 'MARKET'
        ? bar.close
        : typeof order.entryPrice === 'number' && order.entryPrice > 0
          ? order.entryPrice
          : bar.close;
    const stopDist =
      order.stopLoss > 0
        ? Math.max(1e-6, Math.abs(entry - order.stopLoss))
        : Math.max(entry * 0.005, 1e-4);
    const riskDollars = replayEquity * (order.riskPct / 100);
    const qty = Number((riskDollars / stopDist).toFixed(meta?.market === 'forex' ? 0 : 4));

    if (requestedType === 'LIMIT' || requestedType === 'STOP') {
      const pending: PendingOrder = {
        id: `po-rp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol: activeSymbol,
        market: meta?.market || 'stocks',
        side: order.side,
        orderType: requestedType,
        entryPrice: Number(entry.toFixed(decimals)),
        stopLoss: order.stopLoss > 0 ? Number(order.stopLoss.toFixed(decimals)) : 0,
        takeProfit: order.takeProfit > 0 ? Number(order.takeProfit.toFixed(decimals)) : 0,
        quantity: qty,
        riskPct: order.riskPct,
        mode: 'replay',
        createdTime: bar.time,
        linkedDrawingId: order.linkedDrawingId,
      };
      // If price already satisfies the trigger on the current bar, fill immediately; otherwise queue pending
      if (!evaluatePendingOrderTrigger(pending, bar.close, bar.close, bar.close)) {
        setPendingOrders((prev) => [...prev, pending]);
        showPositionToast(
          `Replay ${order.side === 'LONG' ? 'BUY' : 'SELL'} ${requestedType} placed @ ${pending.entryPrice}`,
        );
        return;
      }
    }

    const newTrade: ReplayTrade = {
      id: `rt-${Date.now()}`,
      symbol: activeSymbol,
      side: order.side,
      entryTime: bar.time,
      entryPrice: Number(entry.toFixed(decimals)),
      stopLoss: order.stopLoss > 0 ? Number(order.stopLoss.toFixed(decimals)) : 0,
      takeProfit: order.takeProfit > 0 ? Number(order.takeProfit.toFixed(decimals)) : 0,
      quantity: qty,
      status: 'OPEN',
      pnl: 0,
      orderType: requestedType,
      linkedDrawingId: order.linkedDrawingId,
    };
    setReplayTrades((prev) => [...prev, newTrade]);
    showPositionToast(
      `Replay ${order.side === 'LONG' ? 'BUY' : 'SELL'} filled @ ${newTrade.entryPrice}`,
    );
  };

  const handleCloseOpenReplayTrade = () => {
    const bar = activeBars[replayIndex];
    if (!bar) return;
    let delta = 0;
    setReplayTrades((prev) =>
      prev.map((t) => {
        if (t.status !== 'OPEN') return t;
        const diff = t.side === 'LONG' ? bar.close - t.entryPrice : t.entryPrice - bar.close;
        const pnl = Number((diff * t.quantity).toFixed(2));
        delta += pnl;
        return {
          ...t,
          status: 'CLOSED',
          exitTime: bar.time,
          exitPrice: bar.close,
          pnl,
          exitReason: 'MANUAL',
        };
      }),
    );
    if (delta !== 0) setReplayEquity((eq) => Number((eq + delta).toFixed(2)));
  };

  const stopLiveAiReplay = useCallback(() => {
    aiReplayTokenRef.current += 1;
    setActiveTool('cursor');
    cleanupTemporaryBacktestAndReplayArtifacts();
  }, [cleanupTemporaryBacktestAndReplayArtifacts]);

  const startLiveAiReplay = useCallback(
    async (opts: {
      symbol?: string;
      timeframe?: Timeframe;
      startDate?: string;
      endDate?: string;
      initialCapital?: number;
      plannedTrades?: import('./types/trading').BacktestTrade[];
      trailingStop?: TrailingStopConfig;
    }) => {
      const token = aiReplayTokenRef.current + 1;
      aiReplayTokenRef.current = token;
      const alive = () => aiReplayTokenRef.current === token;
      const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
      const waitWithPaceAndPause = async (multiplier = 1) => {
        while (alive() && !replayPlayingRef.current) {
          await pause(120);
        }
        if (!alive()) return;
        let elapsed = 0;
        while (alive()) {
          while (alive() && !replayPlayingRef.current) {
            await pause(120);
          }
          if (!alive()) return;
          const targetMs = Math.max(
            45,
            Math.round((1200 / Math.max(0.25, replaySpeedRef.current)) * multiplier),
          );
          if (elapsed >= targetMs) break;
          const slice = Math.min(60, targetMs - elapsed);
          await pause(slice);
          elapsed += slice;
        }
      };

      const targetSym = opts.symbol || activeSymbol;
      // For Top-Down SMC/Price Action strategies, if the caller didn't force an LTF and the strategy's
      // nominal timeframe is HTF (4H), step down to the lower execution timeframe (1H/15m) for entries while analyzing HTF top-down!
      const rawTargetTf = opts.timeframe || timeframe;
      const isTopDownSmc =
        activeStrategy?.engineType === 'price_action' &&
        /\b(top[- ]?down|smc|smart money|supply\s*(?:&|and)\s*demand|market\s+structure)\b/i.test(
          `${activeStrategy.name} ${activeStrategy.methodology} ${activeStrategy.description}`,
        );
      const targetTf: Timeframe =
        !opts.timeframe && isTopDownSmc && rawTargetTf === '4h' ? '1h' : rawTargetTf;
      const effectiveTrailing = opts.trailingStop ?? trailingStopConfigRef.current;
      if (opts.trailingStop) {
        setTrailingStopConfig(opts.trailingStop);
        trailingStopConfigRef.current = opts.trailingStop;
      }

      // Helpers that write directly to the flat `drawings` state tagged with `targetSym`
      const appendReplayDrawings = (items: ChartDrawing[]) => {
        if (items.length === 0) return;
        const tagged = items.map((d) => ({ ...d, symbol: targetSym }));
        setDrawings((prev) => [...prev, ...tagged]);
      };
      const patchReplayDrawing = (
        drawId: string,
        updater: (d: ChartDrawing) => ChartDrawing,
      ) => {
        setDrawings((prev) => prev.map((d) => (d.id === drawId ? updater(d) : d)));
      };

      setAiNewsAlertBanner(null);
      try {

      setActiveTab('workspace');
      setChartMode('strategy');
      setOverlayBacktestOnChart(false);
      // Prevent the symbol-switch effect from cancelling this AI replay & sync focused pane immediately
      prevReplaySymbolRef.current = targetSym;
      setPanes((prev) =>
        prev.map((p, idx) =>
          idx === activePaneIdx ? { ...p, symbol: targetSym, timeframe: targetTf } : p,
        ),
      );
      if (targetSym !== activeSymbol) setActiveSymbol(targetSym);
      if (targetTf !== timeframe) setTimeframe(targetTf);

      // Step 1: Visibly highlight and press the real top-bar Replay button
      setAiFocusedControl('replay_btn');
      setAiReplayStatus(
        `AI initializing Replay on ${targetSym.split(':')[1] || targetSym} (${targetTf.toUpperCase()}${opts.startDate ? ` from ${opts.startDate}` : ''})`,
      );
      await pause(350);
      if (!alive()) return;

      // Load full real historical bars for this symbol/timeframe (back to startDate if specified)
      const cacheKey = `${targetSym}:${targetTf}`;
      let replayBars: OHLCVBar[] = barsByKey[cacheKey] ?? [];
      const reqStartSec = opts.startDate ? Math.floor(Date.parse(`${opts.startDate}T00:00:00Z`) / 1000) : null;
      const needsFetchForDate =
        replayBars.length < 40 ||
        (reqStartSec !== null && Number.isFinite(reqStartSec) && replayBars[0].time > reqStartSec + 7 * 86400);

      if (needsFetchForDate) {
        try {
          const resParam = TIMEFRAME_TO_UDF_RESOLUTION[targetTf] || '60';
          const fetchStartIso =
            reqStartSec && Number.isFinite(reqStartSec)
              ? new Date((reqStartSec - 45 * 86400) * 1000).toISOString().slice(0, 10)
              : undefined;
          const url = `/api/datafeed/history?symbol=${encodeURIComponent(targetSym)}&resolution=${encodeURIComponent(resParam)}${fetchStartIso ? `&startDate=${encodeURIComponent(fetchStartIso)}` : ''}`;
          const res = await fetch(url);
          const json = (await res.json()) as {
            s?: string;
            bars?: OHLCVBar[];
            t?: number[];
            o?: number[];
            h?: number[];
            l?: number[];
            c?: number[];
            v?: number[];
          };
          let fetched: OHLCVBar[] = [];
          if (Array.isArray(json.bars) && json.bars.length > 0) {
            fetched = json.bars;
          } else if (json.s === 'ok' && json.t && json.o && json.h && json.l && json.c) {
            fetched = json.t.map((t, i) => ({
              time: t,
              open: json.o![i],
              high: json.h![i],
              low: json.l![i],
              close: json.c![i],
              volume: json.v?.[i] ?? 0,
            }));
          }
          if (fetched.length >= 40) {
            const mergedMap = new Map<number, OHLCVBar>();
            for (const b of fetched) mergedMap.set(b.time, b);
            for (const b of replayBars) mergedMap.set(b.time, b);
            replayBars = Array.from(mergedMap.values()).sort((a, b) => a.time - b.time);
            setBarsByKey((prev) => ({ ...prev, [cacheKey]: replayBars }));
          }
        } catch {
          // fall back to activeBars below
        }
      }
      if (!alive()) return;
      if (replayBars.length < 40) replayBars = activeBars;
      if (replayBars.length < 35) {
        setAiFocusedControl(null);
        setAiReplayStatus(null);
        return;
      }

      // Operationalize strategy cleanly so real video/document strategies run with full rules & avoid regulations
      const opResult = activeStrategy ? operationalizeStrategyForAiAgent(activeStrategy, targetTf) : null;
      const effectiveStrat = opResult?.ok ? opResult.resolvedStrategy : activeStrategy;
      if (opResult && !opResult.ok) {
        const blockMsg =
          opResult.profile.cannotOperationalizeReason ||
          'Active strategy lacks documented rules to replay.';
        setAiFocusedControl(null);
        setAiReplayStatus(`Paused: ${blockMsg}`);
        showPositionToast(blockMsg);
        await pause(3200);
        if (alive()) setAiReplayStatus(null);
        return;
      }

      // Pre-load full Top-Down timeframe cascade (e.g. 1D -> 4H -> 1H -> 15m) so the AI sees the ENTIRE chart across all timeframes
      // and can navigate BOTH UP and DOWN seamlessly!
      const hierarchy = resolveTraderTimeframeHierarchy(effectiveStrat, targetTf);
      const topDownCascade = buildTopDownTimeframeCascade(effectiveStrat, targetTf);
      const mtfBarsByTf: Partial<Record<Timeframe, OHLCVBar[]>> = {
        [targetTf]: replayBars,
      };
      const cascadeStartIso =
        reqStartSec && Number.isFinite(reqStartSec)
          ? new Date((reqStartSec - 45 * 86400) * 1000).toISOString().slice(0, 10)
          : undefined;

      await Promise.all(
        topDownCascade.orderedHighToLow
          .filter((tf) => tf !== targetTf)
          .map(async (tf) => {
            const tfKey = `${targetSym}:${tf}`;
            const existing = barsByKey[tfKey];
            const coversStart =
              existing &&
              existing.length >= 20 &&
              (!reqStartSec || existing[0].time <= reqStartSec + 7 * 86400);
            if (coversStart) {
              mtfBarsByTf[tf] = existing;
              return;
            }
            try {
              const tfResParam = TIMEFRAME_TO_UDF_RESOLUTION[tf];
              if (!tfResParam) return;
              const tfUrl = `/api/datafeed/history?symbol=${encodeURIComponent(targetSym)}&resolution=${encodeURIComponent(tfResParam)}${cascadeStartIso ? `&startDate=${encodeURIComponent(cascadeStartIso)}` : ''}`;
              const hResp = await fetch(tfUrl);
              const hJson = (await hResp.json()) as { bars?: OHLCVBar[] };
              if (Array.isArray(hJson.bars) && hJson.bars.length >= 16) {
                mtfBarsByTf[tf] = hJson.bars;
                setBarsByKey((prev) => ({ ...prev, [tfKey]: hJson.bars! }));
              }
            } catch {
              // causal resampling fallback handled internally
            }
          }),
      );
      if (!alive()) return;
      const htfBars = mtfBarsByTf[hierarchy.biasTimeframe];

      // Load Forex Factory Economic Calendar (live + historical archive) for this exact traded asset!
      let ffNewsEvents: ForexFactoryEvent[] = generateVerifiedHistoricalMacroCalendar(2024, 2026);
      try {
        const earliestIso = new Date(replayBars[0].time * 1000).toISOString().slice(0, 10);
        const latestIso = new Date(replayBars[replayBars.length - 1].time * 1000).toISOString().slice(0, 10);
        const ffResp = await authFetch(
          `/api/news/forex-factory?symbol=${encodeURIComponent(targetSym)}&startDate=${encodeURIComponent(earliestIso)}&endDate=${encodeURIComponent(latestIso)}`,
        );
        if (ffResp.ok) {
          const ffJson = (await ffResp.json()) as { events?: ForexFactoryEvent[] };
          if (Array.isArray(ffJson.events) && ffJson.events.length > 0) {
            ffNewsEvents = ffJson.events;
          }
        }
      } catch {
        // fallback verified historical schedule already loaded
      }
      if (!alive()) return;

      // Allow symbol/timeframe switch effect to settle before starting Replay state
      await pause(180);
      if (!alive()) return;

      const cap = Math.max(
        10,
        (typeof opts.initialCapital === 'number' && Number.isFinite(opts.initialCapital) && opts.initialCapital >= 10
          ? opts.initialCapital
          : null) ??
          (traderProfile.fictionalCapital >= 10 ? traderProfile.fictionalCapital : null) ??
          replayStartingCapital ??
          10000,
      );
      setReplayStartingCapital(cap);
      setReplayEquity(cap);
      setReplayTrades([]);
      // Clear only previous AI-generated replay drawings on targetSym so every new replay starts spotless (preserves all user manual drawings)
      setDrawings((prev) =>
        prev.filter((d) => !(d.symbol === targetSym && d.id.startsWith('ai-pos-'))),
      );
      setReplayTimeframesUsed([targetTf]);
      setReplayPlaying(false);

      // Step 2: Open Bar Replay period selector and visibly choose the start date/time
      setReplayMode('selecting');
      setAiFocusedControl('period_selector');

      const findNearestBarIdx = (targetSec: number, minIdx = 30, maxIdx = replayBars.length - 2) => {
        let best = Math.min(Math.max(minIdx, 30), maxIdx);
        let bestDist = Infinity;
        for (let i = minIdx; i <= maxIdx; i++) {
          const d = Math.abs(replayBars[i].time - targetSec);
          if (d < bestDist) {
            bestDist = d;
            best = i;
          }
        }
        return best;
      };

      const meta = symbols.find((s) => s.symbol === targetSym);
      const decimals = meta?.pricescale
        ? Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, meta.pricescale)))))
        : targetSym.startsWith('FX_IDC:')
          ? targetSym.includes('JPY')
            ? 3
            : 5
          : 2;
      const riskPct = Math.max(0.25, Math.min(5, settings.riskPerTradePct || 1));

      const plannedList = (opts.plannedTrades || []).filter(
        (t) => t.entryTime >= replayBars[0].time && t.entryTime <= replayBars[replayBars.length - 1].time,
      );
      const plannedEntryIdxs = plannedList.map((t) => findNearestBarIdx(t.entryTime, 30, replayBars.length - 2));

      let startIdx = Math.max(32, replayBars.length - 140);
      let endIdx = replayBars.length - 1;

      if (opts.startDate) {
        const targetSec = Math.floor(Date.parse(`${opts.startDate}T00:00:00Z`) / 1000);
        if (Number.isFinite(targetSec)) {
          startIdx = findNearestBarIdx(targetSec, 30, replayBars.length - 10);
        }
        if (opts.endDate) {
          const endSec = Math.floor(Date.parse(`${opts.endDate}T23:59:59Z`) / 1000);
          if (Number.isFinite(endSec)) {
            endIdx = Math.max(startIdx + 12, findNearestBarIdx(endSec, startIdx + 10, replayBars.length - 1));
          }
        } else {
          endIdx = Math.min(replayBars.length - 1, startIdx + 900);
        }
      } else if (plannedList.length > 0 && plannedEntryIdxs.length > 0) {
        const firstEntryIdx = plannedEntryIdxs[0];
        const capTrades = plannedList.slice(0, 6);
        const lastTrade = capTrades[capTrades.length - 1];
        const lastExitIdx = findNearestBarIdx(lastTrade.exitTime || lastTrade.entryTime, firstEntryIdx, replayBars.length - 1);
        startIdx = Math.max(30, firstEntryIdx - 16);
        endIdx = Math.min(replayBars.length - 1, Math.max(lastExitIdx + 14, startIdx + 140));
      }

      // Precompute strictly causal AI Comprehension + Forex Factory News timeline across the FULL chart history
      // (zero 240-bar truncation — AI sees every unmitigated HTF/LTF zone & full Top-Down cascade!)
      const scopedReplayBars = replayBars.slice(0, endIdx + 1);
      const scopedEndTime = replayBars[endIdx]?.time ?? Infinity;
      const scopedHtfBars = htfBars
        ? htfBars.filter((b) => b.time <= scopedEndTime)
        : undefined;
      const scopedMtfBarsByTf: Partial<Record<Timeframe, OHLCVBar[]>> = {};
      for (const [tfKey, tfList] of Object.entries(mtfBarsByTf) as Array<[Timeframe, OHLCVBar[]]>) {
        if (Array.isArray(tfList) && tfList.length > 0) {
          scopedMtfBarsByTf[tfKey] = tfList.filter((b) => b.time <= scopedEndTime);
        }
      }

      const causalTimeline = effectiveStrat
        ? evaluateAiAgentCausalTimeline({
            bars: scopedReplayBars,
            htfBars: scopedHtfBars,
            mtfBarsByTf: scopedMtfBarsByTf,
            strategy: effectiveStrat,
            symbol: targetSym,
            timeframe: targetTf,
            accountCapital: cap,
            riskPct,
            decimals,
            newsEvents: ffNewsEvents,
            enforceNewsGuard: true,
          })
        : null;
      const timelineSignalsMap = new Map<
        number,
        import('./lib/aiTradingAgent').CausalAiAgentSignalEntry
      >();
      const timelineSignalsList: import('./lib/aiTradingAgent').CausalAiAgentSignalEntry[] = [];
      if (causalTimeline && !('blocked' in causalTimeline)) {
        for (const sig of causalTimeline.signals) {
          timelineSignalsMap.set(sig.barIndex, sig);
          timelineSignalsList.push(sig);
        }
      }
      const newsPolicyForStrat = deriveNewsPolicyFromStrategy(effectiveStrat);

      if (!opts.startDate && plannedList.length === 0 && timelineSignalsList.length > 0) {
        // Position start ~14 bars before the first real documented-rule setup in the replay slice
        const recentSig =
          timelineSignalsList.find((s) => s.barIndex >= Math.max(32, replayBars.length - 220)) ??
          timelineSignalsList[timelineSignalsList.length - 1];
        startIdx = Math.max(30, recentSig.barIndex - 14);
        endIdx = Math.min(replayBars.length - 1, Math.max(recentSig.barIndex + 80, startIdx + 140));
      }

      const startTime = replayBars[startIdx].time;
      const startDateStr = new Date(startTime * 1000).toISOString().slice(0, 10);
      const trailBadge = effectiveTrailing.enabled
        ? `Trail: ${effectiveTrailing.mode.replace('_', ' ')}`
        : 'Static SL/TP';

      // Evaluate full Top-Down Analysis across the cascade at replay start and visibly walk timeframes top-down!
      const initialTopDown = evaluateTopDownAnalysisSnapshot({
        bars: replayBars.slice(0, startIdx + 1),
        mtfBarsByTf,
        strategy: effectiveStrat,
        executionTimeframe: targetTf,
        asOfTimeSec: startTime,
      });

      setReplayStartTime(startTime);
      setReplayTime(startTime);
      setReplayMode('playing');
      setReplayPlaying(true);
      replayPlayingRef.current = true;
      setRightDrawer('ai_chat');

      // Visible Top-Down Analysis Walkthrough: step DOWN through the timeframe cascade (e.g. 1D -> 4H -> 1H -> 15m)
      for (const snap of initialTopDown.cascade) {
        if (!alive()) return;
        setPanes((prev) =>
          prev.map((p, pIdx) =>
            pIdx === activePaneIdx ? { ...p, symbol: targetSym, timeframe: snap.timeframe } : p,
          ),
        );
        setReplayTimeframesUsed((prev) => (prev.includes(snap.timeframe) ? prev : [...prev, snap.timeframe]));
        setAiReplayStatus(
          `Top-Down Analysis (${snap.timeframe.toUpperCase()} ${snap.role.replace('_', ' ').toUpperCase()}): Bias ${snap.bias.toUpperCase()} · ${snap.barsAnalyzed} bars · ${snap.activeZonesCount} unmitigated zones`,
        );
        await pause(420);
      }
      if (!alive()) return;
      // Return to execution timeframe before candle stepping
      setPanes((prev) =>
        prev.map((p, pIdx) =>
          pIdx === activePaneIdx ? { ...p, symbol: targetSym, timeframe: targetTf } : p,
        ),
      );

      setAiReplayStatus(
        `AI starting replay from ${startDateStr} (${targetTf.toUpperCase()}, ${endIdx - startIdx + 1} candles · Top-Down: ${initialTopDown.consensusBias.toUpperCase()} · ${trailBadge})`,
      );

      // Post transparent Top-Down + Video/Document Rules kickoff message in AI Chat
      const kickoffMsg: ChatMessage = {
        id: `msg-replay-start-${Date.now()}`,
        role: 'assistant',
        content: [
          `Starting Visible AI Bar Replay on ${targetSym.split(':')[1] || targetSym} (${targetTf.toUpperCase()}) from ${startDateStr} using "${effectiveStrat?.name || 'Price Action'}" (${trailBadge}).`,
          initialTopDown.summaryText,
          initialTopDown.documentVideoRulesSummary,
          `Forex Factory Major News Skill active (${ffNewsEvents.length} calendar events loaded for asset macro comprehension & Red-Folder blackout protection).`,
          opResult?.profile.regulations.activeRegulationDescriptions.length
            ? `Active document/video & news regulations enforced: ${opResult.profile.regulations.activeRegulationDescriptions.join(' ')}`
            : '',
          opResult?.profile.calibrationsApplied.length
            ? `Transparent structural calibrations: ${opResult.profile.calibrationsApplied.join(' ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        symbol: targetSym,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, kickoffMsg]);
      if (user?.uid) saveChatMessageToFirestore(user.uid, kickoffMsg).catch(() => {});

      await pause(450);
      if (!alive()) return;

      // Step 3: Engage live candle stepping
      setAiFocusedControl('step_btn');
      await pause(250);
      if (!alive()) return;

      const atrFull = pineAtr(replayBars, 14);
      let runningEquity = cap;
      const recorded: ReplayTrade[] = [];
      let openTrade: ReplayTrade | null = null;
      let activePendingOrder: PendingOrder | null = null;
      let activePendingZoneId: string | null = null;
      let activePendingComprehension: import('./types/trading').TradeComprehensionLedger | undefined;
      let activePendingNewsContext: import('./types/trading').ForexFactoryTradeNewsContext | undefined;
      let activeDrawingId: string | null = null;
      const usedPendingZoneIds = new Set<string>();
      const skippedByRegsTotal =
        causalTimeline && !('blocked' in causalTimeline) ? causalTimeline.rejectedByRegulationsCount : 0;
      const announcedNewsAlerts = new Set<string>();

      // Helper to visibly navigate chart timeframe UP or DOWN during AI Replay without breaking replayTime
      const navigateReplayTimeframe = async (nextTf: Timeframe, statusNote: string) => {
        if (!alive()) return;
        setPanes((prev) =>
          prev.map((p, pIdx) =>
            pIdx === activePaneIdx ? { ...p, symbol: targetSym, timeframe: nextTf } : p,
          ),
        );
        setReplayTimeframesUsed((prev) => (prev.includes(nextTf) ? prev : [...prev, nextTf]));
        setAiReplayStatus(statusNote);
        await pause(480);
      };

      // Step 4: Strictly causal candle-by-candle AI execution (100% visible bars + position tools + Forex Factory alerts!)
      let idx = startIdx;
      while (idx <= endIdx) {
        if (!alive()) return;
        const bar = replayBars[idx];
        setReplayTime(bar.time);
        setAiFocusedControl('step_btn');

        // Proactive Forex Factory High-Impact News Day Alert (CPI, NFP, FOMC, ECB, BOE, BOJ, etc.)
        const dayNewsAlert = buildProactiveNewsDayAlert({
          symbol: targetSym,
          barTimeSec: bar.time,
          events: ffNewsEvents,
          policy: newsPolicyForStrat,
        });
        if (dayNewsAlert) {
          setAiNewsAlertBanner({
            severity: dayNewsAlert.severity,
            headline: dayNewsAlert.headline,
          });
          if (!announcedNewsAlerts.has(dayNewsAlert.eventId)) {
            announcedNewsAlerts.add(dayNewsAlert.eventId);
            const newsAlertMsg: ChatMessage = {
              id: `msg-ff-alert-${Date.now()}-${announcedNewsAlerts.size}`,
              role: 'assistant',
              content: dayNewsAlert.chatMessage,
              symbol: targetSym,
              createdAt: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, newsAlertMsg]);
            if (user?.uid) saveChatMessageToFirestore(user.uid, newsAlertMsg).catch(() => {});
          }
        } else {
          setAiNewsAlertBanner(null);
        }

        // Manage open trade strictly against current candle High/Low + causal Trailing Stop
        if (openTrade) {
          if (activeDrawingId) {
            patchReplayDrawing(activeDrawingId, (d) =>
              d.p2 ? { ...d, p2: { ...d.p2, time: Math.max(d.p2.time, bar.time) } } : d,
            );
          }

          const hitSl =
            openTrade.side === 'LONG'
              ? bar.low <= openTrade.stopLoss
              : bar.high >= openTrade.stopLoss;
          const hitTp =
            openTrade.side === 'LONG'
              ? bar.high >= openTrade.takeProfit
              : bar.low <= openTrade.takeProfit;

          if (hitSl || hitTp) {
            const exitPrice = hitSl ? openTrade.stopLoss : openTrade.takeProfit;
            const exitKind: ReplayTrade['exitReason'] = hitSl
              ? openTrade.breakEvenActive &&
                Math.abs(openTrade.stopLoss - openTrade.entryPrice) <=
                  Math.abs(openTrade.entryPrice - (openTrade.initialStopLoss ?? openTrade.stopLoss)) * 0.25
                ? 'BREAK_EVEN'
                : openTrade.trailingActive
                  ? 'TRAILING_STOP'
                  : 'STOP_LOSS'
              : 'TAKE_PROFIT';
            const diff =
              openTrade.side === 'LONG'
                ? exitPrice - openTrade.entryPrice
                : openTrade.entryPrice - exitPrice;
            const pnl = Number((diff * openTrade.quantity).toFixed(2));
            runningEquity = Number((runningEquity + pnl).toFixed(2));
            if (activeDrawingId) {
              patchReplayDrawing(activeDrawingId, (d) =>
                d.p2 ? { ...d, p2: { ...d.p2, time: bar.time } } : d,
              );
            }
            recorded[recorded.length - 1] = {
              ...openTrade,
              status: 'CLOSED',
              exitTime: bar.time,
              exitPrice: Number(exitPrice.toFixed(decimals)),
              pnl,
              exitReason: exitKind,
            };
            openTrade = null;
            activeDrawingId = null;
            setReplayTrades([...recorded]);
            setReplayEquity(runningEquity);
            setAiOrderPreview(null);
            const exitLabel =
              exitKind === 'BREAK_EVEN'
                ? 'Break-Even'
                : exitKind === 'TRAILING_STOP'
                  ? 'Trailing stop'
                  : exitKind === 'STOP_LOSS'
                    ? 'Stop loss'
                    : 'Take profit';
            setAiReplayStatus(
              `${exitLabel} hit (${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}) · Equity $${runningEquity.toFixed(2)}`,
            );
            await waitWithPaceAndPause(1.0);
          } else {
            // Apply strictly causal trailing stop step and visually move SL on the Position drawing!
            const liveTrailCfg = trailingStopConfigRef.current;
            if (liveTrailCfg.enabled && bar.time > openTrade.entryTime) {
              const trailRes = evaluateTrailingStopStep({
                side: openTrade.side,
                entryPrice: openTrade.entryPrice,
                initialStopLoss: openTrade.initialStopLoss ?? openTrade.stopLoss,
                currentStopLoss: openTrade.stopLoss,
                bar,
                recentBars: replayBars.slice(Math.max(0, idx - 20), idx + 1),
                atr: atrFull[idx] ?? null,
                config: liveTrailCfg,
                decimals,
              });
              if (trailRes.updated && trailRes.update) {
                openTrade = {
                  ...openTrade,
                  initialStopLoss: openTrade.initialStopLoss ?? openTrade.stopLoss,
                  stopLoss: trailRes.newStopLoss,
                  trailingActive: true,
                  breakEvenActive: openTrade.breakEvenActive || Boolean(trailRes.isBreakEvenMove),
                  trailingUpdates: [...(openTrade.trailingUpdates ?? []), trailRes.update],
                };
                recorded[recorded.length - 1] = openTrade;
                setReplayTrades([...recorded]);
                if (activeDrawingId) {
                  const nextSl = trailRes.newStopLoss;
                  patchReplayDrawing(activeDrawingId, (d) => ({
                    ...d,
                    stopPrice: nextSl,
                    p3: { time: bar.time, price: nextSl },
                    points: [{ time: bar.time, price: nextSl }],
                  }));
                }
                if (trailRes.isBreakEvenMove) {
                  const beMsg: ChatMessage = {
                    id: `msg-replay-be-${Date.now()}-${recorded.length}`,
                    role: 'assistant',
                    content: `AI secured Break-Even on ${openTrade.side} ${targetSym.split(':')[1] || targetSym}: moved Stop Loss to ${trailRes.newStopLoss.toFixed(decimals)} at ${trailRes.update.currentR}R (${new Date(bar.time * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC). Risk is now eliminated.`,
                    symbol: targetSym,
                    createdAt: new Date().toISOString(),
                  };
                  setMessages((prev) => [...prev, beMsg]);
                  if (user?.uid) saveChatMessageToFirestore(user.uid, beMsg).catch(() => {});
                }
                setAiReplayStatus(
                  trailRes.isBreakEvenMove
                    ? `AI moved ${openTrade.side} SL to BREAK-EVEN → ${trailRes.newStopLoss.toFixed(decimals)} (${trailRes.update.currentR}R)`
                    : `AI trailed ${openTrade.side} SL → ${trailRes.newStopLoss.toFixed(decimals)} (${trailRes.update.currentR}R)`,
                );
              }
            }

            const unreal =
              (openTrade.side === 'LONG'
                ? bar.close - openTrade.entryPrice
                : openTrade.entryPrice - bar.close) * openTrade.quantity;
            setAiReplayStatus(
              `Holding ${openTrade.side}${openTrade.trailingActive ? ' [Trailing]' : ''} (${unreal >= 0 ? '+' : ''}$${unreal.toFixed(2)}) · Candle ${idx - startIdx + 1}/${endIdx - startIdx + 1}`,
            );
            await waitWithPaceAndPause(0.75);
          }
          idx += 1;
          continue;
        }

        // Check if an active Pending Limit Order is triggered by this candle's High/Low!
        if (!openTrade && activePendingOrder) {
          if (evaluatePendingOrderTrigger(activePendingOrder, bar.low, bar.high)) {
            const filledOrd = activePendingOrder;
            activePendingOrder = null;
            setPendingOrders((prev) => prev.filter((o) => o.id !== filledOrd.id));
            openTrade = {
              id: `ai-rt-${Date.now()}-${recorded.length}`,
              symbol: targetSym,
              side: filledOrd.side,
              entryTime: bar.time,
              entryPrice: filledOrd.entryPrice,
              stopLoss: filledOrd.stopLoss,
              initialStopLoss: filledOrd.stopLoss,
              takeProfit: filledOrd.takeProfit,
              quantity: filledOrd.quantity,
              status: 'OPEN',
              pnl: 0,
              orderType: filledOrd.orderType,
              linkedDrawingId: activeDrawingId ?? filledOrd.linkedDrawingId,
              rationale: activePendingComprehension?.summary || filledOrd.note,
              comprehension: activePendingComprehension,
              newsContext: activePendingNewsContext,
            };
            recorded.push(openTrade);
            setReplayTrades([...recorded]);
            setAiOrderPreview({
              side: filledOrd.side,
              orderType: filledOrd.orderType,
              entryPrice: filledOrd.entryPrice.toFixed(decimals),
              stopLoss: filledOrd.stopLoss.toFixed(decimals),
              takeProfit: filledOrd.takeProfit.toFixed(decimals),
              riskPct,
              focusedControl: null,
              actionLabel: `Filled ${filledOrd.side === 'LONG' ? 'BUY' : 'SELL'} ${filledOrd.orderType} @ ${filledOrd.entryPrice.toFixed(decimals)}`,
            });
            setAiReplayStatus(
              `Pending ${filledOrd.side === 'LONG' ? 'BUY' : 'SELL'} ${filledOrd.orderType} FILLED @ ${filledOrd.entryPrice.toFixed(decimals)}! Checking HTF target (${hierarchy.biasTimeframe.toUpperCase()})...`,
            );
            // Navigate UP briefly to verify HTF opposing target structure, then return to execution TF
            if (hierarchy.biasTimeframe !== targetTf && mtfBarsByTf[hierarchy.biasTimeframe]?.length) {
              await navigateReplayTimeframe(
                hierarchy.biasTimeframe,
                `Navigating UP to ${hierarchy.biasTimeframe.toUpperCase()} to verify opposing HTF target @ ${filledOrd.takeProfit.toFixed(decimals)}`,
              );
              await navigateReplayTimeframe(
                targetTf,
                `Returning to ${targetTf.toUpperCase()} to manage active ${filledOrd.side} position`,
              );
            }
            const fillMsg: ChatMessage = {
              id: `msg-replay-fill-${Date.now()}-${recorded.length}`,
              role: 'assistant',
              content: `Pending ${filledOrd.side === 'LONG' ? 'BUY LIMIT' : 'SELL LIMIT'} filled on ${targetSym.split(':')[1] || targetSym} at ${filledOrd.entryPrice.toFixed(decimals)} (${new Date(bar.time * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC). Stop Loss ${filledOrd.stopLoss.toFixed(decimals)}, Take Profit ${filledOrd.takeProfit.toFixed(decimals)}.`,
              symbol: targetSym,
              createdAt: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, fillMsg]);
            if (user?.uid) saveChatMessageToFirestore(user.uid, fillMsg).catch(() => {});
            await waitWithPaceAndPause(0.75);
            idx += 1;
            continue;
          } else if (
            // Cancel stale pending order if price invalidated its stop level before filling
            (activePendingOrder.side === 'LONG' && bar.close < activePendingOrder.stopLoss) ||
            (activePendingOrder.side === 'SHORT' && bar.close > activePendingOrder.stopLoss)
          ) {
            const cancelledId = activePendingOrder.id;
            activePendingOrder = null;
            activePendingZoneId = null;
            setPendingOrders((prev) => prev.filter((o) => o.id !== cancelledId));
            setAiOrderPreview(null);
            setAiReplayStatus(`Pending Limit Order invalidated before fill — scanning for next fresh zone.`);
          }
        }

        // No open trade: check for a Top-Down Pending Limit Order setup first (for zone strategies),
        // OR a confirmed causal timeline signal at bar `idx`!
        const pendingProposal =
          !activePendingOrder &&
          recorded.length < 15 &&
          effectiveStrat?.engineType === 'price_action' &&
          (idx === startIdx || (idx - startIdx) % 6 === 0)
            ? detectPendingLimitSetupsOnBars({
                bars: replayBars.slice(0, idx + 1),
                mtfBarsByTf: scopedMtfBarsByTf,
                strategy: effectiveStrat,
                symbol: targetSym,
                timeframe: targetTf,
                accountCapital: runningEquity,
                riskPct,
                decimals,
                asOfTimeSec: bar.time,
                newsEvents: ffNewsEvents,
                enforceNewsGuard: true,
              })
            : null;

        if (
          pendingProposal &&
          !usedPendingZoneIds.has(pendingProposal.zone.id) &&
          !activePendingOrder
        ) {
          usedPendingZoneIds.add(pendingProposal.zone.id);
          activePendingZoneId = pendingProposal.zone.id;
          activePendingComprehension = pendingProposal.comprehension;
          activePendingNewsContext = pendingProposal.newsContext;

          const entryStr = pendingProposal.entryPrice.toFixed(decimals);
          const slStr = pendingProposal.stopLoss.toFixed(decimals);
          const tpStr = pendingProposal.takeProfit.toFixed(decimals);
          const orderLabel = pendingProposal.side === 'LONG' ? 'BUY LIMIT' : 'SELL LIMIT';
          const posTool = pendingProposal.side === 'LONG' ? 'long_pos' : 'short_pos';

          // Visibly navigate DOWN to lower refinement timeframe (e.g. 1H -> 15m) to refine the zone & insert the Pending Limit Order!
          const refineTf = pendingProposal.refinementTimeframe;
          if (refineTf !== targetTf && mtfBarsByTf[refineTf]?.length) {
            await navigateReplayTimeframe(
              refineTf,
              `Navigating DOWN (${targetTf.toUpperCase()} → ${refineTf.toUpperCase()}) to refine ${pendingProposal.zone.label} for ${orderLabel}`,
            );
          }
          if (!alive()) return;

          setAiFocusedControl(null);
          setActiveTool(posTool);
          setAiOrderPreview({
            side: pendingProposal.side,
            orderType: 'LIMIT',
            entryPrice: entryStr,
            stopLoss: slStr,
            takeProfit: tpStr,
            riskPct,
            focusedControl: pendingProposal.side === 'LONG' ? 'buy_btn' : 'sell_btn',
            actionLabel: `Pending ${orderLabel} @ ${entryStr} (${refineTf.toUpperCase()} refined)`,
          });
          await waitWithPaceAndPause(0.7);
          if (!alive()) return;

          const drawId = `ai-pos-${Date.now()}-${recorded.length}`;
          const drawingsToAdd: ChartDrawing[] = pendingProposal.recommendedDrawings.map(
            (d: Omit<ChartDrawing, 'id'>, dIdx: number) => ({
              ...applySavedPositionStyleDefaults(d, darkMode),
              symbol: targetSym,
              id: d.tool === 'long_pos' || d.tool === 'short_pos' ? drawId : `${drawId}-ctx-${dIdx}`,
            }),
          );
          activeDrawingId = drawId;
          appendReplayDrawings(drawingsToAdd);

          const riskDollars = runningEquity * (riskPct / 100);
          const stopDist = Math.max(1e-6, Math.abs(pendingProposal.entryPrice - pendingProposal.stopLoss));
          const qty = Number((riskDollars / stopDist).toFixed(meta?.market === 'forex' ? 0 : 4));
          const pendingOrd: PendingOrder = {
            id: `po-ai-rp-${Date.now()}-${recorded.length}`,
            symbol: targetSym,
            market: meta?.market || 'forex',
            side: pendingProposal.side,
            orderType: 'LIMIT',
            entryPrice: pendingProposal.entryPrice,
            stopLoss: pendingProposal.stopLoss,
            takeProfit: pendingProposal.takeProfit,
            quantity: qty,
            riskPct,
            mode: 'replay',
            createdTime: bar.time,
            linkedDrawingId: drawId,
            note: pendingProposal.comprehension.summary,
          };
          activePendingOrder = pendingOrd;
          setPendingOrders((prev) => [...prev, pendingOrd]);
          setActiveTool('cursor');
          setAiOrderPreview({
            side: pendingProposal.side,
            orderType: 'LIMIT',
            entryPrice: entryStr,
            stopLoss: slStr,
            takeProfit: tpStr,
            riskPct,
            focusedControl: 'submit_order_btn',
            actionLabel: `Placed Pending ${orderLabel} @ ${entryStr}`,
          });

          const preLimitMsg: ChatMessage = {
            id: `msg-replay-limit-${Date.now()}-${recorded.length}`,
            role: 'assistant',
            content: [
              `Placed Pending ${orderLabel} on ${targetSym.split(':')[1] || targetSym} (${targetTf.toUpperCase()}, refined on ${refineTf.toUpperCase()}) at ${entryStr} (${new Date(bar.time * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC).`,
              `Stop Loss ${slStr}, Take Profit ${tpStr}, R:R 1:${pendingProposal.riskReward}.`,
              `Top-Down & Rule Logic: ${pendingProposal.matchedRules.join(' -> ')}${pendingProposal.sourceCitations.length > 0 ? ` [${pendingProposal.sourceCitations.join(', ')}]` : ''}.`,
              pendingProposal.newsContext ? `Forex Factory News: ${pendingProposal.newsContext.reasoning}` : '',
            ]
              .filter(Boolean)
              .join(' '),
            symbol: targetSym,
            createdAt: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, preLimitMsg]);
          if (user?.uid) saveChatMessageToFirestore(user.uid, preLimitMsg).catch(() => {});

          if (refineTf !== targetTf) {
            await navigateReplayTimeframe(
              targetTf,
              `Pending ${orderLabel} resting @ ${entryStr} — waiting for price to retrace into ${pendingProposal.zone.label}`,
            );
          }
          await waitWithPaceAndPause(0.75);
          idx += 1;
          continue;
        }

        const signal = !activePendingOrder ? (timelineSignalsMap.get(idx) ?? null) : null;

        if (signal && recorded.length < 15) {
          const slStr = signal.stopLoss.toFixed(decimals);
          const tpStr = signal.takeProfit.toFixed(decimals);
          const entryNum = signal.entryPrice;
          const slNum = signal.stopLoss;
          const tpNum = signal.takeProfit;
          const orderTypeUsed: OrderType = signal.orderType ?? 'MARKET';
          const sideLabel =
            signal.side === 'LONG'
              ? orderTypeUsed === 'LIMIT'
                ? 'BUY LIMIT (FILLED)'
                : 'BUY / LONG'
              : orderTypeUsed === 'LIMIT'
                ? 'SELL LIMIT (FILLED)'
                : 'SELL / SHORT';
          const posTool = signal.side === 'LONG' ? 'long_pos' : 'short_pos';

          // Navigate DOWN to refinement TF (e.g. 1H -> 15m) before executing so AI visibly performs Top-Down refinement!
          const sigRefineTf = signal.refinementTimeframe || stepDownTimeframe(targetTf, 1);
          if (sigRefineTf !== targetTf && mtfBarsByTf[sigRefineTf]?.length) {
            await navigateReplayTimeframe(
              sigRefineTf,
              `Navigating DOWN (${targetTf.toUpperCase()} → ${sigRefineTf.toUpperCase()}) to confirm ${sideLabel} execution`,
            );
          }
          if (!alive()) return;

          setAiFocusedControl(null);
          setActiveTool(posTool);
          setAiOrderPreview({
            side: signal.side,
            orderType: orderTypeUsed,
            entryPrice: entryNum.toFixed(decimals),
            stopLoss: slStr,
            takeProfit: tpStr,
            riskPct,
            focusedControl: signal.side === 'LONG' ? 'buy_btn' : 'sell_btn',
            actionLabel: `${sideLabel} (${signal.reason})`,
          });
          setAiReplayStatus(
            `AI verified setup: ${sideLabel} — ${signal.reason} (1:${signal.riskReward}R) · FF News: ${signal.newsContext?.status ?? 'CLEAR'}`,
          );
          await waitWithPaceAndPause(0.85);
          if (!alive()) return;

          // Plot ALL analytical tools (Supply/Demand rect, Swept Liquidity line) AND Long/Short Position tool on targetSym!
          const drawId = `ai-pos-${Date.now()}-${recorded.length}`;
          const drawingsToAdd: ChartDrawing[] = signal.recommendedDrawings.map(
            (d: Omit<ChartDrawing, 'id'>, dIdx: number) => ({
              ...applySavedPositionStyleDefaults(d, darkMode),
              symbol: targetSym,
              id: d.tool === 'long_pos' || d.tool === 'short_pos' ? drawId : `${drawId}-ctx-${dIdx}`,
            }),
          );
          activeDrawingId = drawId;
          appendReplayDrawings(drawingsToAdd);

          setAiOrderPreview({
            side: signal.side,
            stopLoss: slStr,
            takeProfit: tpStr,
            riskPct,
            focusedControl: 'submit_order_btn',
            actionLabel: `Placing ${sideLabel} @ ${entryNum.toFixed(decimals)}`,
          });
          await waitWithPaceAndPause(0.65);
          if (!alive()) return;

          // Explain WHY this trade was chosen in AI Chat with rule-by-rule citations + Forex Factory macro news!
          const matchedRuleList = signal.matchedRules?.length ? signal.matchedRules.join(' -> ') : signal.reason;
          const citeSuffix =
            signal.sourceCitations && signal.sourceCitations.length > 0
              ? ` (source: ${signal.sourceCitations.join(', ')})`
              : '';
          const newsSummary = signal.newsContext ? ` Forex Factory News: ${signal.newsContext.reasoning}` : '';
          const trailNote = trailingStopConfigRef.current.enabled
            ? ` Trailing stop active (${trailingStopConfigRef.current.mode.replace('_', ' ')} at ${trailingStopConfigRef.current.triggerRr}R).`
            : '';
          const preTradeMsg: ChatMessage = {
            id: `msg-replay-${Date.now()}-${recorded.length}`,
            role: 'assistant',
            content: `Taking ${sideLabel} on ${targetSym.split(':')[1] || targetSym} (${targetTf.toUpperCase()}) at ${entryNum.toFixed(decimals)} (${new Date(bar.time * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC). Strategy Rule Logic: ${matchedRuleList}${citeSuffix}. Stop Loss ${slStr}, Take Profit ${tpStr}, R:R 1:${signal.riskReward}.${newsSummary}${trailNote}`,
            symbol: targetSym,
            createdAt: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, preTradeMsg]);
          if (user?.uid) saveChatMessageToFirestore(user.uid, preTradeMsg).catch(() => {});

          const riskDollars = runningEquity * (riskPct / 100);
          const stopDist = Math.max(1e-6, Math.abs(entryNum - slNum));
          const qty = Number((riskDollars / stopDist).toFixed(meta?.market === 'forex' ? 0 : 4));
          openTrade = {
            id: `ai-rt-${Date.now()}-${recorded.length}`,
            symbol: targetSym,
            side: signal.side,
            entryTime: bar.time,
            entryPrice: entryNum,
            stopLoss: slNum,
            initialStopLoss: slNum,
            takeProfit: tpNum,
            quantity: qty,
            status: 'OPEN',
            pnl: 0,
            linkedDrawingId: activeDrawingId ?? undefined,
            rationale: signal.comprehension.summary,
            comprehension: signal.comprehension,
            newsContext: signal.newsContext,
          };
          recorded.push(openTrade);
          setReplayTrades([...recorded]);
          setActiveTool('cursor');
          setAiOrderPreview({
            side: signal.side,
            orderType: orderTypeUsed,
            entryPrice: entryNum.toFixed(decimals),
            stopLoss: slStr,
            takeProfit: tpStr,
            riskPct,
            focusedControl: null,
            actionLabel: `Active ${sideLabel} @ ${entryNum.toFixed(decimals)}`,
          });
          if (sigRefineTf !== targetTf) {
            await navigateReplayTimeframe(
              targetTf,
              `Returning to ${targetTf.toUpperCase()} to monitor active ${sideLabel} @ ${entryNum.toFixed(decimals)}`,
            );
          }
          await waitWithPaceAndPause(0.9);
          idx += 1;
        } else {
          const barNews = evaluateForexFactoryNewsAtTime({
            symbol: targetSym,
            barTimeSec: bar.time,
            events: ffNewsEvents,
            policy: newsPolicyForStrat,
          });
          const newsBadge = !barNews.allowEntry
            ? ` · RED NEWS: ${barNews.activeBlackoutEvents[0]?.country} ${barNews.activeBlackoutEvents[0]?.title}`
            : barNews.upcomingMajorEvents[0]
              ? ` · Next FF: ${barNews.upcomingMajorEvents[0].country} ${barNews.upcomingMajorEvents[0].title}`
              : ' · FF News Clear';
          setAiReplayStatus(
            `Scanning candle ${idx - startIdx + 1}/${endIdx - startIdx + 1} (${new Date(bar.time * 1000).toISOString().slice(0, 10)}) · ${replaySpeedRef.current}x${skippedByRegsTotal > 0 ? ` · ${skippedByRegsTotal} filtered` : ''}${newsBadge}`,
          );
          await waitWithPaceAndPause(0.75);
          idx += 1;
        }
      }

      if (!alive()) return;

      // Close any open trade cleanly at session end & lock its drawing right edge
      const finalBar = replayBars[endIdx];
      if (openTrade && finalBar) {
        if (activeDrawingId) {
          patchReplayDrawing(activeDrawingId, (d) =>
            d.p2 ? { ...d, p2: { ...d.p2, time: finalBar.time } } : d,
          );
        }
        const diff =
          openTrade.side === 'LONG'
            ? finalBar.close - openTrade.entryPrice
            : openTrade.entryPrice - finalBar.close;
        const pnl = Number((diff * openTrade.quantity).toFixed(2));
        runningEquity = Number((runningEquity + pnl).toFixed(2));
        recorded[recorded.length - 1] = {
          ...openTrade,
          status: 'CLOSED',
          exitTime: finalBar.time,
          exitPrice: Number(finalBar.close.toFixed(decimals)),
          pnl,
          exitReason: 'SESSION_END',
        };
        setReplayTrades([...recorded]);
        setReplayEquity(runningEquity);
      }

      setActiveTool('cursor');
      buildAndOpenReplaySummary(recorded, runningEquity, finalBar?.time ?? startTime);
      // Automatically clean up temporary replay markers, Long/Short Position drawings, overlays & replay state (Fix #4)
      cleanupTemporaryBacktestAndReplayArtifacts();
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'AI replay encountered an unexpected error.';
        console.error('[AI Replay]', err);
        setActiveTool('cursor');
        cleanupTemporaryBacktestAndReplayArtifacts();
        showPositionToast(`AI Replay stopped: ${errMsg}`);
      }
    },
    [
      activeBars,
      activePaneIdx,
      activeStrategy,
      activeSymbol,
      barsByKey,
      buildAndOpenReplaySummary,
      cleanupTemporaryBacktestAndReplayArtifacts,
      replayStartingCapital,
      settings.riskPerTradePct,
      showPositionToast,
      symbols,
      timeframe,
      traderProfile.fictionalCapital,
      user?.uid,
    ],
  );

  // Start Replay directly from chosen Date + Timeframe + Trailing config (either AI Replay Backtest or Manual Start)
  const handleStartReplayFromDateAndTf = useCallback(
    async (opts: {
      startDate: string;
      timeframe: Timeframe;
      runWithAi: boolean;
      trailingStop: TrailingStopConfig;
    }) => {
      setTrailingStopConfig(opts.trailingStop);
      trailingStopConfigRef.current = opts.trailingStop;
      setReplayPresetNotice(null);

      if (opts.runWithAi) {
        await startLiveAiReplay({
          symbol: activeSymbol,
          timeframe: opts.timeframe,
          startDate: opts.startDate,
          trailingStop: opts.trailingStop,
        });
        return;
      }

      // Manual Replay start at exact Date & Timeframe
      if (opts.timeframe !== timeframe) setTimeframe(opts.timeframe);
      const cacheKey = `${activeSymbol}:${opts.timeframe}`;
      let workingBars = barsByKey[cacheKey] ?? activeBars;
      const targetSec = Math.floor(Date.parse(`${opts.startDate}T00:00:00Z`) / 1000);
      if (
        Number.isFinite(targetSec) &&
        (workingBars.length < 30 || workingBars[0].time > targetSec + 5 * 86400)
      ) {
        setReplayPresetLoading(true);
        try {
          const resStr = TIMEFRAME_TO_UDF_RESOLUTION[opts.timeframe] || '60';
          const fetchStartIso = new Date((targetSec - 30 * 86400) * 1000).toISOString().slice(0, 10);
          const resp = await fetch(
            `/api/datafeed/history?symbol=${encodeURIComponent(activeSymbol)}&resolution=${encodeURIComponent(resStr)}&startDate=${encodeURIComponent(fetchStartIso)}`,
          );
          const json = (await resp.json()) as { s?: string; bars?: OHLCVBar[] };
          if (json.s === 'ok' && Array.isArray(json.bars) && json.bars.length > 0) {
            const merged = new Map<number, OHLCVBar>();
            for (const b of json.bars) merged.set(b.time, b);
            for (const b of workingBars) merged.set(b.time, b);
            workingBars = Array.from(merged.values()).sort((a, b) => a.time - b.time);
            setBarsByKey((prev) => ({ ...prev, [cacheKey]: workingBars }));
          }
        } catch {
          // proceed with available bars
        } finally {
          setReplayPresetLoading(false);
        }
      }
      if (workingBars.length < 5) return;
      let bestIdx = Math.min(10, workingBars.length - 2);
      let bestDist = Infinity;
      for (let i = Math.min(10, workingBars.length - 2); i <= workingBars.length - 2; i++) {
        const d = Math.abs(workingBars[i].time - targetSec);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (workingBars[0].time > targetSec + 14 * 86400) {
        const earliestIso = new Date(workingBars[0].time * 1000).toISOString().slice(0, 10);
        setReplayPresetNotice(
          `${opts.timeframe.toUpperCase()} history starts ${earliestIso}; positioned replay at earliest available real bar.`,
        );
      }
      const chosenTime = workingBars[bestIdx].time;
      setReplayTime(chosenTime);
      setReplayStartTime(chosenTime);
      setReplayTimeframesUsed([opts.timeframe]);
      setReplayMode('playing');
      setReplayPlaying(false);
      setReplayTrades([]);
      setReplayEquity(replayStartingCapital);
    },
    [activeBars, activeSymbol, barsByKey, replayStartingCapital, startLiveAiReplay, timeframe],
  );

  // Comprehensive Multi-Timeframe & Strategy-Rule Deep Dive (works in BOTH Live and Replay modes!)
  const handleRunDeepDive = useCallback(async () => {
    setRightDrawer('ai_chat');
    const isReplayActive = replayMode === 'playing' && replayIndex > 20;
    const barsForDive = isReplayActive ? activeBars.slice(0, replayIndex + 1) : activeBars;
    showPositionToast(
      `Running AI Deep Dive on ${activeSymbol.split(':')[1] || activeSymbol} (${timeframe.toUpperCase()})…`,
    );
    try {
      const res = await authFetch('/api/ai/deep-dive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: activeSymbol,
          timeframe,
          strategy: activeStrategy,
          bars: barsForDive.slice(-300),
          accountCapital: traderProfile.fictionalCapital || 10000,
          riskPct: settings.riskPerTradePct || 1.0,
          trailingStop: trailingStopConfigRef.current,
        }),
      });
      const json = (await res.json()) as { report?: DeepDiveAnalysisReport; error?: string };
      if (!res.ok || !json.report) {
        throw new Error(json.error || 'Deep dive analysis failed.');
      }
      const report = json.report;
      if (report.recommendedDrawings.length > 0) {
        const stamp = Date.now();
        const plotted: ChartDrawing[] = report.recommendedDrawings.map((d, i) => ({
          ...d,
          id: `ai-dive-${stamp}-${i}`,
        }));
        setDrawings((prev) => [...prev, ...plotted]);
      }
      const diveMsg: ChatMessage = {
        id: `msg-deep-dive-${Date.now()}`,
        role: 'assistant',
        content: report.plainTextSummary,
        symbol: activeSymbol,
        createdAt: new Date().toISOString(),
        agentTrace: [
          {
            agent: 'analytical_market',
            agentLabel: 'AI Deep Dive Analyst',
            status: 'completed',
            finding: `HTF ${report.htfTimeframe.toUpperCase()}=${report.htfBias.toUpperCase()}, ${timeframe.toUpperCase()}=${report.executionBias.toUpperCase()}, Confluence ${report.confluenceScore}/100, ${report.activeZones.length} active zone(s), ${report.liquidityPools.length} liquidity pool(s).`,
            confidence: 'high',
            deterministicVerified: true,
          },
        ],
      };
      setMessages((prev) => [...prev, diveMsg]);
      if (user?.uid) void saveChatMessageToFirestore(user.uid, diveMsg);
      showPositionToast(
        `Deep Dive complete · Confluence ${report.confluenceScore}/100${report.proposedSetup ? ` · ${report.proposedSetup.side} setup ready` : ''}`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Deep dive failed.';
      showPositionToast(`Deep Dive Error: ${msg}`);
    }
  }, [
    activeBars,
    activeStrategy,
    activeSymbol,
    replayIndex,
    replayMode,
    settings.riskPerTradePct,
    showPositionToast,
    timeframe,
    traderProfile.fictionalCapital,
    user?.uid,
  ]);

  // Drawings Full Snapshot Undo / Redo / Edit Handlers (tracks create, move, resize, style, delete, clear)
  const commitDrawingsMutation = useCallback((updater: (prev: ChartDrawing[]) => ChartDrawing[]) => {
    setDrawings((prev) => {
      const next = updater(prev);
      if (next !== prev) {
        setDrawingUndoStack((u) => [...u.slice(-39), prev]);
        setDrawingRedoStack([]);
      }
      return next;
    });
  }, []);

  const handleAddDrawing = useCallback(
    (d: ChartDrawing) => {
      commitDrawingsMutation((prev) => [...prev, d]);
    },
    [commitDrawingsMutation],
  );

  const handleUpdateDrawing = useCallback(
    (updated: ChartDrawing) => {
      commitDrawingsMutation((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    },
    [commitDrawingsMutation],
  );

  const handleDeleteDrawing = useCallback(
    (id: string) => {
      commitDrawingsMutation((prev) => prev.filter((item) => item.id !== id));
      setSelectedDrawingId((curr) => (curr === id ? null : curr));
    },
    [commitDrawingsMutation],
  );

  const handleClearSymbolDrawings = useCallback(
    (sym: string) => {
      commitDrawingsMutation((prev) => prev.filter((item) => item.symbol !== sym));
      setSelectedDrawingId(null);
    },
    [commitDrawingsMutation],
  );

  const handleUndoDrawing = () => {
    setDrawingUndoStack((undoPrev) => {
      if (undoPrev.length === 0) return undoPrev;
      const prevSnapshot = undoPrev[undoPrev.length - 1];
      setDrawings((curr) => {
        setDrawingRedoStack((r) => [...r.slice(-39), curr]);
        return prevSnapshot;
      });
      return undoPrev.slice(0, -1);
    });
  };

  const handleRedoDrawing = () => {
    setDrawingRedoStack((redoPrev) => {
      if (redoPrev.length === 0) return redoPrev;
      const nextSnapshot = redoPrev[redoPrev.length - 1];
      setDrawings((curr) => {
        setDrawingUndoStack((u) => [...u.slice(-39), curr]);
        return nextSnapshot;
      });
      return redoPrev.slice(0, -1);
    });
  };

  // Compute Adaptive Trader Behavior Report
  const runBehaviorAnalysis = useCallback(
    async (syncProposals = false) => {
      setAnalyzingBehavior(true);
      try {
        const res = await authFetch('/api/behavior/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trades,
            backtests: latestBacktest ? [latestBacktest] : [],
            settings,
            activeStrategy,
            profile: behaviorProfile,
          }),
        });
        const report = (await res.json()) as TraderBehaviorReport;
        if (report && typeof report.detectedStyle === 'string') {
          setBehaviorReport(report);

          if (syncProposals && report.recommendedAdjustments.length > 0) {
            for (const rec of report.recommendedAdjustments) {
              const alreadyExists = proposals.some(
                (p) => p.title === rec.title && p.status === 'PENDING',
              );
              if (!alreadyExists) {
                if (user?.uid) {
                  await createBehaviorProposalToFirestore(user.uid, rec);
                } else {
                  setProposals((prev) => [
                    {
                      id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      ...rec,
                      status: 'PENDING',
                      createdAt: new Date().toISOString(),
                    },
                    ...prev,
                  ]);
                }
              }
            }
          }
        }
      } finally {
        setAnalyzingBehavior(false);
      }
    },
    [trades, latestBacktest, settings, activeStrategy, behaviorProfile, proposals, user?.uid],
  );

  useEffect(() => {
    runBehaviorAnalysis(false).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trades.length, behaviorProfile.retentionEnabled, behaviorProfile.dismissedKeys.length]);

  const tradesTodayCount = useMemo(() => {
    const today = sessionStatus?.tradeDateLocal || new Date().toISOString().slice(0, 10);
    return trades.filter((t) => t.tradeDate === today).length;
  }, [trades, sessionStatus?.tradeDateLocal]);

  const openTradesCount = useMemo(
    () => trades.filter((t) => t.status === 'OPEN').length,
    [trades],
  );

  // Platform Handlers
  const handleSaveSettings = async (next: TradingSettings) => {
    if (activeTab === 'settings' && next.timezone !== settings.timezone) {
      writeManualTimezoneFlag(true);
    }
    setSettings(next);
    const uidKey = user?.uid || 'guest';
    writeSavedAllowedMarkets(uidKey, next.allowedMarkets);
    if (user?.uid) {
      await saveUserTradingSettings(user.uid, next);
    }
  };

  const handleSaveTraderProfile = async (nextProfile: TraderProfile) => {
    setTraderProfile(nextProfile);
    setReplayStartingCapital(nextProfile.fictionalCapital);
    if (replayMode === 'idle') setReplayEquity(nextProfile.fictionalCapital);
    try {
      localStorage.setItem(
        `${TRADER_PROFILE_STORAGE_PREFIX}:${user?.uid || 'guest'}`,
        JSON.stringify(nextProfile),
      );
    } catch {
      // ignore quota
    }

    const loc = nextProfile.detectedLocation;
    const regionLabel = loc
      ? [loc.city, loc.country].filter(Boolean).join(', ') || settings.region
      : settings.region;
    const nextSettings: TradingSettings = {
      ...settings,
      tradingFrequency: nextProfile.traderType,
      maxTradesPerDay: nextProfile.tradesPerDay,
      riskPerTradePct: nextProfile.riskPerTradePct,
      allowedMarkets: nextProfile.allowedMarkets,
      activeSessions: nextProfile.activeSessions,
      region: regionLabel,
      timezone: loc?.timezone || settings.timezone,
    };
    await handleSaveSettings(nextSettings);
  };

  const handleSaveReplayToAiLearning = async (summary: ReplaySessionSummary) => {
    const symMeta = symbols.find((s) => s.symbol === summary.symbol);
    const market = symMeta?.market || 'stocks';
    for (const rt of summary.trades) {
      const payload: Omit<TradeRecord, 'id' | 'ownerId' | 'executedAt' | 'closedAt'> = {
        symbol: rt.symbol,
        market,
        side: rt.side,
        entryPrice: rt.entryPrice,
        exitPrice: rt.exitPrice ?? rt.entryPrice,
        quantity: rt.quantity,
        stopLoss: rt.stopLoss,
        takeProfit: rt.takeProfit,
        status: 'CLOSED',
        pnl: rt.pnl,
        pnlPct:
          summary.startingCapital > 0
            ? Number(((rt.pnl / summary.startingCapital) * 100).toFixed(2))
            : 0,
        session: sessionStatus?.currentPrimarySession ?? 'london',
        strategyId: activeStrategy?.id ?? '',
        strategyName: activeStrategy?.name ?? 'Replay Practice Session',
        rationale: {
          whyConsidered: `Simulated replay trade (${summary.timeframesUsed.join('/')}) starting with $${summary.startingCapital}.`,
          marketConditions: `Exit reason: ${rt.exitReason || 'MANUAL'}.`,
          prevailingTrend: `Session P&L: ${summary.netPnl >= 0 ? '+' : ''}$${summary.netPnl.toFixed(2)} (${summary.netPnlPct}%).`,
          entryReasoning: `Entry ${rt.entryPrice} -> Exit ${rt.exitPrice ?? rt.entryPrice} (SL ${rt.stopLoss} / TP ${rt.takeProfit}).`,
        },
        tradeDate: new Date(rt.entryTime * 1000).toISOString().slice(0, 10),
      };
      if (user?.uid) {
        await createTradeInFirestore(user.uid, payload);
      } else {
        setTrades((prev) => [
          {
            id: `trade-rp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...payload,
            executedAt: new Date(rt.entryTime * 1000).toISOString(),
            closedAt: new Date((rt.exitTime ?? rt.entryTime) * 1000).toISOString(),
          },
          ...prev,
        ]);
      }
    }
    await runBehaviorAnalysis(true);
  };

  const recordWorkflowRun = useCallback(
    (run?: WorkflowRun) => {
      if (!run) return;
      setWorkflowRuns((prev) => [run, ...prev.filter((r) => r.id !== run.id)].slice(0, 30));
      if (user?.uid) {
        saveWorkflowRunToFirestore(user.uid, run).catch(() => {});
      }
    },
    [user?.uid],
  );

  const handleAnalyzeKnowledgeSource = async (
    payload: {
      sourceType: 'pdf' | 'book' | 'youtube' | 'notes';
      title: string;
      sourceRef: string;
      textContent?: string;
      pdfBase64?: string;
      fileBase64?: string;
      file?: File;
      fileMimeType?: string;
      fileName?: string;
      fileSizeBytes?: number;
    },
    onProgress?: (step: string) => void,
  ) => {
    const { file, ...restPayload } = payload;
    let kbIdempotencyKey = `kb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const normalizedKey = normalizeSourceKey(payload.sourceType, payload.sourceRef);
    const inlineTextHash = payload.textContent ? computeHexFingerprint(payload.textContent) : undefined;

    let data: any = null;
    if (user?.uid && !file) {
      try {
        const cached = await loadEvidenceCacheWithArtifactFromFirestore<{
          document?: unknown;
          strategy?: unknown;
          workflowRun?: unknown;
          _sourceTextHash?: string;
        }>(user.uid, payload.sourceType, payload.sourceRef);
        const textMatches =
          !inlineTextHash ||
          cached?.payload?._sourceTextHash === inlineTextHash;
        if (cached?.payload?.document && cached?.payload?.strategy && textMatches) {
          onProgress?.('Loaded validated evidence & strategy directly from Firestore cloud cache…');
          data = cached.payload;
        }
      } catch {
        // Proceed with live ingestion on cache read failure
      }
    }

    if (!data) {
      let requestBody: Record<string, unknown> = {
        ...restPayload,
        ownerId: user?.uid || 'guest',
        symbol: activeSymbol,
        traders,
        strategies,
        settings,
        idempotencyKey: kbIdempotencyKey,
      };

      if (user?.uid) {
        try {
          const cloudJobs = await loadIngestionJobsFromFirestore(user.uid, 30);
          setCloudIngestionJobs(cloudJobs);
          const resumableMatch = cloudJobs.find(
            (j) =>
              j.normalizedSourceKey === normalizedKey &&
              ['partial', 'cancelled', 'failed', 'analyzing_segments', 'segmenting', 'probing', 'queued'].includes(
                j.status,
              ),
          );
          if (resumableMatch) {
            const hydrated = await loadIngestionJobWithSegmentsFromFirestore(user.uid, resumableMatch.id);
            if (
              hydrated &&
              (hydrated.completedSegments.length > 0 ||
                hydrated.overview ||
                (hydrated.plannedWindows?.length ?? 0) > 0)
            ) {
              kbIdempotencyKey = hydrated.job.idempotencyKey || kbIdempotencyKey;
              requestBody = {
                ...requestBody,
                idempotencyKey: kbIdempotencyKey,
                jobId: hydrated.job.id,
                cloudCheckpoints: {
                  overview: hydrated.overview,
                  plannedWindows: hydrated.plannedWindows,
                  completedSegments: hydrated.completedSegments,
                },
              };
              onProgress?.(
                `Resuming from Firestore cloud checkpoint (${hydrated.completedSegments.length}/${hydrated.job.plannedSegmentCount || '?'} segments saved)…`,
              );
            }
          }
        } catch {
          // Proceed normally if cloud checkpoint lookup fails
        }
      }

      if (file) {
        if (canInlineDocumentFile(file)) {
          onProgress?.(`Reading ${file.name}…`);
          const fileBase64 = await readFileAsBase64(file);
          requestBody = {
            ...requestBody,
            fileBase64,
            fileName: file.name,
            fileMimeType: file.type || 'application/octet-stream',
            fileSizeBytes: file.size,
          };
        } else {
          const uploaded = await uploadFileInChunks(file, onProgress);
          requestBody = {
            ...requestBody,
            uploadId: uploaded.uploadId,
            fileName: uploaded.fileName,
            fileMimeType: uploaded.mimeType,
            fileSizeBytes: uploaded.sizeBytes,
          };
        }
      }

      let idTokenHeader: Record<string, string> = {};
      if (user) {
        try {
          const tok = await user.getIdToken();
          if (tok) idTokenHeader = { Authorization: `Bearer ${tok}` };
        } catch {
          // Proceed cleanly without header if token refresh temporarily fails
        }
      }

      if (onProgress || user?.uid) {
        const MAX_AUTO_RESUME_ATTEMPTS = 3;
        let cloudSyncChain: Promise<void> = Promise.resolve();
        let lastSyncedStatus = '';
        let lastSyncedAt = 0;
        let lastSyncedCompletedCount = -1;
        let hasSyncedJobDoc = false;
        const syncedSegmentIndices = new Set<number>();
        let streamJobId: string | null =
          typeof requestBody.jobId === 'string' && requestBody.jobId ? requestBody.jobId : null;
        let lastProgressStep = 'Analyzing source…';
        let streamReadError: Error | null = null;
        let didReuploadFile = false;

        const isRestartErrorMsg = (msg?: string) =>
          Boolean(msg && /interrupted by server restart/i.test(msg));

        const queueJobCheckpointSync = (jobPayload: any) => {
          if (!jobPayload || !user?.uid) return;
          if (jobPayload.id) streamJobId = String(jobPayload.id);
          const jobUid = user.uid;
          const isTerminal = ['completed', 'partial', 'cancelled', 'failed'].includes(String(jobPayload.status));
          const completedCount = Array.isArray(jobPayload.checkpoints?.completedSegmentIndices)
            ? jobPayload.checkpoints.completedSegmentIndices.length
            : 0;
          const now = Date.now();
          if (
            !hasSyncedJobDoc ||
            isTerminal ||
            lastSyncedStatus !== jobPayload.status ||
            completedCount > lastSyncedCompletedCount ||
            now - lastSyncedAt > 2500
          ) {
            hasSyncedJobDoc = true;
            lastSyncedStatus = String(jobPayload.status || '');
            lastSyncedCompletedCount = completedCount;
            lastSyncedAt = now;
            cloudSyncChain = cloudSyncChain.then(() =>
              syncIngestionJobToFirestore(jobUid, jobPayload)
                .then(() => undefined)
                .catch(() => undefined),
            );
          }
        };

        const queueSegmentCheckpointSync = (segJobId: string, segData: any) => {
          if (!segJobId || !segData || !user?.uid) return;
          const segIdx = Number(segData?.window?.index);
          if (Number.isFinite(segIdx)) {
            if (syncedSegmentIndices.has(segIdx)) return;
            syncedSegmentIndices.add(segIdx);
          }
          const jobUid = user.uid;
          cloudSyncChain = cloudSyncChain.then(() =>
            syncIngestionJobSegmentToFirestore(jobUid, segJobId, segData)
              .then(() => undefined)
              .catch(() => undefined),
          );
        };

        const queueEvidenceCacheSync = (cacheObj: any) => {
          if (!cacheObj || !user?.uid) return;
          const cacheUid = user.uid;
          const cachePayload = {
            ...cacheObj,
            payload:
              inlineTextHash && cacheObj.payload && typeof cacheObj.payload === 'object'
                ? { ...cacheObj.payload, _sourceTextHash: inlineTextHash }
                : cacheObj.payload,
          };
          cloudSyncChain = cloudSyncChain.then(() =>
            saveEvidenceArtifactAndCacheToFirestore(cacheUid, cachePayload)
              .then(() => undefined)
              .catch(() => undefined),
          );
        };

        for (let attempt = 1; attempt <= MAX_AUTO_RESUME_ATTEMPTS && !data; attempt++) {
          let handedOffToBackground = false;
          let needsAutoResume = false;
          streamReadError = null;

          if (attempt > 1) {
            onProgress?.('Reconnecting and automatically resuming from saved progress…');
            await new Promise((r) => setTimeout(r, Math.min(4000, attempt * 1400)));
            await cloudSyncChain;

            if (user) {
              try {
                const freshTok = await user.getIdToken();
                if (freshTok) idTokenHeader = { Authorization: `Bearer ${freshTok}` };
              } catch {
                // keep previous token
              }
            }

            if (streamJobId) {
              requestBody = {
                ...requestBody,
                jobId: streamJobId,
                idempotencyKey: kbIdempotencyKey,
              };
            }

            if (user?.uid && streamJobId) {
              try {
                const hydrated = await loadIngestionJobWithSegmentsFromFirestore(user.uid, streamJobId);
                if (
                  hydrated &&
                  (hydrated.completedSegments.length > 0 ||
                    hydrated.overview ||
                    (hydrated.plannedWindows?.length ?? 0) > 0)
                ) {
                  requestBody = {
                    ...requestBody,
                    jobId: hydrated.job.id,
                    cloudCheckpoints: {
                      overview: hydrated.overview,
                      plannedWindows: hydrated.plannedWindows,
                      completedSegments: hydrated.completedSegments,
                    },
                  };
                }
              } catch {
                // proceed with existing requestBody
              }
            }
          }

          let res: Response;
          try {
            res = await fetch('/api/knowledge/analyze/stream', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...idTokenHeader },
              body: JSON.stringify(requestBody),
            });
          } catch (netErr) {
            streamReadError = netErr instanceof Error ? netErr : new Error(String(netErr));
            if (attempt < MAX_AUTO_RESUME_ATTEMPTS) {
              continue;
            }
            throw new Error(
              `Connection to analysis server was interrupted while "${lastProgressStep}". Please try again.`,
            );
          }

          if (!res.ok || !res.body) {
            let errText = 'Knowledge extraction stream failed.';
            try {
              const errJson = await res.json();
              if (errJson?.error) errText = String(errJson.error);
            } catch {
              // ignore non-JSON body
            }
            if (
              res.status === 404 &&
              file &&
              !didReuploadFile &&
              /upload.*not found|expired/i.test(errText) &&
              attempt < MAX_AUTO_RESUME_ATTEMPTS
            ) {
              didReuploadFile = true;
              const reuploaded = await uploadFileInChunks(file, onProgress);
              requestBody = {
                ...requestBody,
                uploadId: reuploaded.uploadId,
                fileName: reuploaded.fileName,
                fileMimeType: reuploaded.mimeType,
                fileSizeBytes: reuploaded.sizeBytes,
              };
              continue;
            }
            if (
              (res.status >= 502 || res.status === 504 || isRestartErrorMsg(errText)) &&
              attempt < MAX_AUTO_RESUME_ATTEMPTS
            ) {
              continue;
            }
            throw new Error(errText);
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';

          const processNdjsonLine = async (rawLine: string) => {
            const trimmed = rawLine.trim();
            if (!trimmed) return;
            let evt: any;
            try {
              evt = JSON.parse(trimmed);
            } catch {
              // Ignore malformed partial frame if connection truncated mid-line
              return;
            }
            if (evt.type === 'heartbeat') {
              if (evt.jobId && !streamJobId) streamJobId = String(evt.jobId);
              if (evt.step) lastProgressStep = String(evt.step);
              return;
            }
            if (evt.type === 'job_started' && evt.jobId) {
              streamJobId = String(evt.jobId);
              if (evt.mode === 'background') {
                handedOffToBackground = true;
              }
              return;
            }
            if (evt.type === 'handoff_poll') {
              if (evt.jobId) streamJobId = String(evt.jobId);
              handedOffToBackground = true;
              return;
            }
            if (evt.type === 'progress' && evt.step) {
              lastProgressStep = String(evt.step);
              onProgress?.(evt.step);
            } else if (evt.type === 'job_checkpoint' && evt.job) {
              queueJobCheckpointSync(evt.job);
            } else if (evt.type === 'segment_checkpoint' && evt.jobId && evt.segment) {
              streamJobId = String(evt.jobId);
              queueSegmentCheckpointSync(streamJobId, evt.segment);
            } else if (evt.type === 'evidence_cache' && evt.cache) {
              queueEvidenceCacheSync(evt.cache);
            } else if (evt.type === 'error') {
              await cloudSyncChain;
              const errMsg = String(evt.error || 'Knowledge extraction failed.');
              if (isRestartErrorMsg(errMsg)) {
                needsAutoResume = true;
                return;
              }
              if (
                file &&
                !didReuploadFile &&
                /upload.*not found|expired/i.test(errMsg) &&
                attempt < MAX_AUTO_RESUME_ATTEMPTS
              ) {
                didReuploadFile = true;
                const reuploaded = await uploadFileInChunks(file, onProgress);
                requestBody = {
                  ...requestBody,
                  uploadId: reuploaded.uploadId,
                  fileName: reuploaded.fileName,
                  fileMimeType: reuploaded.mimeType,
                  fileSizeBytes: reuploaded.sizeBytes,
                };
                needsAutoResume = true;
                return;
              }
              throw new Error(errMsg);
            } else if (evt.type === 'result') {
              data = evt.data;
            }
          };

          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split('\n');
              buf = lines.pop() ?? '';
              for (const line of lines) {
                await processNdjsonLine(line);
              }
            }
            // Flush any trailing bytes & final NDJSON line that arrived without a trailing newline
            buf += decoder.decode();
            if (buf.trim()) {
              for (const trailingLine of buf.split('\n')) {
                await processNdjsonLine(trailingLine);
              }
            }
          } catch (readErr) {
            // If the server explicitly sent a non-recoverable error event, rethrow immediately
            if (
              readErr instanceof Error &&
              !/network|fetch|stream|abort|terminated|closed|unexpected|interrupted by server restart/i.test(
                readErr.message,
              )
            ) {
              throw readErr;
            }
            streamReadError = readErr instanceof Error ? readErr : new Error(String(readErr));
          }

          if (needsAutoResume) {
            continue;
          }

          // Background handoff OR seamless recovery if the HTTP stream dropped mid-analysis:
          // poll /api/knowledge/analyze/stream-status/:jobId until completion, interruption, or failure.
          if (!data && streamJobId) {
            if (!handedOffToBackground) {
              onProgress?.('Connection interrupted — reconnecting to running analysis job…');
            }
            const pollDeadline = Date.now() + 16 * 60_000;
            let consecutiveMisses = 0;
            while (!data && Date.now() < pollDeadline) {
              await new Promise((r) => setTimeout(r, handedOffToBackground ? 2000 : 2500));
              try {
                let pollHeaders: Record<string, string> = { ...idTokenHeader };
                if (user) {
                  try {
                    const freshTok = await user.getIdToken();
                    if (freshTok) pollHeaders = { Authorization: `Bearer ${freshTok}` };
                  } catch {
                    // keep previous header
                  }
                }
                const knownQuery =
                  user?.uid
                    ? `?includeSegments=1${
                        syncedSegmentIndices.size > 0
                          ? `&knownSegments=${Array.from(syncedSegmentIndices).join(',')}`
                          : ''
                      }`
                    : '';
                const statusRes = await fetch(
                  `/api/knowledge/analyze/stream-status/${encodeURIComponent(streamJobId)}${knownQuery}`,
                  { headers: pollHeaders },
                );
                if (statusRes.status === 404) {
                  consecutiveMisses += 1;
                  if (consecutiveMisses >= 3) {
                    needsAutoResume = true;
                    break;
                  }
                  continue;
                }
                if (!statusRes.ok) {
                  consecutiveMisses += 1;
                  if (consecutiveMisses >= 4) {
                    needsAutoResume = true;
                    break;
                  }
                  continue;
                }
                consecutiveMisses = 0;
                const statusJson = (await statusRes.json()) as {
                  status?: 'running' | 'completed' | 'failed' | 'interrupted';
                  recoverable?: boolean;
                  step?: string;
                  data?: any;
                  error?: string;
                  jobCheckpoint?: any;
                  newSegments?: any[];
                };
                if (statusJson.jobCheckpoint) {
                  queueJobCheckpointSync(statusJson.jobCheckpoint);
                }
                if (Array.isArray(statusJson.newSegments) && streamJobId) {
                  for (const seg of statusJson.newSegments) {
                    queueSegmentCheckpointSync(streamJobId, seg);
                  }
                }
                if (statusJson.step && statusJson.step !== lastProgressStep) {
                  lastProgressStep = statusJson.step;
                  onProgress?.(statusJson.step);
                }
                if (statusJson.status === 'completed' && statusJson.data) {
                  data = statusJson.data;
                  if (user?.uid) {
                    const ep = data?.strategy?.compilerSpec?.evidence_profile;
                    const isEvidenceComplete = ep ? Boolean(ep.is_complete) : true;
                    if (isEvidenceComplete) {
                      queueEvidenceCacheSync({
                        sourceType: payload.sourceType,
                        sourceRef: payload.sourceRef,
                        durationSeconds: ep?.duration_seconds ?? 0,
                        segmentCount: ep?.segment_count ?? 0,
                        payload: data,
                      });
                    }
                  }
                  break;
                }
                if (
                  statusJson.status === 'interrupted' ||
                  statusJson.recoverable === true ||
                  isRestartErrorMsg(statusJson.error)
                ) {
                  needsAutoResume = true;
                  break;
                }
                if (statusJson.status === 'failed') {
                  const errMsg = statusJson.error || `Knowledge extraction failed during: ${lastProgressStep}`;
                  if (
                    file &&
                    !didReuploadFile &&
                    /upload.*not found|expired/i.test(errMsg) &&
                    attempt < MAX_AUTO_RESUME_ATTEMPTS
                  ) {
                    didReuploadFile = true;
                    const reuploaded = await uploadFileInChunks(file, onProgress);
                    requestBody = {
                      ...requestBody,
                      uploadId: reuploaded.uploadId,
                      fileName: reuploaded.fileName,
                      fileMimeType: reuploaded.mimeType,
                      fileSizeBytes: reuploaded.sizeBytes,
                    };
                    needsAutoResume = true;
                    break;
                  }
                  throw new Error(errMsg);
                }
              } catch (pollErr) {
                if (
                  pollErr instanceof Error &&
                  !/network|fetch|failed to fetch|interrupted by server restart/i.test(pollErr.message)
                ) {
                  throw pollErr;
                }
                consecutiveMisses += 1;
                if (consecutiveMisses >= 5) {
                  needsAutoResume = true;
                  break;
                }
              }
            }
          }

          if (!data && !needsAutoResume && attempt < MAX_AUTO_RESUME_ATTEMPTS) {
            needsAutoResume = true;
          }
          if (!needsAutoResume) break;
        }

        await cloudSyncChain;
        if (user?.uid) {
          loadIngestionJobsFromFirestore(user.uid, 30)
            .then((jobs) => setCloudIngestionJobs(jobs))
            .catch(() => {});
        }
        if (!data) {
          const detail =
            streamReadError?.message && !isRestartErrorMsg(streamReadError.message)
              ? ` (${streamReadError.message})`
              : '';
          throw new Error(
            `Strategy analysis paused while "${lastProgressStep}"${detail}. Your progress has been saved — please retry to finish seamlessly.`,
          );
        }
      } else {
        const res = await fetch('/api/knowledge/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...idTokenHeader },
          body: JSON.stringify(requestBody),
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Knowledge extraction failed.');
      }
    }

    // Keep sourceType strictly in Firestore's allowed enum ['pdf', 'book', 'youtube', 'notes']
    const docBase = {
      title: data.document.title,
      sourceType: payload.sourceType,
      sourceRef: payload.sourceRef,
      summary: data.document.summary,
      concepts: data.document.concepts,
      indicators: data.document.indicators,
      rulesSummary: data.document.rulesSummary,
      documentAnalysis: data.document.documentAnalysis,
      evidenceProfile: data.strategy.compilerSpec?.evidence_profile
        ? {
            ingestionMechanism: data.strategy.compilerSpec.evidence_profile.ingestion_mechanism,
            durationSeconds: data.strategy.compilerSpec.evidence_profile.duration_seconds,
            segmentCount: data.strategy.compilerSpec.evidence_profile.segment_count,
            segmentsCompleted: data.strategy.compilerSpec.evidence_profile.segments_completed,
            segmentCoveragePct: data.strategy.compilerSpec.evidence_profile.segment_coverage_pct,
            hasSpokenAudio: data.strategy.compilerSpec.evidence_profile.has_spoken_audio,
            hasChartDemonstrations: data.strategy.compilerSpec.evidence_profile.has_chart_demonstrations,
            totalTokens: data.strategy.compilerSpec.evidence_profile.total_tokens,
            videoTokensUsed: data.strategy.compilerSpec.evidence_profile.video_tokens_used,
            conflictCount: data.strategy.compilerSpec.evidence_profile.cross_segment_conflicts?.length ?? 0,
          }
        : undefined,
    };

    const inferredTraderName = inferTraderNameFromStrategy({
      sourceLabel: docBase.title,
      name: data.strategy.name,
      methodology: data.strategy.methodology,
    });
    const pineMeta: StrategyPineCacheEntry = {
      pineScript: typeof data.strategy.pineScript === 'string' ? data.strategy.pineScript : undefined,
      visualSpec: data.strategy.visualSpec as StrategyVisualSpec | undefined,
      engineType: data.strategy.engineType,
      compilerSpec: data.strategy.compilerSpec as CompiledStrategySpec | undefined,
    };

    const initialStrategyIndicators = buildDefaultStrategyIndicators(data.strategy as TradingStrategy);
    const initialSavedChartConfig: import('./types/trading').StrategySavedChartConfig = {
      timeframe: data.strategy.timeframe,
      visualSpec: pineMeta.visualSpec,
      indicators: initialStrategyIndicators,
      updatedAt: new Date().toISOString(),
    };

    const stratBase = {
      docId: '',
      traderName: inferredTraderName,
      name: data.strategy.name,
      sourceLabel: docBase.title,
      methodology: data.strategy.methodology,
      timeframe: data.strategy.timeframe,
      preferredSymbols: data.strategy.preferredSymbols,
      preferredSessions: data.strategy.preferredSessions,
      engineType: data.strategy.engineType,
      params: data.strategy.params,
      entryRules: data.strategy.entryRules,
      exitRules: data.strategy.exitRules,
      description: data.strategy.description,
      pineScript: pineMeta.pineScript,
      visualSpec: pineMeta.visualSpec,
      savedChartConfig: initialSavedChartConfig,
      compilerSpec: pineMeta.compilerSpec,
      isActive: true,
    };

    let createdDocId = '';
    let persistedStrategyId = '';
    if (user?.uid) {
      // Build deterministic, idempotent persistence bundle (doc + trader + strategy + v1 + chunked overflow artifacts)
      const pendingPayload = buildPendingExtractionPayload({
        uid: user.uid,
        idempotencyKey: kbIdempotencyKey,
        docData: docBase,
        stratBase,
        inferredTraderName,
      });
      createdDocId = pendingPayload.docId;
      persistedStrategyId = pendingPayload.strategyId;
      try {
        const saved = await persistExtractedKnowledgeAtomically(user.uid, pendingPayload, {
          persistKnowledgeDoc: true,
          changeNote: `Extracted and persisted from ${docBase.title}`,
        });
        createdDocId = saved.docId;
        persistedStrategyId = saved.strategyId;
        migratedStrategyIdsRef.current.add(saved.strategyId);
        setActiveStrategyId(saved.strategyId);
        setPersistenceWarning(null);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        // Surface extracted result immediately in local UI WITHOUT losing it or rerunning Gemini on retry
        setDocuments((prev) => {
          if (prev.some((d) => d.id === createdDocId)) return prev;
          return [{ id: createdDocId, ...docBase, createdAt: new Date().toISOString() }, ...prev];
        });
        setStrategies((prev) => {
          if (prev.some((s) => s.id === persistedStrategyId)) return prev;
          return [
            {
              id: persistedStrategyId,
              ...pendingPayload.stratBase,
              traderId: pendingPayload.traderId,
              traderName: inferredTraderName,
              strategyVersion: 1,
              latestApprovedVersion: 0,
              approvalStatus: 'DRAFT_PENDING_APPROVAL',
              executionRestricted: computeExecutionRestricted(pendingPayload.stratBase),
              schemaVersion: 2,
              correctionCount: 0,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            ...prev,
          ];
        });
        setActiveStrategyId(persistedStrategyId);
        setPersistenceWarning({
          ...pendingPayload,
          lastError: errMsg,
          attemptCount: 1,
        });
      }
    } else {
      createdDocId = `doc-${Date.now()}`;
      setDocuments((prev) => [
        { id: createdDocId, ...docBase, createdAt: new Date().toISOString() },
        ...prev,
      ]);
      const localId = `strat-${Date.now()}`;
      persistedStrategyId = localId;
      writeStrategyPineMeta([localId, `name:${stratBase.name}`], pineMeta);
      const localTraderId = makeDeterministicTraderId('guest', inferredTraderName);
      setStrategies((prev) => [
        {
          id: localId,
          ...stratBase,
          docId: createdDocId,
          traderId: localTraderId,
          traderName: inferredTraderName,
          strategyVersion: 1,
          latestApprovedVersion: 0,
          approvalStatus: 'DRAFT_PENDING_APPROVAL',
          executionRestricted: computeExecutionRestricted(stratBase),
          schemaVersion: 2,
          correctionCount: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setActiveStrategyId(localId);
    }

    if (data.workflowRun) {
      const boundRun: WorkflowRun = {
        ...(data.workflowRun as WorkflowRun),
        strategyId: persistedStrategyId,
        strategyVersion: 1,
        sourceId: createdDocId || undefined,
      };
      data.workflowRun = boundRun;
      recordWorkflowRun(boundRun);
    }

    // Always switch main chart into strategy mode & sync extracted strategy indicators immediately
    setChartMode('strategy');
    persistLocalStrategyConfig(persistedStrategyId, initialSavedChartConfig);
    syncStrategyIndicatorsToChart(data.strategy as TradingStrategy);

    // Automatically apply strategy's preferred timeframe on the chart when not mid-replay
    if (replayMode === 'idle' && data.strategy.timeframe) {
      setTimeframe(data.strategy.timeframe);
    }

    return data;
  };

  const formatStrategyExtractionChatSummary = (label: string, extracted: any): string => {
    const strat = extracted?.strategy;
    const spec = strat?.compilerSpec;
    const docAnalysis = extracted?.document?.documentAnalysis;
    const tfLabel = (strat?.timeframe || timeframe).toUpperCase();
    const parts: string[] = [
      `Read and analyzed ${label}, derived its core points, reasons, and connections, developed a standalone document, and applied ${strat?.name || 'the extracted strategy'} (${tfLabel}) with its compiled Pine Script v6 indicator.`,
    ];
    if (docAnalysis?.keyPoints?.length) {
      const topPts = docAnalysis.keyPoints
        .slice(0, 4)
        .map((kp: { point: string; reason: string }, i: number) => `${i + 1}) ${kp.point} — Reason: ${kp.reason}`)
        .join(' | ');
      parts.push(`Key derived points & reasons: ${topPts}`);
    }
    if (docAnalysis?.connections?.length) {
      const topConns = docAnalysis.connections
        .slice(0, 3)
        .map(
          (c: { fromConcept: string; relationship: string; toConcept: string; explanation: string }) =>
            `${c.fromConcept} (${c.relationship}) ${c.toConcept}: ${c.explanation}`,
        )
        .join(' | ');
      parts.push(`Key connections: ${topConns}`);
    }
    if (strat?.methodology) {
      parts.push(`Methodology: ${strat.methodology}.`);
    }
    if (Array.isArray(strat?.entryRules) && strat.entryRules.length > 0) {
      parts.push(`Entry rules: ${strat.entryRules.join('; ')}.`);
    }
    if (Array.isArray(spec?.pre_entry_checklist) && spec.pre_entry_checklist.length > 0) {
      parts.push(`Check before entering: ${spec.pre_entry_checklist.join('; ')}.`);
    }
    const rrText =
      spec?.risk_reward_ratio && spec.risk_reward_ratio !== 'UNSPECIFIED_EXPLICIT_RULE'
        ? spec.risk_reward_ratio
        : `1:${strat?.params?.takeProfitRr ?? 2}`;
    const exitPreview = Array.isArray(strat?.exitRules) && strat.exitRules.length > 0
      ? strat.exitRules.join('; ')
      : 'Stop loss at structural invalidation.';
    parts.push(`Risk:Reward: ${rrText}. Exit & risk rules: ${exitPreview}.`);
    if (Array.isArray(spec?.avoid_conditions) && spec.avoid_conditions.length > 0) {
      const avoids = spec.avoid_conditions
        .map((a: { description?: string }) => a?.description)
        .filter(Boolean)
        .join('; ');
      if (avoids) parts.push(`When to avoid trades: ${avoids}.`);
    }
    const gaps = spec?.implementation_spec?.unresolved_gaps || spec?.executable_logic?.missing_details || [];
    if (Array.isArray(gaps) && gaps.length > 0) {
      parts.push(`Missing or unspecified details flagged: ${gaps.slice(0, 4).join('; ')}.`);
    }
    const fp = extracted?.fingerprintReport;
    if (fp && fp.relationship && fp.relationship !== 'NEW_TRADER' && fp.relationship !== 'NEW_STRATEGY') {
      parts.push(`Strategy fingerprint check (${fp.relationship}): ${fp.explanation}`);
    }
    parts.push('Say "run backtest" to test these exact rules live across Bar Replay and step through each setup candle by candle.');
    return parts.join('\n\n');
  };

  const handleQuickFileInChat = async (file: File, onProgress?: (step: string) => void) => {
    const extracted = await handleAnalyzeKnowledgeSource(
      {
        sourceType: 'pdf',
        title: file.name.replace(/\.[^.]+$/, ''),
        sourceRef: file.name,
        file,
        fileMimeType: file.type || 'application/octet-stream',
        fileName: file.name,
        fileSizeBytes: file.size,
      },
      onProgress,
    );

    const notice: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'assistant',
      content: formatStrategyExtractionChatSummary(`"${file.name}"`, extracted),
      symbol: activeSymbol,
      createdAt: new Date().toISOString(),
      documentAnalysis: extracted?.document?.documentAnalysis,
      intentTier: extracted?.workflowRun?.intentTier,
      workflowRun: extracted?.workflowRun,
    };
    setMessages((prev) => [...prev, notice]);
    if (user?.uid) await saveChatMessageToFirestore(user.uid, notice);
  };

  const handleDevelopDocument = async (
    docId?: string,
    instruction?: string,
    options?: { postToChat?: boolean },
  ) => {
    const targetDoc =
      (docId ? documents.find((d) => d.id === docId) : undefined) ||
      (activeStrategy?.docId ? documents.find((d) => d.id === activeStrategy.docId) : undefined) ||
      documents[0];
    const targetStrat =
      (targetDoc ? strategies.find((s) => s.docId === targetDoc.id) : undefined) || activeStrategy;

    const res = await authFetch('/api/knowledge/develop-document', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceTitle: targetDoc?.title || targetStrat?.name || 'Uploaded Trading Material',
        sourceSummary: targetDoc?.summary || targetStrat?.description,
        concepts: targetDoc?.concepts || [],
        rulesSummary: targetDoc?.rulesSummary || targetStrat?.entryRules?.join('; '),
        existingAnalysis: targetDoc?.documentAnalysis,
        strategy: targetStrat || undefined,
        instruction,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      documentAnalysis?: KnowledgeDocument['documentAnalysis'];
      error?: string;
    };
    if (!res.ok || !json.documentAnalysis) {
      throw new Error(json.error || 'Failed to develop document.');
    }

    const developed = json.documentAnalysis;
    if (targetDoc) {
      setDocuments((prev) =>
        prev.map((d) => (d.id === targetDoc.id ? { ...d, documentAnalysis: developed } : d)),
      );
      if (user?.uid) {
        updateKnowledgeDocAnalysisInFirestore(targetDoc.id, developed).catch((err) => {
          console.warn('[Firestore] Failed to persist developed document:', err);
        });
      }
    }

    if (options?.postToChat) {
      const msg: ChatMessage = {
        id: `msg-doc-${Date.now()}`,
        role: 'assistant',
        content: `Developed "${developed.title}" with ${developed.keyPoints.length} reasoned key points and ${developed.connections.length} mapped concept connections. Open, copy, or download the full document below.`,
        symbol: activeSymbol,
        createdAt: new Date().toISOString(),
        documentAnalysis: developed,
      };
      setMessages((prev) => [...prev, msg]);
      if (user?.uid) await saveChatMessageToFirestore(user.uid, msg);
    }
  };

  const handleQuickYouTubeInChat = async (
    url: string,
    extraNotes?: string,
    onProgress?: (step: string) => void,
  ) => {
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: extraNotes ? `${url}\n${extraNotes}` : url,
      symbol: activeSymbol,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (user?.uid) await saveChatMessageToFirestore(user.uid, userMsg);

    const extracted = await handleAnalyzeKnowledgeSource(
      {
        sourceType: 'youtube',
        title: 'YouTube Trading Strategy',
        sourceRef: url,
        textContent: extraNotes,
      },
      onProgress,
    );

    const notice: ChatMessage = {
      id: `msg-a-${Date.now()}`,
      role: 'assistant',
      content: formatStrategyExtractionChatSummary('the YouTube video', extracted),
      symbol: activeSymbol,
      createdAt: new Date().toISOString(),
      documentAnalysis: extracted?.document?.documentAnalysis,
      intentTier: extracted?.workflowRun?.intentTier,
      workflowRun: extracted?.workflowRun,
    };
    setMessages((prev) => [...prev, notice]);
    if (user?.uid) await saveChatMessageToFirestore(user.uid, notice);
  };

  const handleCompilePineStrategy = async (
    pineCode: string,
  ): Promise<{ comprehensionSummary?: string }> => {
    const res = await authFetch('/api/pine/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: pineCode, timeframe, symbol: activeSymbol }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Pine compile failed.');

    const rawStrat = data.strategy as Omit<
      TradingStrategy,
      'id' | 'ownerId' | 'createdAt' | 'updatedAt'
    >;
    const {
      pineScript: returnedPine,
      visualSpec,
      compilerSpec,
      ...stratBase
    } = rawStrat;
    const finalPine = returnedPine || pineCode;
    const inferredTraderName = inferTraderNameFromStrategy({
      sourceLabel: stratBase.sourceLabel,
      name: stratBase.name,
      methodology: stratBase.methodology,
    });
    const initialPineIndicators = buildDefaultStrategyIndicators({
      ...(stratBase as TradingStrategy),
      visualSpec,
      compilerSpec,
    });
    const fullStratBase = {
      ...stratBase,
      traderName: inferredTraderName,
      pineScript: finalPine,
      visualSpec,
      savedChartConfig: {
        timeframe: stratBase.timeframe,
        visualSpec,
        indicators: initialPineIndicators,
        updatedAt: new Date().toISOString(),
      },
      compilerSpec,
    };
    const pineMeta: StrategyPineCacheEntry = {
      pineScript: finalPine,
      visualSpec,
      engineType: stratBase.engineType,
      compilerSpec,
    };

    let newId = `strat-${Date.now()}`;
    if (user?.uid) {
      const saved = await saveStrategyToFirestore(user.uid, fullStratBase, {
        traderName: inferredTraderName,
        changeNote: 'Compiled from custom Pine Script editor',
      });
      newId = saved.id;
      migratedStrategyIdsRef.current.add(newId);
    } else {
      writeStrategyPineMeta([newId, `name:${stratBase.name}`], pineMeta);
      setStrategies((prev) => [
        {
          id: newId,
          ...fullStratBase,
          traderId: makeDeterministicTraderId('guest', inferredTraderName),
          strategyVersion: 1,
          latestApprovedVersion: 0,
          approvalStatus: 'DRAFT_PENDING_APPROVAL',
          executionRestricted: computeExecutionRestricted(fullStratBase),
          schemaVersion: 2,
          correctionCount: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
    setActiveStrategyId(newId);
    return { comprehensionSummary: data.comprehensionSummary };
  };

  const handleUpdateStrategyPineMeta = useCallback(
    (
      strategyId: string,
      patch: {
        pineScript: string;
        visualSpec?: StrategyVisualSpec;
        engineType?: TradingStrategy['engineType'];
      },
    ) => {
      const target = strategies.find((s) => s.id === strategyId);
      setStrategies((prev) =>
        prev.map((s) => {
          if (s.id !== strategyId) return s;
          if (!user?.uid) {
            writeStrategyPineMeta([s.id, `name:${s.name}`], patch);
          }
          return {
            ...s,
            pineScript: patch.pineScript,
            visualSpec: patch.visualSpec ?? s.visualSpec,
            engineType: patch.engineType ?? s.engineType,
            updatedAt: new Date().toISOString(),
          };
        }),
      );
      if (user?.uid && target) {
        updateStrategyPineInFirestore(user.uid, target, patch).catch((err) => {
          console.warn('[Firestore] Failed to persist Pine update:', err);
        });
      }
    },
    [strategies, user?.uid],
  );

  const handleSendChatMessage = async (text: string, onProgress?: (step: string) => void) => {
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: text,
      symbol: activeSymbol,
      strategyId: activeStrategy?.id,
      strategyName: activeStrategy?.name,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (user?.uid) await saveChatMessageToFirestore(user.uid, userMsg);

    // Direct document-development intent in chat when user asks to develop/write a document from uploaded material
    const wantsDevelopedDoc =
      /\b(develop|write|create|generate|draft|build|compile)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?(?:detailed\s+|full\s+|complete\s+|structured\s+|new\s+)?(?:document|report|brief|playbook|study\s+guide|sop|manual|summary\s+doc|whitepaper)\b/i.test(
        text,
      );
    if (wantsDevelopedDoc && (documents.length > 0 || activeStrategy)) {
      onProgress?.('Deriving points, reasons, and connections to develop your document…');
      await handleDevelopDocument(undefined, text, { postToChat: true });
      return;
    }

    const activeScopedBacktest =
      latestBacktest && activeStrategy && latestBacktest.strategyId === activeStrategy.id
        ? latestBacktest
        : null;

    const payloadBody = JSON.stringify({
      ownerId: user?.uid || 'guest',
      idempotencyKey: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      message: text,
      history: messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
        strategyId: m.strategyId,
        strategyName: m.strategyName,
      })),
      symbol: activeSymbol,
      timeframe,
      activeStrategy,
      strategies,
      traders,
      knowledgeDocs: documents,
      settings,
      tradesTodayCount,
      openTradesCount,
      behaviorReport,
      latestBacktest: activeScopedBacktest,
      backtestHistory: backtestHistory.slice(0, 15),
      traderProfile: {
        ...traderProfile,
        preferredName: traderProfile.preferredName || user?.displayName || '',
      },
    });

    let data: any = null;
    if (onProgress) {
      const res = await authFetch('/api/ai/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadBody,
      });
      if (!res.ok || !res.body) throw new Error('Multi-agent chat stream failed.');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;
        const evt = JSON.parse(line);
        if (evt.type === 'ping') return;
        if (evt.type === 'progress' && evt.step) onProgress(evt.step);
        else if (evt.type === 'error') throw new Error(evt.error || 'Multi-agent chat failed.');
        else if (evt.type === 'result') data = evt.data;
      };
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) processLine(line);
      }
      buf += decoder.decode();
      if (buf.trim()) {
        for (const line of buf.split('\n')) processLine(line);
      }
      // If the stream dropped cleanly before delivering a result, retry once via non-streaming endpoint
      if (!data) {
        const fallbackRes = await authFetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payloadBody,
        });
        const fallbackJson = await fallbackRes.json().catch(() => null);
        if (!fallbackRes.ok) {
          throw new Error(
            fallbackJson?.error ||
              `AI assistant request failed (HTTP ${fallbackRes.status}). Please retry.`,
          );
        }
        data = fallbackJson;
      }
      if (!data) throw new Error('No assistant response returned.');
    } else {
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadBody,
      });
      data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Multi-agent chat failed.');
    }

    if (data.marketAnalysis) setMarketAnalysis(data.marketAnalysis);
    if (data.sessionStatus) setSessionStatus(data.sessionStatus);

    // Execute autonomous AI chart control actions & verified Phase P3 workspace commands directly on the workspace
    if (data.chartAction) {
      const ca = data.chartAction as import('./types/trading').ChartControlAction;
      let nextSym = activeSymbol;
      let nextTf = timeframe;
      if (ca.symbol && ca.symbol !== activeSymbol) {
        nextSym = ca.symbol;
        setActiveSymbol(ca.symbol);
      }
      if (ca.timeframe && ca.timeframe !== timeframe) {
        nextTf = ca.timeframe;
        setTimeframe(ca.timeframe);
      }
      if (typeof ca.showSessionMarkers === 'boolean') {
        setAppearance((prev) => ({ ...prev, showSessionMarkers: ca.showSessionMarkers! }));
      }
      if (ca.focusTimestamp && Number.isFinite(ca.focusTimestamp)) {
        setFocusTimestamp(ca.focusTimestamp);
      }
      if (typeof ca.enableAutoTrade === 'boolean' && ca.enableAutoTrade !== autoTradeEnabled) {
        void handleToggleAutoTradeSession();
      }
      if (ca.trailingStop) {
        setTrailingStopConfig(ca.trailingStop);
        trailingStopConfigRef.current = ca.trailingStop;
      }
      if (ca.deepDiveReport && ca.deepDiveReport.recommendedDrawings.length > 0) {
        const stamp = Date.now();
        const diveDrawings: ChartDrawing[] = ca.deepDiveReport.recommendedDrawings.map((d, i) => ({
          ...d,
          symbol: nextSym,
          id: `ai-chat-dive-${stamp}-${i}`,
        }));
        setDrawings((prev) => [...prev, ...diveDrawings]);
      }

      if (Array.isArray(ca.workspaceCommands) && ca.workspaceCommands.length > 0) {
        const nextDrawings = drawings.filter((d) => d.symbol === nextSym);
        const nextIndicators = [...indicators];
        for (const cmd of ca.workspaceCommands) {
          let returnedObjectId: string | undefined;
          if (cmd.tool === 'apply_indicator' && typeof cmd.args.indicatorType === 'string') {
            const indType = cmd.args.indicatorType as import('./types/trading').ChartIndicatorType;
            const existing = nextIndicators.find((i) => i.type === indType);
            if (existing) {
              returnedObjectId = existing.id;
            } else {
              const newId = `ai-ind-${indType}-${Date.now().toString(36)}`;
              const paramsObj =
                cmd.args.params && typeof cmd.args.params === 'object'
                  ? (cmd.args.params as Record<string, number>)
                  : {};
              const newInd: ChartIndicatorInstance = {
                id: newId,
                type: indType,
                label: String(cmd.args.label || indType.toUpperCase()),
                visible: true,
                params: paramsObj,
                color: '#2962FF',
              };
              nextIndicators.push(newInd);
              setIndicators((prev) => (prev.some((i) => i.type === indType) ? prev : [...prev, newInd]));
              returnedObjectId = newId;
            }
          } else if (cmd.tool === 'remove_indicator') {
            const tId = String(cmd.args.indicatorId || '');
            const tType = String(cmd.args.indicatorType || '');
            setIndicators((prev) =>
              prev.filter((i) => (tId ? i.id !== tId : i.type !== tType)),
            );
            for (let k = nextIndicators.length - 1; k >= 0; k--) {
              if (tId ? nextIndicators[k].id === tId : nextIndicators[k].type === tType) {
                nextIndicators.splice(k, 1);
              }
            }
          } else if (cmd.tool === 'create_drawing' && Array.isArray(cmd.args.points)) {
            const drawId = `ai-draw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
            const newDrawing: ChartDrawing = {
              id: drawId,
              tool: (String(cmd.args.tool || 'horizontal_line') as import('./types/trading').DrawingToolType),
              points: cmd.args.points as Array<{ time: number; price: number }>,
              color: typeof cmd.args.color === 'string' ? cmd.args.color : '#2962FF',
              lineWidth: 2,
              lineStyle: 'solid',
              text: typeof cmd.args.text === 'string' ? cmd.args.text : undefined,
              symbol: nextSym,
              timeframe: nextTf,
              createdAt: new Date().toISOString(),
            };
            handleAddDrawing(newDrawing);
            nextDrawings.push(newDrawing);
            returnedObjectId = drawId;
          } else if (cmd.tool === 'modify_drawing' && typeof cmd.args.drawingId === 'string') {
            const existing = nextDrawings.find((d) => d.id === cmd.args.drawingId);
            if (existing) {
              const updated: ChartDrawing = {
                ...existing,
                ...(typeof cmd.args.text === 'string' ? { text: cmd.args.text } : {}),
                ...(typeof cmd.args.color === 'string' ? { color: cmd.args.color } : {}),
                ...(Array.isArray(cmd.args.points)
                  ? { points: cmd.args.points as Array<{ time: number; price: number }> }
                  : {}),
              };
              handleUpdateDrawing(updated);
              returnedObjectId = updated.id;
            }
          } else if (cmd.tool === 'delete_drawing' && typeof cmd.args.drawingId === 'string') {
            handleDeleteDrawing(cmd.args.drawingId);
            const idxDel = nextDrawings.findIndex((d) => d.id === cmd.args.drawingId);
            if (idxDel >= 0) nextDrawings.splice(idxDel, 1);
          } else if (cmd.tool === 'navigate_range' && typeof cmd.args.focusTimestamp === 'number') {
            setFocusTimestamp(cmd.args.focusTimestamp);
          }

          // Post-action verification & immutable audit persistence (Section 26)
          const observedSnapshot: import('./types/trading').WorkspaceChartStateSnapshot = {
            symbol: nextSym,
            timeframe: nextTf,
            barCount: (barsByKey[`${nextSym}:${nextTf}`] ?? barsByKey[`${activeSymbol}:${timeframe}`] ?? []).length,
            visibleRange: chartApiRef.current?.getVisibleTimeRange() || undefined,
            activeIndicatorIds: nextIndicators.map((i) => i.id),
            activeIndicatorTypes: nextIndicators.map((i) => i.type),
            drawings: nextDrawings.map((d) => ({
              id: d.id,
              tool: d.tool,
              points: d.points,
              text: d.text,
              color: d.color,
            })),
            activeStrategyId: activeStrategy?.id,
            activeStrategyVersion: activeStrategy?.strategyVersion,
            capturedAt: new Date().toISOString(),
          };
          void authFetch('/api/workspace/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ownerId: user?.uid || 'guest',
              command: cmd,
              observedState: observedSnapshot,
              returnedObjectId,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((resJson: { auditEntry?: import('./types/trading').WorkspaceCommandAuditEntry } | null) => {
              if (resJson?.auditEntry && user?.uid) {
                void saveWorkspaceCommandAuditToFirestore(user.uid, resJson.auditEntry);
              }
            })
            .catch(() => {});
        }
      }

      // Section 27: Visual Observation & Screenshot Verification Brain
      if (ca.requestVisualVerification && chartApiRef.current) {
        const api = chartApiRef.current;
        void (async () => {
          const shot = await api.captureCompositeScreenshot();
          const structSnap = api.getRenderedStructureSnapshot();
          const visRes = await authFetch('/api/workspace/visual-verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              symbol: nextSym,
              timeframe: nextTf,
              strategy: activeStrategy,
              strategyId: activeStrategy?.id,
              strategyVersion: activeStrategy?.strategyVersion,
              visibleRange: api.getVisibleTimeRange() || undefined,
              screenshotBase64: shot?.base64,
              screenshotMimeType: shot?.mimeType || 'image/png',
              renderedDrawings: drawings
                .filter((d) => d.symbol === nextSym)
                .map((d) => ({
                id: d.id,
                tool: d.tool,
                points: d.points,
                label: d.text,
                color: d.color,
              })),
              renderedIndicators: indicators.map((i) => ({
                id: i.id,
                type: i.type,
                label: i.label,
                visible: i.visible,
              })),
              renderedStructureEvents: structSnap.events,
              renderedZones: structSnap.zones,
              renderedExecutedTrades: trades
                .filter((t) => t.symbol === nextSym)
                .map((t) => ({
                  id: t.id,
                  side: t.side,
                  entryTime: Date.parse(t.executedAt) / 1000 || 0,
                  entryPrice: t.entryPrice,
                  status: t.status,
                })),
            }),
          });
          if (!visRes.ok) return;
          const visJson = (await visRes.json()) as {
            report?: import('./types/trading').VisualVerificationReport;
          };
          if (!visJson.report) return;
          const visMsg: ChatMessage = {
            id: `msg-vis-${Date.now()}`,
            role: 'assistant',
            content: visJson.report.summary,
            symbol: nextSym,
            createdAt: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, visMsg]);
          if (user?.uid) void saveChatMessageToFirestore(user.uid, visMsg);
        })().catch(() => {});
      }
    }

    // If the AI executed a live backtest directly, archive it in History and keep chart clean unless explicitly requested (Fix #4 & #5)
    let backtestSummary: ChatMessage['backtestSummary'] | undefined;
    if (data.backtestResult) {
      const bt = data.backtestResult as BacktestResult;
      setLatestBacktest(bt);
      if (bt.executionFingerprint) {
        completedBacktestCacheRef.current.set(bt.executionFingerprint, bt);
      }
      const isCompleted = bt.status !== 'BLOCKED' && bt.status !== 'FAILED' && bt.status !== 'INSUFFICIENT_DATA';
      // Keep chart clean after backtest completes — user can explicitly open overlays from chat card or Strategy Tester -> History
      setOverlayBacktestOnChart(false);
      setBacktestLifecycle(
        bt.status === 'BLOCKED'
          ? 'blocked'
          : bt.status === 'FAILED' || bt.status === 'INSUFFICIENT_DATA'
            ? 'failed'
            : 'completed',
      );
      setBacktestStatusMessage(isCompleted ? null : bt.verdictReason);
      setBacktestError(bt.status === 'FAILED' ? bt.verdictReason : null);

      if (isCompleted) {
        archiveBacktestRun(bt);
        if (!activeStrategyId && bt.strategyId && strategies.some((s) => s.id === bt.strategyId)) {
          handleSwitchActiveStrategy(bt.strategyId);
        }
        if (bt.symbol && bt.symbol !== activeSymbol) {
          setActiveSymbol(bt.symbol);
        }
        if (bt.timeframe && bt.timeframe !== timeframe) {
          setTimeframe(bt.timeframe);
        }
      }
      backtestSummary = {
        strategyId: bt.strategyId,
        strategyVersion: bt.strategyVersion,
        strategyName: bt.strategyName,
        symbol: bt.symbol,
        timeframe: bt.timeframe,
        windowStart: bt.windowStart,
        windowEnd: bt.windowEnd,
        totalTrades: bt.totalTrades,
        winRate: bt.winRate,
        profitFactor: bt.profitFactor,
        totalReturnPct: bt.totalReturnPct,
        maxDrawdownPct: bt.maxDrawdownPct,
        verdict: bt.verdict,
        verdictReason: bt.verdictReason,
        status: bt.status,
        failureCategory: bt.failureCategory,
        initialCapital: bt.configUsed?.initialCapital ?? bt.initialCapital,
        riskPerTradePct: bt.configUsed?.riskPerTradePct,
        enforceSessionSchedule: bt.configUsed?.enforceSessionSchedule ?? bt.sessionRespect,
        executionFingerprint: bt.executionFingerprint,
        htfDataStatus: bt.htfDataStatus,
      };
      if (isCompleted && data.chartAction?.startLiveReplay) {
        void startLiveAiReplay({
          symbol: bt.symbol,
          timeframe: bt.timeframe,
          startDate: data.chartAction.startDate || bt.windowStart,
          endDate: data.chartAction.endDate || bt.windowEnd,
          initialCapital: bt.configUsed?.initialCapital ?? bt.initialCapital ?? data.chartAction.initialCapital,
          plannedTrades: bt.trades,
        });
      }
    } else if (data.chartAction?.startLiveReplay) {
      void startLiveAiReplay({
        symbol: data.chartAction.symbol,
        timeframe: data.chartAction.timeframe,
        startDate: data.chartAction.startDate,
        endDate: data.chartAction.endDate,
        initialCapital: data.chartAction.initialCapital,
      });
    }

    let executedTrade: TradeRecord | undefined;
    if (data.tradeTicket?.executed && data.tradeTicket.proposedTrade) {
      const baseTrade = data.tradeTicket.proposedTrade;
      const targetBars = barsByKey[`${baseTrade.symbol}:${timeframe}`] ?? activeBars;
      const anchorTime = targetBars[targetBars.length - 1]?.time ?? Math.floor(Date.now() / 1000);
      const barStepSec =
        targetBars.length >= 2
          ? Math.max(60, targetBars[targetBars.length - 1].time - targetBars[targetBars.length - 2].time)
          : 3600;
      const posTool = baseTrade.side === 'LONG' ? 'long_pos' : 'short_pos';
      const drawId = `ai-live-pos-${Date.now()}`;
      const isPendingLimit = /\[PENDING\s+(?:BUY|SELL)\s+LIMIT\]/i.test(
        baseTrade.rationale?.entryReasoning || '',
      );

      // Plot Long/Short Position drawing tool automatically onto the live chart
      setDrawings((prev) => [
        ...prev,
        {
          id: drawId,
          symbol: baseTrade.symbol,
          tool: posTool,
          p1: { time: anchorTime, price: baseTrade.entryPrice },
          p2: { time: anchorTime + barStepSec * 8, price: baseTrade.takeProfit },
          p3: { time: anchorTime, price: baseTrade.stopLoss },
          points: [{ time: anchorTime, price: baseTrade.stopLoss }],
          targetPrice: baseTrade.takeProfit,
          stopPrice: baseTrade.stopLoss,
          accountSize: Math.max(10, traderProfile.fictionalCapital || 200),
          riskPct: settings.riskPerTradePct || 1,
          color: baseTrade.side === 'LONG' ? '#089981' : '#F23645',
          note: baseTrade.rationale?.entryReasoning || `${baseTrade.side} AI execution`,
        },
      ]);

      if (isPendingLimit) {
        const pendingOrd: PendingOrder = {
          id: `po-ai-chat-${Date.now()}`,
          symbol: baseTrade.symbol,
          market: baseTrade.market || 'forex',
          side: baseTrade.side,
          orderType: 'LIMIT',
          entryPrice: baseTrade.entryPrice,
          stopLoss: baseTrade.stopLoss,
          takeProfit: baseTrade.takeProfit,
          quantity: baseTrade.quantity,
          riskPct: settings.riskPerTradePct || 1,
          mode: 'live',
          createdTime: anchorTime,
          linkedDrawingId: drawId,
          note: baseTrade.rationale?.entryReasoning,
        };
        setPendingOrders((prev) => [...prev, pendingOrd]);
        showPositionToast(
          `AI placed live Pending ${baseTrade.side === 'LONG' ? 'BUY LIMIT' : 'SELL LIMIT'} @ ${baseTrade.entryPrice}`,
        );
      } else if (user?.uid) {
        const tradeId = await createTradeInFirestore(user.uid, {
          ...baseTrade,
          linkedDrawingId: drawId,
          entryTime: anchorTime,
        });
        executedTrade = {
          id: tradeId,
          ...baseTrade,
          linkedDrawingId: drawId,
          entryTime: anchorTime,
          executedAt: new Date().toISOString(),
          closedAt: new Date().toISOString(),
        };
      } else {
        executedTrade = {
          id: `trade-${Date.now()}`,
          ...baseTrade,
          linkedDrawingId: drawId,
          entryTime: anchorTime,
          executedAt: new Date().toISOString(),
          closedAt: new Date().toISOString(),
        };
        setTrades((prev) => [executedTrade!, ...prev]);
      }
    }

    if (data.workflowRun) {
      recordWorkflowRun(data.workflowRun as WorkflowRun);
    }

    const assistantMsg: ChatMessage = {
      id: `msg-a-${Date.now()}`,
      role: 'assistant',
      content: data.reply,
      symbol: activeSymbol,
      strategyId: activeStrategy?.id,
      strategyName: activeStrategy?.name,
      createdAt: new Date().toISOString(),
      intentTier: data.intentTier,
      workflowRun: data.workflowRun,
      agentTrace: data.agentTrace,
      backtestSummary,
      tradeTicket: data.tradeTicket
        ? {
            executed: data.tradeTicket.executed,
            blockedReason: data.tradeTicket.blockedReason,
            trade: executedTrade,
          }
        : undefined,
    };
    setMessages((prev) => [...prev, assistantMsg]);
    if (user?.uid) {
      await saveChatMessageToFirestore(user.uid, {
        role: assistantMsg.role,
        content: assistantMsg.content,
        symbol: assistantMsg.symbol,
      });
    }
  };

  const handleReviseWorkflowStage = async (
    strategyId: string,
    fromStage: AgentStageNumber,
    note?: string,
  ) => {
    const target = strategies.find((s) => s.id === strategyId);
    if (!target) throw new Error('Strategy not found.');
    const previousWorkflowRun = workflowRuns.find(
      (r) =>
        (r.strategyId && r.strategyId === strategyId) ||
        (target.sourceId && r.sourceId && r.sourceId === target.sourceId),
    );
    const res = await authFetch('/api/workflows/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerId: user?.uid || 'guest',
        idempotencyKey: `rev-${strategyId}-${fromStage}-${Date.now()}`,
        message: note || `Targeted revision from Stage ${fromStage} for ${target.name}`,
        symbol: activeSymbol,
        timeframe: target.timeframe || timeframe,
        strategy: target,
        traders,
        settings,
        traderProfile,
        behaviorReport,
        revisionFromStage: fromStage,
        previousWorkflowRun,
        revisionNote: note,
        forceFullPipeline: true,
      }),
    });
    const json = (await res.json()) as {
      workflowRun?: WorkflowRun;
      pineCode?: string;
      strategyVersionSnapshot?: { newVersion: number };
      error?: string;
    };
    if (!res.ok || !json.workflowRun) {
      throw new Error(json.error || 'Workflow stage revision failed.');
    }
    const boundRun: WorkflowRun = {
      ...json.workflowRun,
      strategyId,
      strategyVersion:
        json.strategyVersionSnapshot?.newVersion ??
        json.workflowRun.strategyVersion ??
        target.strategyVersion ??
        1,
    };
    recordWorkflowRun(boundRun);

    const nextVer = json.strategyVersionSnapshot?.newVersion;
    if (nextVer || json.pineCode) {
      setStrategies((prev) =>
        prev.map((s) =>
          s.id === strategyId
            ? {
                ...s,
                ...(nextVer ? { strategyVersion: nextVer, approvalStatus: 'REVISION_REQUESTED' } : {}),
                ...(json.pineCode ? { pineScript: json.pineCode } : {}),
                updatedAt: new Date().toISOString(),
              }
            : s,
        ),
      );
      if (user?.uid && json.pineCode) {
        await updateStrategyPineInFirestore(user.uid, target, { pineScript: json.pineCode }).catch(
          () => {},
        );
      }
    }
  };

  const handleResumeWorkflowRun = async (runId: string, fromStage?: AgentStageNumber) => {
    const res = await authFetch('/api/workflows/resume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId, fromStage }),
    });
    const json = (await res.json()) as { workflowRun?: WorkflowRun; error?: string };
    if (!res.ok || !json.workflowRun) {
      throw new Error(json.error || 'Unable to resume workflow run.');
    }
    recordWorkflowRun(json.workflowRun);
  };

  const handleCancelWorkflowRun = async (runId: string) => {
    const res = await authFetch('/api/workflows/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId }),
    });
    const json = (await res.json()) as { run?: WorkflowRun; error?: string };
    if (!res.ok || !json.run) {
      throw new Error(json.error || 'Unable to cancel workflow run.');
    }
    recordWorkflowRun(json.run);
  };

  // Paper Order Ticket Handler (supports Market, Limit & Stop orders with live trigger engine)
  const handlePlacePaperOrder = async (order: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    orderType?: OrderType;
    entryPrice?: number;
    stopLoss: number;
    takeProfit: number;
    riskPct: number;
    linkedDrawingId?: string;
    note?: string;
  }) => {
    const symMeta = symbols.find((s) => s.symbol === order.symbol);
    const market = symMeta?.market || 'stocks';
    if (!settings.allowedMarkets.includes(market)) {
      throw new Error(`Market "${market}" is disabled in your Trading Settings.`);
    }
    if (tradesTodayCount >= settings.maxTradesPerDay) {
      throw new Error(
        `Daily trade limit reached (${tradesTodayCount}/${settings.maxTradesPerDay} trades today).`,
      );
    }
    if (settings.enforceSessionSchedule && sessionStatus && !sessionStatus.isWithinUserSchedule) {
      throw new Error(
        `Outside scheduled trading sessions (${settings.activeSessions.join(', ')}).`,
      );
    }
    const symBars = barsByKey[`${order.symbol}:${timeframe}`] ?? activeBars;
    const latestSymBar = symBars[symBars.length - 1];
    const livePrice = currentPrices[order.symbol] ?? latestSymBar?.close ?? marketAnalysis?.currentPrice;
    if (!livePrice || livePrice <= 0) throw new Error('Waiting for live market price.');

    const decimals = symMeta?.pricescale
      ? Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, symMeta.pricescale)))))
      : order.symbol.startsWith('FX_IDC:')
        ? order.symbol.includes('JPY')
          ? 3
          : 5
        : 2;

    const requestedType: OrderType = order.orderType ?? 'MARKET';
    const entryPrice = Number(
      (
        requestedType === 'MARKET'
          ? livePrice
          : typeof order.entryPrice === 'number' && order.entryPrice > 0
            ? order.entryPrice
            : livePrice
      ).toFixed(decimals),
    );
    const cleanSl = order.stopLoss > 0 ? Number(order.stopLoss.toFixed(decimals)) : 0;
    const cleanTp = order.takeProfit > 0 ? Number(order.takeProfit.toFixed(decimals)) : 0;

    const riskDollars = Math.max(10, traderProfile.fictionalCapital || 200) * (order.riskPct / 100);
    const stopDist =
      cleanSl > 0 ? Math.max(1e-6, Math.abs(entryPrice - cleanSl)) : Math.max(entryPrice * 0.005, 1e-4);
    const quantity = Number((riskDollars / stopDist).toFixed(market === 'forex' ? 0 : 4));

    // Pending Limit / Stop Order: place on chart until live price triggers entry
    if (requestedType === 'LIMIT' || requestedType === 'STOP') {
      const pending: PendingOrder = {
        id: `po-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol: order.symbol,
        market,
        side: order.side,
        orderType: requestedType,
        entryPrice,
        stopLoss: cleanSl,
        takeProfit: cleanTp,
        quantity,
        riskPct: order.riskPct,
        mode: 'live',
        createdTime: latestSymBar?.time ?? Math.floor(Date.now() / 1000),
        linkedDrawingId: order.linkedDrawingId,
        note: order.note,
      };
      if (!evaluatePendingOrderTrigger(pending, livePrice, livePrice, livePrice)) {
        setPendingOrders((prev) => [...prev, pending]);
        showPositionToast(
          `${order.side === 'LONG' ? 'BUY' : 'SELL'} ${requestedType} placed on ${order.symbol.split(':')[1] || order.symbol} @ ${entryPrice.toFixed(decimals)}`,
        );
        return;
      }
    }

    const tradePayload: Omit<TradeRecord, 'id' | 'ownerId' | 'executedAt' | 'closedAt'> = {
      symbol: order.symbol,
      market,
      side: order.side,
      entryPrice,
      exitPrice: 0,
      quantity,
      stopLoss: cleanSl,
      takeProfit: cleanTp,
      status: 'OPEN',
      pnl: 0,
      pnlPct: 0,
      session: sessionStatus?.currentPrimarySession ?? 'off_hours',
      strategyId: activeStrategy?.id ?? '',
      strategyName: activeStrategy?.name ?? 'Manual Order Ticket',
      rationale: {
        whyConsidered:
          order.note || `Direct ${order.side} ${requestedType} paper order placed from chart.`,
        marketConditions: `RSI(14)=${marketAnalysis?.rsi14 ?? 'N/A'}, ATR%=${marketAnalysis?.atrPct ?? 'N/A'}.`,
        prevailingTrend: `${marketAnalysis?.trend ?? 'Intraday'} (${marketAnalysis?.periodChangePct ?? 0}% 2M).`,
        entryReasoning: `Entry ${entryPrice} with SL ${cleanSl || 'None'} and TP ${cleanTp || 'None'} (${order.riskPct}% risk).`,
      },
      tradeDate: sessionStatus?.tradeDateLocal ?? new Date().toISOString().slice(0, 10),
      entryTime: latestSymBar?.time ?? Math.floor(Date.now() / 1000),
      orderType: requestedType,
      linkedDrawingId: order.linkedDrawingId,
    };

    if (user?.uid) {
      await createTradeInFirestore(user.uid, tradePayload);
    } else {
      setTrades((prev) => [
        {
          id: `trade-${Date.now()}`,
          ...tradePayload,
          executedAt: new Date().toISOString(),
          closedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
    showPositionToast(
      `${order.side === 'LONG' ? 'BUY' : 'SELL'} ${order.symbol.split(':')[1] || order.symbol} filled @ ${entryPrice.toFixed(decimals)}`,
    );
  };

  // Watchlists & Alerts CRUD
  const handleCreateWatchlist = async (name: string, category: string) => {
    const uidKey = user?.uid || 'guest';
    markWatchlistCustomized(uidKey);
    const base: Omit<CustomWatchlist, 'id' | 'updatedAt'> = {
      name,
      category,
      symbols: [activeSymbol],
      flaggedSymbols: [],
    };
    if (user?.uid) {
      const id = await saveWatchlistToFirestore(user.uid, base);
      setActiveWatchlistId(id);
    } else {
      const id = `custom-${Date.now()}`;
      setWatchlists((prev) => [
        { id, ...base, updatedAt: new Date().toISOString() },
        ...prev,
      ]);
      setActiveWatchlistId(id);
    }
  };

  const handleRenameWatchlist = async (id: string, name: string) => {
    await handleMutateWatchlist(id, (wl) => ({
      ...wl,
      name,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleDeleteWatchlist = async (id: string) => {
    const uidKey = user?.uid || 'guest';
    markWatchlistCustomized(uidKey);
    deletedWatchlistIdsRef.current.add(id);
    writeDeletedWatchlistIds(uidKey, Array.from(deletedWatchlistIdsRef.current));
    const fallbackId = watchlists.find((w) => w.id !== id)?.id ?? '';
    setWatchlists((prev) => prev.filter((w) => w.id !== id));
    if (user?.uid) await deleteWatchlistFromFirestore(id);
    if (activeWatchlistId === id) {
      setActiveWatchlistId(fallbackId);
    }
  };

  const handleMutateWatchlist = async (
    watchlistId: string,
    mutator: (wl: CustomWatchlist) => CustomWatchlist,
  ) => {
    const target = watchlists.find((w) => w.id === watchlistId);
    if (!target) return;
    const uidKey = user?.uid || 'guest';
    markWatchlistCustomized(uidKey);
    const next = mutator(target);
    setWatchlists((prev) => prev.map((w) => (w.id === watchlistId ? next : w)));
    if (user?.uid) {
      const savedId = await saveWatchlistToFirestore(user.uid, next);
      if (savedId !== watchlistId) {
        deletedWatchlistIdsRef.current.add(watchlistId);
        writeDeletedWatchlistIds(user.uid, Array.from(deletedWatchlistIdsRef.current));
        setWatchlists((prev) =>
          prev.map((w) => (w.id === watchlistId || w.id === savedId ? { ...next, id: savedId } : w)),
        );
        if (activeWatchlistId === watchlistId) setActiveWatchlistId(savedId);
      }
    }
  };

  const handleCreateAlert = async (
    alert: Omit<PriceAlert, 'id' | 'ownerId' | 'createdAt'>,
  ) => {
    if (user?.uid) await saveAlertToFirestore(user.uid, alert);
    else {
      setAlerts((prev) => [
        { id: `alert-${Date.now()}`, ...alert, createdAt: new Date().toISOString() },
        ...prev,
      ]);
    }
  };

  const handleToggleAlertStatus = async (id: string, status: PriceAlert['status']) => {
    if (user?.uid) await updateAlertStatusInFirestore(id, status);
    else setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
  };

  const handleDeleteAlert = async (id: string) => {
    if (user?.uid) await deleteAlertFromFirestore(id);
    else setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  // Behavior Profile & Strict Approval Gate Handlers
  const handleToggleRetention = async (enabled: boolean) => {
    const next: TraderBehaviorProfile = {
      ...behaviorProfile,
      retentionEnabled: enabled,
      updatedAt: new Date().toISOString(),
    };
    setBehaviorProfile(next);
    if (user?.uid) await saveBehaviorProfileToFirestore(user.uid, next);
  };

  const handleDismissObservation = async (key: string) => {
    const next: TraderBehaviorProfile = {
      ...behaviorProfile,
      dismissedKeys: Array.from(new Set([...behaviorProfile.dismissedKeys, key])),
      updatedAt: new Date().toISOString(),
    };
    setBehaviorProfile(next);
    if (user?.uid) await saveBehaviorProfileToFirestore(user.uid, next);
  };

  const handleResetBehaviorMemory = async () => {
    const next: TraderBehaviorProfile = {
      ...DEFAULT_BEHAVIOR_PROFILE,
      retentionEnabled: behaviorProfile.retentionEnabled,
      updatedAt: new Date().toISOString(),
    };
    setBehaviorProfile(next);
    if (user?.uid) await saveBehaviorProfileToFirestore(user.uid, next);
    await runBehaviorAnalysis(false);
  };

  const handleApproveProposal = async (prop: BehaviorProposal) => {
    if (prop.targetScope === 'strategy_params' && activeStrategy) {
      const patch = prop.patch as Partial<TradingStrategy['params']>;
      if (user?.uid && !activeStrategy.id.startsWith('strat-')) {
        await updateStrategyParamsInFirestore(activeStrategy, patch);
      } else {
        setStrategies((prev) =>
          prev.map((s) =>
            s.id === activeStrategy.id
              ? { ...s, params: { ...s.params, ...patch }, updatedAt: new Date().toISOString() }
              : s,
          ),
        );
      }
    } else if (prop.targetScope === 'trading_settings') {
      const patch = prop.patch as Partial<TradingSettings>;
      await handleSaveSettings({ ...settings, ...patch });
    }

    if (user?.uid) await resolveBehaviorProposalInFirestore(prop.id, 'APPROVED');
    else {
      setProposals((prev) =>
        prev.map((p) => (p.id === prop.id ? { ...p, status: 'APPROVED' } : p)),
      );
    }
  };

  const handleDismissProposal = async (prop: BehaviorProposal) => {
    if (user?.uid) await resolveBehaviorProposalInFirestore(prop.id, 'DISMISSED');
    else {
      setProposals((prev) =>
        prev.map((p) => (p.id === prop.id ? { ...p, status: 'DISMISSED' } : p)),
      );
    }
  };

  const handleRunBacktest = async (params: {
    strategy: TradingStrategy;
    symbol: string;
    timeframe: Timeframe;
    initialCapital: number;
    enforceSessionSchedule: boolean;
    riskPerTradePct?: number;
    configSourceOfTruth?: 'user_profile' | 'manual_override' | 'chat_override' | 'default';
    startDate?: string;
    endDate?: string;
  }): Promise<BacktestResult> => {
    setBacktestLifecycle('running');
    setBacktestError(null);
    setBacktestStatusMessage(null);
    try {
      const res = await authFetch('/api/backtest/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...params,
          riskPerTradePct: params.riskPerTradePct ?? defaultRiskPerTradePct,
          timezone: settings.timezone,
          activeSessions: settings.activeSessions,
          maxTradesPerDay: settings.maxTradesPerDay,
          traderProfile,
          settings,
          useAiAgentMode: true,
          trailingStop: trailingStopConfigRef.current,
        }),
      });
      const data = (await res.json()) as BacktestResult & { error?: string };
      if (!res.ok) {
        const errMsg = data.error || `Backtest failed (${res.status}).`;
        setBacktestLifecycle('failed');
        setBacktestError(errMsg);
        setBacktestStatusMessage(errMsg);
        throw new Error(errMsg);
      }
      setLatestBacktest(data);
      if (data.executionFingerprint && data.status !== 'FAILED') {
        completedBacktestCacheRef.current.set(data.executionFingerprint, data);
      }
      const isCompleted =
        data.status !== 'BLOCKED' &&
        data.status !== 'FAILED' &&
        data.status !== 'INSUFFICIENT_DATA';
      // Keep live chart clean by default; user explicitly requests overlays via History or Inspect Trade (Fix #4)
      setOverlayBacktestOnChart(false);
      setBacktestLifecycle(
        data.status === 'BLOCKED'
          ? 'blocked'
          : data.status === 'FAILED' || data.status === 'INSUFFICIENT_DATA'
            ? 'failed'
            : 'completed',
      );
      setBacktestStatusMessage(isCompleted ? null : data.verdictReason);
      setBacktestError(data.status === 'FAILED' ? data.verdictReason : null);
      if (isCompleted) {
        archiveBacktestRun(data);
      } else if (user?.uid) {
        await saveBacktestToFirestore(user.uid, data);
      }
      return data;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backtest failed.';
      setBacktestLifecycle('failed');
      setBacktestError(msg);
      setBacktestStatusMessage(msg);
      throw err instanceof Error ? err : new Error(msg);
    }
  };

  // Automatic lifecycle-managed backtesting orchestration with fingerprint deduplication, AbortController, and retry support
  useEffect(() => {
    if (activeTab !== 'workspace' || replayMode !== 'idle' || !activeStrategy || !user) {
      return;
    }

    const eligibility = validateBacktestEligibility(activeStrategy, timeframe);
    const opCheck = !eligibility.eligible
      ? operationalizeStrategyForAiAgent(activeStrategy, timeframe)
      : null;
    if (!eligibility.eligible && (!opCheck || !opCheck.ok)) {
      setBacktestLifecycle('blocked');
      setBacktestError(null);
      setBacktestStatusMessage(
        opCheck?.profile.cannotOperationalizeReason ||
          eligibility.reasons[0] ||
          `Strategy "${activeStrategy.name}" is blocked from autonomous execution until missing rules are resolved.`,
      );
      if (latestBacktest && latestBacktest.strategyId !== activeStrategy.id) {
        setLatestBacktest(null);
        setOverlayBacktestOnChart(false);
      }
      return;
    }

    const loadedBars = barsByKey[`${activeSymbol}:${timeframe}`];
    if (!loadedBars || loadedBars.length < 15) {
      setBacktestLifecycle('loading_data');
      setBacktestStatusMessage(`Loading ${activeSymbol} (${timeframe.toUpperCase()}) bars…`);
      return;
    }

    // Scope Auto Backtest window on deep intraday histories (e.g. 17,000+ 1H bars) to recent 6M
    // so background evaluation finishes quickly without starving serverless timeouts, while
    // hashing closed bars only so live in-progress ticks do NOT continuously abort & restart Auto Backtest!
    const isDeepIntraday =
      loadedBars.length > 2000 && !['1d', '1w', '1M'].includes(timeframe);
    const autoStartDate = isDeepIntraday
      ? new Date(
          Math.max(
            loadedBars[0].time * 1000,
            loadedBars[loadedBars.length - 1].time * 1000 - 180 * 86400 * 1000,
          ),
        )
          .toISOString()
          .slice(0, 10)
      : undefined;

    const unifiedCfg = resolveUnifiedBacktestConfig({
      strategy: activeStrategy,
      traderProfile,
      settings,
      overrides: autoStartDate ? { startDate: autoStartDate } : undefined,
    });
    // Hash closed bars (excluding the live ticking last candle) so every price tick does not re-trigger Auto Backtest
    const closedBarsForHash = loadedBars.length > 20 ? loadedBars.slice(0, -1) : loadedBars;
    const dsIdentity = computeIsomorphicDatasetIdentity(closedBarsForHash);
    const executionFingerprint = computeBacktestExecutionFingerprint({
      strategy: activeStrategy,
      symbol: activeSymbol,
      timeframe,
      datasetIdentity: dsIdentity,
      config: unifiedCfg.snapshot,
    });

    const cached = completedBacktestCacheRef.current.get(executionFingerprint);
    if (cached && cached.status !== 'FAILED') {
      const isCompleted =
        cached.status !== 'BLOCKED' &&
        cached.status !== 'INSUFFICIENT_DATA';
      setLatestBacktest((prev) =>
        prev?.executionFingerprint === executionFingerprint ? prev : cached,
      );
      setBacktestLifecycle(
        cached.status === 'BLOCKED'
          ? 'blocked'
          : cached.status === 'INSUFFICIENT_DATA'
            ? 'failed'
            : 'completed',
      );
      setBacktestError(null);
      setBacktestStatusMessage(isCompleted ? null : cached.verdictReason);
      return;
    }

    if (inFlightBacktestFpRef.current === executionFingerprint) return;

    const controller = new AbortController();
    inFlightBacktestFpRef.current = executionFingerprint;
    setBacktestLifecycle('running');
    setBacktestError(null);
    setBacktestStatusMessage(
      `Evaluating ${activeStrategy.name} on ${activeSymbol} (${timeframe.toUpperCase()})…`,
    );

    authFetch('/api/backtest/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        strategy: activeStrategy,
        symbol: activeSymbol,
        timeframe,
        initialCapital: unifiedCfg.initialCapital,
        riskPerTradePct: unifiedCfg.riskPerTradePct,
        enforceSessionSchedule: unifiedCfg.enforceSessionSchedule,
        timezone: unifiedCfg.timezone,
        activeSessions: unifiedCfg.activeSessions,
        maxTradesPerDay: unifiedCfg.maxTradesPerDay,
        startDate: unifiedCfg.startDate,
        executionAssumptions: unifiedCfg.assumptions,
        configSourceOfTruth: unifiedCfg.snapshot.sourceOfTruth,
        traderProfile,
        settings,
        useAiAgentMode: true,
        trailingStop: trailingStopConfigRef.current,
      }),
    })
      .then(async (res) => {
        const json = (await res.json()) as BacktestResult & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || `Automatic backtest failed (${res.status}).`);
        }
        return json;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        completedBacktestCacheRef.current.set(executionFingerprint, data);
        if (data.executionFingerprint) {
          completedBacktestCacheRef.current.set(data.executionFingerprint, data);
        }
        const isCompleted =
          data.status !== 'BLOCKED' &&
          data.status !== 'FAILED' &&
          data.status !== 'INSUFFICIENT_DATA';
        setLatestBacktest(data);
        setBacktestLifecycle(
          data.status === 'BLOCKED'
            ? 'blocked'
            : data.status === 'FAILED' || data.status === 'INSUFFICIENT_DATA'
              ? 'failed'
              : 'completed',
        );
        setBacktestError(data.status === 'FAILED' ? data.verdictReason : null);
        setBacktestStatusMessage(isCompleted ? null : data.verdictReason);
        if (isCompleted) {
          archiveBacktestRun(data);
        } else if (user?.uid) {
          saveBacktestToFirestore(user.uid, data).catch(() => {});
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        const msg = err instanceof Error ? err.message : 'Automatic backtest failed.';
        setBacktestLifecycle('failed');
        setBacktestError(msg);
        setBacktestStatusMessage(msg);
      })
      .finally(() => {
        if (inFlightBacktestFpRef.current === executionFingerprint) {
          inFlightBacktestFpRef.current = '';
        }
      });

    return () => {
      controller.abort();
      if (inFlightBacktestFpRef.current === executionFingerprint) {
        inFlightBacktestFpRef.current = '';
      }
    };
  }, [
    activeTab,
    replayMode,
    activeStrategy,
    activeSymbol,
    timeframe,
    barsByKey,
    traderProfile,
    settings,
    user?.uid,
    backtestRetryNonce,
  ]);

  const handleCloseTrade = useCallback(
    async (trade: TradeRecord, exitPrice: number) => {
      const symBars = barsByKey[`${trade.symbol}:${timeframe}`] ?? [];
      const exitBarTime = symBars[symBars.length - 1]?.time ?? Math.floor(Date.now() / 1000);
      if (user?.uid) await closeTradeInFirestore(trade, exitPrice);
      else {
        const diff =
          trade.side === 'LONG' ? exitPrice - trade.entryPrice : trade.entryPrice - exitPrice;
        const pnl = Number((diff * trade.quantity).toFixed(2));
        const pnlPct = Number(
          ((pnl / Math.max(1, trade.entryPrice * trade.quantity)) * 100).toFixed(2),
        );
        setTrades((prev) =>
          prev.map((t) =>
            t.id === trade.id
              ? {
                  ...t,
                  status: 'CLOSED',
                  exitPrice,
                  exitTime: exitBarTime,
                  pnl,
                  pnlPct,
                  closedAt: new Date().toISOString(),
                }
              : t,
          ),
        );
      }
      if (trade.linkedDrawingId) {
        setDrawings((prev) =>
          prev.map((d) =>
            d.id === trade.linkedDrawingId && d.p2
              ? { ...d, p2: { ...d.p2, time: Math.max(d.p1.time + 60, exitBarTime) } }
              : d,
          ),
        );
      }
    },
    [user?.uid, barsByKey, timeframe],
  );

  // Interactive TradingView Chart Position Handlers (Close, Reverse, Drag TP/SL Brackets, Pending Orders)
  const handleCloseChartPosition = useCallback(
    (pos: ActivePositionOverlayItem) => {
      if (pos.source === 'replay') {
        const bar = activeBars[replayIndex];
        const exitPx = bar?.close ?? pos.currentPrice;
        let delta = 0;
        setReplayTrades((prev) =>
          prev.map((t) => {
            if (t.id !== pos.id || t.status !== 'OPEN') return t;
            const diff = t.side === 'LONG' ? exitPx - t.entryPrice : t.entryPrice - exitPx;
            const pnl = Number((diff * t.quantity).toFixed(2));
            delta += pnl;
            return {
              ...t,
              status: 'CLOSED' as const,
              exitTime: bar?.time ?? Math.floor(Date.now() / 1000),
              exitPrice: exitPx,
              pnl,
              exitReason: 'MANUAL' as const,
            };
          }),
        );
        if (delta !== 0) setReplayEquity((eq) => Number((eq + delta).toFixed(2)));
        showPositionToast(`Closed Replay ${pos.side} @ ${exitPx}`);
        return;
      }
      if (pos.rawLiveTrade) {
        void handleCloseTrade(pos.rawLiveTrade, pos.currentPrice);
        showPositionToast(`Closed ${pos.side} ${pos.symbol.split(':')[1] || pos.symbol} @ ${pos.currentPrice}`);
      }
    },
    [activeBars, replayIndex, handleCloseTrade, showPositionToast],
  );

  const handleModifyChartPositionBracket = useCallback(
    (pos: ActivePositionOverlayItem, patch: { stopLoss?: number; takeProfit?: number }) => {
      if (pos.source === 'replay') {
        setReplayTrades((prev) =>
          prev.map((t) =>
            t.id === pos.id
              ? {
                  ...t,
                  stopLoss: patch.stopLoss !== undefined ? patch.stopLoss : t.stopLoss,
                  takeProfit: patch.takeProfit !== undefined ? patch.takeProfit : t.takeProfit,
                }
              : t,
          ),
        );
      } else {
        setTrades((prev) =>
          prev.map((t) =>
            t.id === pos.id
              ? {
                  ...t,
                  stopLoss: patch.stopLoss !== undefined ? patch.stopLoss : t.stopLoss,
                  takeProfit: patch.takeProfit !== undefined ? patch.takeProfit : t.takeProfit,
                }
              : t,
          ),
        );
        if (user?.uid) {
          void updateTradeBracketsInFirestore(pos.id, patch).catch(() => {});
        }
      }
      // Keep any linked Long/Short Position drawing synchronized with dragged TP/SL
      if (pos.linkedDrawingId) {
        setDrawings((prev) =>
          prev.map((d) => {
            if (d.id !== pos.linkedDrawingId) return d;
            const nextTp = patch.takeProfit !== undefined && patch.takeProfit > 0 ? patch.takeProfit : d.targetPrice;
            const nextSl = patch.stopLoss !== undefined && patch.stopLoss > 0 ? patch.stopLoss : d.stopPrice;
            return {
              ...d,
              targetPrice: nextTp,
              stopPrice: nextSl,
              p2: d.p2 && nextTp !== undefined ? { ...d.p2, price: nextTp } : d.p2,
              p3: d.p3 && nextSl !== undefined ? { ...d.p3, price: nextSl } : d.p3,
            };
          }),
        );
      }
    },
    [user?.uid],
  );

  const handleReverseChartPosition = useCallback(
    (pos: ActivePositionOverlayItem) => {
      const nextSide: 'LONG' | 'SHORT' = pos.side === 'LONG' ? 'SHORT' : 'LONG';
      const curPx = pos.currentPrice;
      const slDist = pos.stopLoss > 0 ? Math.abs(pos.entryPrice - pos.stopLoss) : curPx * 0.005;
      const tpDist = pos.takeProfit > 0 ? Math.abs(pos.takeProfit - pos.entryPrice) : slDist * 2;
      const nextSl = nextSide === 'LONG' ? curPx - slDist : curPx + slDist;
      const nextTp = nextSide === 'LONG' ? curPx + tpDist : curPx - tpDist;
      handleCloseChartPosition(pos);
      if (pos.source === 'replay') {
        handlePlaceReplayOrder({
          side: nextSide,
          orderType: 'MARKET',
          stopLoss: nextSl,
          takeProfit: nextTp,
          riskPct: settings.riskPerTradePct || 1,
        });
      } else {
        void handlePlacePaperOrder({
          symbol: pos.symbol,
          side: nextSide,
          orderType: 'MARKET',
          stopLoss: nextSl,
          takeProfit: nextTp,
          riskPct: settings.riskPerTradePct || 1,
          note: `Reversed ${pos.side} to ${nextSide} from chart position bar.`,
        }).catch((err) => {
          showPositionToast(err instanceof Error ? err.message : 'Unable to reverse position.');
        });
      }
    },
    [handleCloseChartPosition, handlePlaceReplayOrder, handlePlacePaperOrder, settings.riskPerTradePct, showPositionToast],
  );

  const handleModifyPendingOrder = useCallback(
    (
      orderId: string,
      patch: {
        entryPrice?: number;
        stopLoss?: number;
        takeProfit?: number;
        orderType?: 'LIMIT' | 'STOP';
      },
    ) => {
      setPendingOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o)),
      );
    },
    [],
  );

  const handleCancelPendingOrder = useCallback(
    (orderId: string) => {
      setPendingOrders((prev) => prev.filter((o) => o.id !== orderId));
      showPositionToast('Pending order cancelled');
    },
    [showPositionToast],
  );

  const handleCreateOrderFromPositionDrawing = useCallback(
    (drawing: ChartDrawing) => {
      if (drawing.tool !== 'long_pos' && drawing.tool !== 'short_pos') return;
      const symMeta = symbols.find((s) => s.symbol === drawing.symbol);
      const decimals = symMeta?.pricescale
        ? Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, symMeta.pricescale)))))
        : drawing.symbol.startsWith('FX_IDC:')
          ? drawing.symbol.includes('JPY')
            ? 3
            : 5
          : 2;
      const minMove = Math.pow(10, -decimals);
      const symBars = barsByKey[`${drawing.symbol}:${timeframe}`] ?? activeBars;
      const barStep =
        symBars.length >= 2 ? Math.max(60, symBars[symBars.length - 1].time - symBars[symBars.length - 2].time) : 3600;
      const m = resolvePositionMetrics(drawing, barStep, minMove);
      const side: 'LONG' | 'SHORT' = m.isLong ? 'LONG' : 'SHORT';
      const refPrice =
        replayMode === 'playing'
          ? currentReplayBar?.close ?? m.entryPrice
          : currentPrices[drawing.symbol] ?? symBars[symBars.length - 1]?.close ?? m.entryPrice;
      const inferredType = inferOrderTypeFromPrice(side, m.entryPrice, refPrice, minMove);

      if (replayMode === 'playing') {
        handlePlaceReplayOrder({
          side,
          orderType: inferredType,
          entryPrice: m.entryPrice,
          stopLoss: m.stopPrice,
          takeProfit: m.targetPrice,
          riskPct: m.riskPct || settings.riskPerTradePct || 1,
          linkedDrawingId: drawing.id,
        });
      } else {
        void handlePlacePaperOrder({
          symbol: drawing.symbol,
          side,
          orderType: inferredType,
          entryPrice: m.entryPrice,
          stopLoss: m.stopPrice,
          takeProfit: m.targetPrice,
          riskPct: m.riskPct || settings.riskPerTradePct || 1,
          linkedDrawingId: drawing.id,
          note: `Created from ${m.isLong ? 'Long' : 'Short'} Position tool (1:${m.rr.toFixed(2)} R:R).`,
        }).catch((err) => {
          showPositionToast(err instanceof Error ? err.message : 'Unable to create order.');
          setRightDrawer('order');
        });
      }
    },
    [
      symbols,
      barsByKey,
      timeframe,
      activeBars,
      replayMode,
      currentReplayBar?.close,
      currentPrices,
      handlePlaceReplayOrder,
      handlePlacePaperOrder,
      settings.riskPerTradePct,
      showPositionToast,
    ],
  );

  // Live Pending Limit/Stop Order Trigger Monitor
  useEffect(() => {
    if (replayMode !== 'idle') return;
    const livePending = pendingOrders.filter((o) => o.mode === 'live');
    if (livePending.length === 0) return;

    for (const order of livePending) {
      if (pendingOrderTriggerInFlightRef.current.has(order.id)) continue;
      const symBars = barsByKey[`${order.symbol}:${timeframe}`] ?? [];
      const lastBar = symBars[symBars.length - 1];
      const livePrice = currentPrices[order.symbol] ?? lastBar?.close;
      if (!livePrice || livePrice <= 0) continue;

      const barLow = lastBar ? Math.min(lastBar.low, livePrice) : livePrice;
      const barHigh = lastBar ? Math.max(lastBar.high, livePrice) : livePrice;
      if (!evaluatePendingOrderTrigger(order, barLow, barHigh, livePrice)) continue;

      pendingOrderTriggerInFlightRef.current.add(order.id);
      setPendingOrders((prev) => prev.filter((o) => o.id !== order.id));

      const tradePayload: Omit<TradeRecord, 'id' | 'ownerId' | 'executedAt' | 'closedAt'> = {
        symbol: order.symbol,
        market: order.market,
        side: order.side,
        entryPrice: order.entryPrice,
        exitPrice: 0,
        quantity: order.quantity,
        stopLoss: order.stopLoss,
        takeProfit: order.takeProfit,
        status: 'OPEN',
        pnl: 0,
        pnlPct: 0,
        session: sessionStatus?.currentPrimarySession ?? 'off_hours',
        strategyId: activeStrategy?.id ?? '',
        strategyName: activeStrategy?.name ?? `${order.orderType} Order`,
        rationale: {
          whyConsidered:
            order.note || `${order.side} ${order.orderType} order triggered automatically @ ${order.entryPrice}.`,
          marketConditions: `Triggered by live price ${livePrice}.`,
          prevailingTrend: marketAnalysis?.trend ?? 'Intraday',
          entryReasoning: `Pending ${order.side} ${order.orderType} filled @ ${order.entryPrice} (SL ${order.stopLoss || 'None'} / TP ${order.takeProfit || 'None'}).`,
        },
        tradeDate: sessionStatus?.tradeDateLocal ?? new Date().toISOString().slice(0, 10),
        entryTime: lastBar?.time ?? Math.floor(Date.now() / 1000),
        orderType: order.orderType,
        linkedDrawingId: order.linkedDrawingId,
      };

      const commitTriggered = async () => {
        try {
          if (user?.uid) {
            await createTradeInFirestore(user.uid, tradePayload);
          } else {
            setTrades((prev) => [
              {
                id: `trade-trig-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                ...tradePayload,
                executedAt: new Date().toISOString(),
                closedAt: new Date().toISOString(),
              },
              ...prev,
            ]);
          }
          showPositionToast(
            `${order.side === 'LONG' ? 'BUY' : 'SELL'} ${order.orderType} triggered on ${order.symbol.split(':')[1] || order.symbol} @ ${order.entryPrice}`,
          );
        } finally {
          pendingOrderTriggerInFlightRef.current.delete(order.id);
        }
      };
      void commitTriggered();
    }
  }, [
    pendingOrders,
    replayMode,
    barsByKey,
    timeframe,
    currentPrices,
    sessionStatus,
    activeStrategy,
    marketAnalysis?.trend,
    user?.uid,
    showPositionToast,
  ]);

  // Autonomous SL/TP closing & Causal Trailing Stop monitor for OPEN live paper trades
  useEffect(() => {
    if (replayMode !== 'idle') return;
    const openList = trades.filter((t) => t.status === 'OPEN');
    if (openList.length === 0) return;

    for (const trade of openList) {
      if (autoCloseInFlightRef.current.has(trade.id)) continue;
      const symBars = barsByKey[`${trade.symbol}:${timeframe}`] ?? [];
      const lastBar = symBars[symBars.length - 1];
      const livePrice = currentPrices[trade.symbol] ?? lastBar?.close;
      if (!livePrice || livePrice <= 0) continue;

      const barHigh = lastBar ? Math.max(lastBar.high, livePrice) : livePrice;
      const barLow = lastBar ? Math.min(lastBar.low, livePrice) : livePrice;
      const hitSl =
        trade.stopLoss > 0 &&
        (trade.side === 'LONG' ? barLow <= trade.stopLoss : barHigh >= trade.stopLoss);
      const hitTp =
        trade.takeProfit > 0 &&
        (trade.side === 'LONG' ? barHigh >= trade.takeProfit : barLow <= trade.takeProfit);

      if (!hitSl && !hitTp) {
        // Live causal Trailing Stop check
        if (
          trailingStopConfig.enabled &&
          trade.stopLoss > 0 &&
          lastBar &&
          !autoTrailInFlightRef.current.has(trade.id)
        ) {
          const symMetaLive = symbols.find((s) => s.symbol === trade.symbol);
          const decLive = symMetaLive?.pricescale
            ? Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, symMetaLive.pricescale)))))
            : trade.symbol.startsWith('FX_IDC:')
              ? trade.symbol.includes('JPY')
                ? 3
                : 5
              : 2;
          const liveAtrArr = symBars.length > 14 ? pineAtr(symBars.slice(-40), 14) : [];
          const liveAtr = liveAtrArr[liveAtrArr.length - 1] ?? null;
          const synthBar: OHLCVBar = {
            ...lastBar,
            high: barHigh,
            low: barLow,
            close: livePrice,
          };
          const trailRes = evaluateTrailingStopStep({
            side: trade.side,
            entryPrice: trade.entryPrice,
            initialStopLoss: trade.initialStopLoss ?? trade.stopLoss,
            currentStopLoss: trade.stopLoss,
            bar: synthBar,
            recentBars: symBars.slice(-20),
            atr: liveAtr,
            config: trailingStopConfig,
            decimals: decLive,
          });
          if (trailRes.updated && trailRes.update) {
            autoTrailInFlightRef.current.add(trade.id);
            const nextSl = trailRes.newStopLoss;
            const updateObj = trailRes.update;
            setTrades((prev) =>
              prev.map((item) =>
                item.id === trade.id
                  ? {
                      ...item,
                      initialStopLoss: item.initialStopLoss ?? item.stopLoss,
                      stopLoss: nextSl,
                      trailingActive: true,
                      trailingUpdates: [...(item.trailingUpdates ?? []), updateObj],
                    }
                  : item,
              ),
            );
            if (trade.linkedDrawingId) {
              const drawId = trade.linkedDrawingId;
              setDrawings((prev) =>
                prev.map((d) =>
                  d.id === drawId
                    ? {
                        ...d,
                        stopPrice: nextSl,
                        p3: { time: lastBar.time, price: nextSl },
                        points: [{ time: lastBar.time, price: nextSl }],
                      }
                    : d,
                ),
              );
            }
            const symShort = trade.symbol.split(':')[1] || trade.symbol;
            showPositionToast(`Auto-Trail ${symShort} SL → ${nextSl.toFixed(decLive)} (${updateObj.currentR}R)`);
            const commitTrail = async () => {
              try {
                if (user?.uid) {
                  await updateTradeBracketsInFirestore(trade.id, { stopLoss: nextSl });
                }
              } finally {
                autoTrailInFlightRef.current.delete(trade.id);
              }
            };
            void commitTrail();
          }
        }
        continue;
      }

      const exitPrice = hitSl ? trade.stopLoss : trade.takeProfit;
      autoCloseInFlightRef.current.add(trade.id);
      void handleCloseTrade(trade, exitPrice)
        .then(() => {
          const symShort = trade.symbol.split(':')[1] || trade.symbol;
          const exitLabel = hitSl
            ? trade.trailingActive
              ? 'Trailing Stop'
              : 'Stop Loss'
            : 'Take Profit';
          const note: ChatMessage = {
            id: `msg-auto-close-${Date.now()}`,
            role: 'assistant',
            content: `Auto-closed ${trade.side} ${symShort} at ${exitPrice} (${exitLabel} triggered automatically).`,
            symbol: trade.symbol,
            createdAt: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, note]);
          if (user?.uid) {
            saveChatMessageToFirestore(user.uid, {
              role: note.role,
              content: note.content,
              symbol: note.symbol,
            }).catch(() => {});
          }
        })
        .catch(() => {
          autoCloseInFlightRef.current.delete(trade.id);
        });
    }
  }, [trades, currentPrices, barsByKey, timeframe, replayMode, handleCloseTrade, user?.uid, trailingStopConfig, symbols, showPositionToast]);

  // Autonomous continuous live strategy execution when Auto-Trade AI is ON
  // Isolated from chart strategy switches AND deduplicated when a server paper-trading session is already running (Fix #5)
  useEffect(() => {
    if (!autoTradeEnabled || replayMode !== 'idle' || !activeStrategy) return;
    if (activePaperSessionIdRef.current) return;
    if (autoTradeSessionStrategyIdRef.current && activeStrategy.id !== autoTradeSessionStrategyIdRef.current) return;
    if (activeBars.length < 35 || openTradesCount > 0) return;
    if (tradesTodayCount >= settings.maxTradesPerDay) return;
    if (autoEnterInFlightRef.current) return;

    const symMeta = symbols.find((s) => s.symbol === activeSymbol);
    const market = symMeta?.market || 'stocks';
    if (!settings.allowedMarkets.includes(market)) return;
    if (settings.enforceSessionSchedule && sessionStatus && !sessionStatus.isWithinUserSchedule) return;

    const lastBar = activeBars[activeBars.length - 1];
    if (!lastBar) return;
    const barKey = `${activeSymbol}:${timeframe}:${lastBar.time}:${activeStrategy.id}`;
    if (lastAutoTradeBarKeyRef.current === barKey) return;

    const decimals = symMeta?.pricescale
      ? Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, symMeta.pricescale)))))
      : activeSymbol.startsWith('FX_IDC:')
        ? activeSymbol.includes('JPY')
          ? 3
          : 5
        : 2;
    const riskPct = Math.max(0.25, Math.min(5, settings.riskPerTradePct || 1));
    const accountCap = Math.max(10, traderProfile.fictionalCapital || 200);
    const hierarchy = resolveTraderTimeframeHierarchy(activeStrategy, timeframe);
    const liveCascade = buildTopDownTimeframeCascade(activeStrategy, timeframe);
    const mtfBarsLive: Partial<Record<Timeframe, OHLCVBar[]>> = {};
    for (const tf of liveCascade.orderedHighToLow) {
      const b = barsByKey[`${activeSymbol}:${tf}`];
      if (b && b.length >= 16) mtfBarsLive[tf] = b;
    }
    const htfBarsLive =
      hierarchy.isMultiTimeframe && hierarchy.biasTimeframe !== timeframe
        ? barsByKey[`${activeSymbol}:${hierarchy.biasTimeframe}`]
        : undefined;

    // 1. For zone-based strategies, place a Pending Limit Order at a fresh unmitigated zone ahead of price!
    const hasLivePendingForSym = pendingOrdersRef.current.some(
      (o) => o.mode === 'live' && o.symbol === activeSymbol,
    );
    if (!hasLivePendingForSym && activeStrategy.engineType === 'price_action') {
      const pendingProposal = detectPendingLimitSetupsOnBars({
        bars: activeBars,
        mtfBarsByTf: mtfBarsLive,
        strategy: activeStrategy,
        symbol: activeSymbol,
        timeframe,
        accountCapital: accountCap,
        riskPct,
        decimals,
      });
      if (pendingProposal) {
        lastAutoTradeBarKeyRef.current = barKey;
        const autoDrawId = `ai-auto-limit-${Date.now()}`;
        const autoDrawings: ChartDrawing[] = pendingProposal.recommendedDrawings.map((d, dIdx) => ({
          ...applySavedPositionStyleDefaults(d, darkMode),
          id: d.tool === 'long_pos' || d.tool === 'short_pos' ? autoDrawId : `${autoDrawId}-ctx-${dIdx}`,
        }));
        setDrawings((prev) => [...prev, ...autoDrawings]);
        const riskDollars = accountCap * (riskPct / 100);
        const stopDist = Math.max(1e-6, Math.abs(pendingProposal.entryPrice - pendingProposal.stopLoss));
        const quantity = Number((riskDollars / stopDist).toFixed(market === 'forex' ? 0 : 4));
        const pendingOrd: PendingOrder = {
          id: `po-auto-live-${Date.now()}`,
          symbol: activeSymbol,
          market,
          side: pendingProposal.side,
          orderType: 'LIMIT',
          entryPrice: pendingProposal.entryPrice,
          stopLoss: pendingProposal.stopLoss,
          takeProfit: pendingProposal.takeProfit,
          quantity,
          riskPct,
          mode: 'live',
          createdTime: lastBar.time,
          linkedDrawingId: autoDrawId,
          note: pendingProposal.comprehension.summary,
        };
        setPendingOrders((prev) => [...prev, pendingOrd]);
        const shortSym = activeSymbol.split(':')[1] || activeSymbol;
        const autoLimitMsg: ChatMessage = {
          id: `msg-auto-limit-${Date.now()}`,
          role: 'assistant',
          content: `Auto-placed Pending ${pendingProposal.side === 'LONG' ? 'BUY LIMIT' : 'SELL LIMIT'} on ${shortSym} at ${pendingProposal.entryPrice} (SL ${pendingProposal.stopLoss}, TP ${pendingProposal.takeProfit}, 1:${pendingProposal.riskReward}R) via ${activeStrategy.name}. ${pendingProposal.topDown.summaryText}`,
          symbol: activeSymbol,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, autoLimitMsg]);
        if (user?.uid) {
          saveChatMessageToFirestore(user.uid, {
            role: autoLimitMsg.role,
            content: autoLimitMsg.content,
            symbol: autoLimitMsg.symbol,
          }).catch(() => {});
        }
        return;
      }
    }

    const aiEval = evaluateAiAgentSignalOnBars({
      visibleBars: activeBars,
      htfBars: htfBarsLive,
      mtfBarsByTf: mtfBarsLive,
      strategy: activeStrategy,
      symbol: activeSymbol,
      timeframe,
      accountCapital: accountCap,
      riskPct,
      decimals,
    });
    const signal = aiEval.signal;
    if (!signal) return;

    lastAutoTradeBarKeyRef.current = barKey;
    autoEnterInFlightRef.current = true;

    const entryPrice = signal.entryPrice;
    const stopLoss = signal.stopLoss;
    const takeProfit = signal.takeProfit;
    const riskDollars = accountCap * (riskPct / 100);
    const stopDist = Math.max(1e-6, Math.abs(entryPrice - stopLoss));
    const quantity = Number((riskDollars / stopDist).toFixed(market === 'forex' ? 0 : 4));

    const tradePayload: Omit<TradeRecord, 'id' | 'ownerId' | 'executedAt' | 'closedAt'> = {
      symbol: activeSymbol,
      market,
      side: signal.side,
      entryPrice,
      exitPrice: 0,
      quantity,
      stopLoss,
      initialStopLoss: stopLoss,
      takeProfit,
      status: 'OPEN',
      pnl: 0,
      pnlPct: 0,
      session: sessionStatus?.currentPrimarySession ?? 'off_hours',
      strategyId: activeStrategy.id,
      strategyName: activeStrategy.name,
      rationale: {
        whyConsidered: `Autonomous ${activeStrategy.name} signal detected on ${activeSymbol} (${timeframe.toUpperCase()}). ${signal.passedRegulations.join(' ')}`.slice(0, 1100),
        marketConditions: `Automated rule & regulation evaluation across ${Math.min(260, activeBars.length)} bars.`,
        prevailingTrend: `${marketAnalysis?.trend ?? 'Intraday'} · ${signal.riskReward}R target.`,
        entryReasoning: signal.reason,
      },
      tradeDate: sessionStatus?.tradeDateLocal ?? new Date().toISOString().slice(0, 10),
    };

    const autoDrawId = `ai-auto-pos-${Date.now()}`;
    const autoDrawings: ChartDrawing[] = signal.recommendedDrawings.map((d, dIdx) => ({
      ...applySavedPositionStyleDefaults(d, darkMode),
      id: d.tool === 'long_pos' || d.tool === 'short_pos' ? autoDrawId : `${autoDrawId}-ctx-${dIdx}`,
    }));
    setDrawings((prev) => [...prev, ...autoDrawings]);
    tradePayload.entryTime = lastBar.time;
    tradePayload.linkedDrawingId = autoDrawId;

    const persistAutoTrade = async () => {
      try {
        if (user?.uid) {
          await createTradeInFirestore(user.uid, tradePayload);
        } else {
          setTrades((prev) => [
            {
              id: `trade-auto-${Date.now()}`,
              ...tradePayload,
              executedAt: new Date().toISOString(),
              closedAt: new Date().toISOString(),
            },
            ...prev,
          ]);
        }
        const shortSym = activeSymbol.split(':')[1] || activeSymbol;
        const autoMsg: ChatMessage = {
          id: `msg-auto-enter-${Date.now()}`,
          role: 'assistant',
          content: `Auto-executed ${signal.side} ${shortSym} at ${entryPrice} (SL ${stopLoss}, TP ${takeProfit}, ${signal.riskReward}R) via ${activeStrategy.name}: ${signal.reason}`,
          symbol: activeSymbol,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, autoMsg]);
        if (user?.uid) {
          saveChatMessageToFirestore(user.uid, {
            role: autoMsg.role,
            content: autoMsg.content,
            symbol: autoMsg.symbol,
          }).catch(() => {});
        }
      } finally {
        autoEnterInFlightRef.current = false;
      }
    };
    void persistAutoTrade();
  }, [
    autoTradeEnabled,
    replayMode,
    activeStrategy,
    activeBars,
    openTradesCount,
    tradesTodayCount,
    settings,
    symbols,
    activeSymbol,
    timeframe,
    sessionStatus,
    traderProfile.fictionalCapital,
    marketAnalysis?.trend,
    user?.uid,
  ]);

  const handleDeleteDoc = async (docId: string) => {
    if (user?.uid) await deleteKnowledgeDocFromFirestore(docId);
    else setDocuments((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleDeleteStrategy = async (stratId: string) => {
    if (user?.uid) await deleteStrategyFromFirestore(stratId);
    else setStrategies((prev) => prev.filter((s) => s.id !== stratId));
    if (activeStrategyId === stratId) setActiveStrategyId('');
  };

  const handleSignIn = async (mode: AuthModalMode = 'sign-in') => {
    const safeMode: AuthModalMode = mode === 'sign-up' ? 'sign-up' : 'sign-in';
    setAuthError(null);
    setAuthModalMode(safeMode);
    setAuthModalOpen(true);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authParam = params.get('auth');
    if (authParam === 'sign-in' || authParam === 'sign-up') {
      setAuthModalMode(authParam);
      setAuthModalOpen(true);
      params.delete('auth');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      // ignore fullscreen denial in iframe
    }
  };

  const openHeaderPopover = (
    id: 'tv' | 'tf' | 'style' | 'layout' | 'save',
    e: React.MouseEvent<HTMLButtonElement>,
    alignRight = false,
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const estimatedWidth = id === 'tf' ? 384 : 240;
    const clampedLeft = alignRight
      ? Math.max(8, window.innerWidth - rect.right)
      : Math.max(8, Math.min(rect.left, window.innerWidth - estimatedWidth - 8));
    setHeaderPopover((prev) =>
      prev?.id === id
        ? null
        : {
            id,
            top: rect.bottom + 4,
            left: clampedLeft,
            alignRight,
          },
    );
  };

  const handleSnapshotChart = () => {
    try {
      const canvases = Array.from(document.querySelectorAll('canvas'));
      const mainCanvas = canvases.sort(
        (a, b) => b.width * b.height - a.width * a.height,
      )[0];
      if (!mainCanvas) return;
      const url = mainCanvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${symbolShortName}-${timeframe}.png`;
      a.click();
    } catch {
      // ignore snapshot taint error if any
    }
  };

  const handleQuickSaveWorkspace = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const toggleRightDrawer = (drawer: Exclude<RightDrawerTab, 'none'>) => {
    setActiveTab('workspace');
    setRightDrawer((prev) => (prev === drawer ? 'none' : drawer));
  };

  const pendingProposalsCount = proposals.filter((p) => p.status === 'PENDING').length;
  const symbolMap = useMemo(() => new Map(symbols.map((s) => [s.symbol, s])), [symbols]);
  const activeMeta = symbolMap.get(activeSymbol);
  const symbolShortName = activeMeta?.name || activeSymbol.split(':')[1] || activeSymbol;
  const activeSymbolDrawingsCount = drawings.filter((d) => d.symbol === activeSymbol).length;
  const canUndoDrawing = drawingUndoStack.length > 0;
  const canRedoDrawing = drawingRedoStack.length > 0;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col gap-[4px] bg-[#EBEBEB] dark:bg-[#2A2E39] text-[#131722] dark:text-[#D1D4DC]">
      {/* TradingView Supercharts Top Bar (38px exact height, 52px left menu alignment — no TradingView emblem) */}
      <header
        ref={headerRef}
        className="relative z-40 h-[38px] shrink-0 pr-2 bg-white dark:bg-[#131722] flex items-center justify-between gap-1 overflow-hidden select-none"
      >
        {/* Left Toolbar Group */}
        <div className="flex items-center gap-0.5 min-w-0 flex-1 overflow-x-auto no-scrollbar">
          {/* 52px Menu Zone aligned directly above the 52px Left Drawing Toolbar (no emblem) */}
          <div className="w-[52px] h-[38px] shrink-0 flex items-center justify-center">
            <button
              type="button"
              onClick={(e) => openHeaderPopover('tv', e)}
              title="Workspace Menu"
              aria-label="Workspace Menu"
              className={`w-9 h-8 rounded-[6px] flex items-center justify-center transition-colors cursor-pointer ${
                headerPopover?.id === 'tv'
                  ? 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#131722] dark:text-white'
                  : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
              }`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            </button>
          </div>

          {/* TradingView Rounded Symbol Search Pill */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('workspace');
              setSymbolSearchOpen(true);
            }}
            title="Symbol Search (Ctrl+K)"
            className="h-[28px] min-w-[106px] px-2.5 rounded-[6px] bg-[#F0F3FA] dark:bg-[#2A2E39] hover:bg-[#E0E3EB] dark:hover:bg-[#363A45] text-[#131722] dark:text-white font-bold text-[13.5px] flex items-center justify-between gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <span className="tracking-tight">{symbolShortName}</span>
            <Search className="w-3.5 h-3.5 text-[#787B86] shrink-0" />
          </button>

          {/* Compare / Add Symbol (+) Circle */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('workspace');
              setSymbolSearchOpen(true);
            }}
            title="Compare or Add Symbol"
            className="w-8 h-8 rounded-[6px] text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-center shrink-0 transition-colors cursor-pointer ml-0.5"
          >
            <span className="w-[18px] h-[18px] rounded-full border border-current flex items-center justify-center">
              <Plus className="w-3 h-3 stroke-[2]" />
            </span>
          </button>

          <span className="h-5 border-l border-[#E0E3EB] dark:border-[#2A2E39] mx-1 shrink-0" />

          {/* Top Navigation Pinned & Selected Timeframes + Chart Interval Dropdown */}
          <div className="flex items-center gap-0.5 shrink-0">
            {pinnedTopBarTimeframes.map((tf) => {
              const isSelected = tf === timeframe;
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => {
                    setActiveTab('workspace');
                    setTimeframe(tf);
                  }}
                  title={`Switch timeframe to ${tf}`}
                  className={`h-7 px-2 rounded text-xs font-medium flex items-center justify-center whitespace-nowrap shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-[#2962FF]/12 text-[#2962FF] font-semibold'
                      : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                  }`}
                >
                  {TIMEFRAME_SHORT_LABELS[tf] || tf}
                </button>
              );
            })}
            <button
              type="button"
              onClick={(e) => {
                setTfSearchQuery('');
                openHeaderPopover('tf', e);
              }}
              title="All Chart Intervals"
              aria-label="All Chart Intervals"
              className={`h-7 w-6 rounded flex items-center justify-center shrink-0 transition-colors ${
                headerPopover?.id === 'tf'
                  ? 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#2962FF]'
                  : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
              }`}
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <span className="h-4 border-l border-[#E0E3EB] dark:border-[#2A2E39] mx-0.5 shrink-0" />

          {/* Chart Style Dropdown (Candles / Hollow / Heikin Ashi / OHLC / Line / Area) */}
          <button
            type="button"
            onClick={(e) => openHeaderPopover('style', e)}
            title={`Chart Style: ${
              chartStyle === 'heikin_ashi'
                ? 'Heikin Ashi'
                : chartStyle === 'hollow_candles'
                  ? 'Hollow Candles'
                  : chartStyle === 'bars'
                    ? 'OHLC Bars'
                    : chartStyle === 'line'
                      ? 'Line'
                      : chartStyle === 'area'
                        ? 'Area'
                        : 'Candles'
            }`}
            aria-label="Chart Style"
            className={`h-8 px-1.5 rounded flex items-center gap-1 justify-center shrink-0 transition-colors ${
              headerPopover?.id === 'style'
                ? 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#2962FF]'
                : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
            }`}
          >
            <CandlestickChart className="w-[18px] h-[18px] stroke-[1.6]" />
            {chartStyle !== 'candles' && (
              <span className="hidden xl:inline text-[11px] font-mono font-semibold text-[#2962FF]">
                {chartStyle === 'heikin_ashi'
                  ? 'HA'
                  : chartStyle === 'hollow_candles'
                    ? 'Hollow'
                    : chartStyle === 'bars'
                      ? 'OHLC'
                      : chartStyle === 'line'
                        ? 'Line'
                        : 'Area'}
              </span>
            )}
            <ChevronDown className="w-3 h-3 text-[#787B86]" />
          </button>

          {/* Quick Logarithmic Scale Toggle */}
          <button
            type="button"
            onClick={() =>
              setAppearance((prev) => ({ ...prev, logScale: !prev.logScale }))
            }
            title={
              appearance.logScale
                ? 'Logarithmic scale active (click for Linear)'
                : 'Switch to Logarithmic price scale'
            }
            aria-pressed={Boolean(appearance.logScale)}
            className={`h-7 px-1.5 rounded text-[11px] font-mono font-semibold shrink-0 transition-colors ${
              appearance.logScale
                ? 'bg-[#2962FF]/12 text-[#2962FF]'
                : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
            }`}
          >
            Log
          </button>

          <span className="h-4 border-l border-[#E0E3EB] dark:border-[#2A2E39] mx-0.5 shrink-0" />

          {/* Indicators */}
          <button
            type="button"
            onClick={() => {
              setIndicatorsModalTab('studies');
              setIndicatorsModalOpen(true);
            }}
            title="Indicators & Studies"
            className="h-8 px-2 rounded hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] text-[#131722] dark:text-[#D1D4DC] text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12l4-4 4 3 6-6 4 3" />
              <line x1="5" y1="20" x2="5" y2="16" />
              <line x1="10" y1="20" x2="10" y2="14" />
              <line x1="15" y1="20" x2="15" y2="13" />
              <line x1="20" y1="20" x2="20" y2="11" />
            </svg>
            <span className="hidden xl:inline">Indicators</span>
            {indicators.filter((i) => i.visible).length > 0 && (
              <span className="text-[11px] font-mono text-[#2962FF]">
                ({indicators.filter((i) => i.visible).length})
              </span>
            )}
            <ChevronDown className="w-3 h-3 text-[#787B86] hidden xl:inline" />
          </button>

          <span className="h-4 border-l border-[#E0E3EB] dark:border-[#2A2E39] mx-0.5 shrink-0" />

          {/* Alert */}
          <button
            type="button"
            onClick={() => toggleRightDrawer('alerts')}
            title="Create Price Alert"
            className={`h-8 px-1.5 xl:px-2 rounded flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              rightDrawer === 'alerts'
                ? 'bg-[#2962FF]/10 text-[#2962FF]'
                : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
            }`}
          >
            <AlarmClock className="w-[17px] h-[17px] stroke-[1.6]" />
            <span className="hidden 2xl:inline">Alert</span>
          </button>

          {/* Replay */}
          <button
            type="button"
            onClick={handleToggleReplayMode}
            title="Bar Replay & Practice Simulator"
            className={`h-8 px-1.5 xl:px-2 rounded text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
              replayMode !== 'idle' || aiFocusedControl === 'replay_btn'
                ? 'bg-[#2962FF] text-white'
                : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
            } ${aiFocusedControl === 'replay_btn' ? 'ring-2 ring-[#2962FF]/50 scale-[1.03]' : ''}`}
          >
            <Rewind className="w-[16px] h-[16px] stroke-[1.7]" />
            <span className="hidden xl:inline">Replay</span>
          </button>

          {/* Undo / Redo */}
          <button
            type="button"
            disabled={!canUndoDrawing}
            onClick={handleUndoDrawing}
            title="Undo Drawing (Ctrl+Z)"
            className="hidden lg:flex w-7 h-7 rounded items-center justify-center text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] disabled:opacity-35 shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedoDrawing}
            onClick={handleRedoDrawing}
            title="Redo Drawing (Ctrl+Y)"
            className="hidden lg:flex w-7 h-7 rounded items-center justify-center text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] disabled:opacity-35 shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Toolbar Group (Layout, Save, Settings, Fullscreen, Snapshot, AI Copilot, Theme, Trade, Upload) */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 pl-1.5 bg-white dark:bg-[#131722] border-l border-[#E0E3EB]/60 dark:border-[#2A2E39]">
          {/* Layout Square Button */}
          <button
            type="button"
            onClick={(e) => openHeaderPopover('layout', e, true)}
            title={`Chart Layout (${layoutMode})`}
            aria-label="Chart Layout"
            className={`h-8 w-8 rounded flex items-center justify-center transition-colors shrink-0 ${
              headerPopover?.id === 'layout'
                ? 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#2962FF]'
                : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
            }`}
          >
            {layoutMode === '1x1' ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <rect x="4" y="4" width="16" height="16" rx="2" />
              </svg>
            ) : layoutMode === '2x1' ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <line x1="12" y1="4" x2="12" y2="20" />
              </svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <line x1="12" y1="4" x2="12" y2="20" />
                <line x1="4" y1="12" x2="20" y2="12" />
              </svg>
            )}
          </button>

          {/* Save Dropdown (contains Strategy switcher, Appearance, Profile, Google Auth) */}
          <button
            type="button"
            onClick={(e) => openHeaderPopover('save', e, true)}
            title="Save Workspace, Strategy & Account"
            className={`hidden lg:flex h-8 px-2 rounded text-[13px] font-medium items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
              headerPopover?.id === 'save'
                ? 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#2962FF]'
                : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
            }`}
          >
            <span>{savedNotice ? 'Saved' : 'Save'}</span>
            {savedNotice ? (
              <Check className="w-3.5 h-3.5 text-[#089981]" />
            ) : (
              <ChevronDown className="w-3 h-3 text-[#787B86]" />
            )}
          </button>

          <span className="hidden lg:block h-4 border-l border-[#E0E3EB] dark:border-[#2A2E39] mx-0.5 shrink-0" />

          {/* Camera Snapshot */}
          <button
            type="button"
            onClick={handleSnapshotChart}
            title="Take Chart Snapshot (PNG)"
            className="hidden lg:flex w-8 h-8 rounded items-center justify-center text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] shrink-0"
          >
            <Camera className="w-[17px] h-[17px] stroke-[1.6]" />
          </button>

          {/* Chart Properties / Gridlines Settings */}
          <button
            type="button"
            onClick={() => {
              setIndicatorsModalTab('appearance');
              setIndicatorsModalOpen(true);
            }}
            title="Chart Appearance & Gridlines"
            aria-label="Chart Appearance & Gridlines"
            className="hidden sm:flex w-8 h-8 rounded items-center justify-center text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] shrink-0"
          >
            <Settings className="w-[17px] h-[17px] stroke-[1.6]" />
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}
            aria-label="Toggle Fullscreen"
            className="hidden md:flex w-7 h-7 rounded items-center justify-center text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] shrink-0"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 stroke-[1.6]" />
            ) : (
              <Maximize2 className="w-4 h-4 stroke-[1.6]" />
            )}
          </button>

          {/* Quick Theme Toggle */}
          <button
            type="button"
            onClick={() => setDarkMode((v) => !v)}
            title={darkMode ? 'Switch to Light Theme' : 'Switch to TradingView Dark Theme'}
            aria-label="Toggle Dark Theme"
            className="hidden sm:flex w-7 h-7 rounded items-center justify-center text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] shrink-0"
          >
            {darkMode ? (
              <Sun className="w-4 h-4 stroke-[1.6]" />
            ) : (
              <Moon className="w-4 h-4 stroke-[1.6]" />
            )}
          </button>

          {/* AI Copilot & 8-Agent Workflow Button */}
          <button
            type="button"
            onClick={() => toggleRightDrawer('ai_chat')}
            title={
              aiHealth.ok
                ? `AI Copilot & 8-Agent Workflow Online (${aiHealth.model || 'Gemini'})`
                : 'AI Copilot & 8-Agent Workflow'
            }
            aria-label="AI Strategy Dialogue"
            className={`h-7 px-2 rounded flex items-center gap-1.5 text-xs font-semibold transition-colors shrink-0 relative ${
              activeTab === 'workspace' && rightDrawer === 'ai_chat'
                ? 'bg-[#2962FF] text-white'
                : 'bg-[#2962FF]/12 text-[#2962FF] hover:bg-[#2962FF]/20'
            }`}
          >
            <BrainCircuit className="w-3.5 h-3.5 stroke-[1.8]" />
            <span className="hidden md:inline">AI Copilot</span>
            {aiHealth.checked && (
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  aiHealth.ok ? 'bg-[#089981]' : 'bg-[#F59E0B]'
                }`}
              />
            )}
          </button>

          {/* Quick Sign In / Sign Up / Trader Profile Pill (Custom UI — no Clerk badge) */}
          {!user ? (
            <div className="hidden xl:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSignIn('sign-in')}
                title="Sign in"
                className="h-8 px-2.5 rounded-full border border-[#E0E3EB] dark:border-[#363A45] text-[#2962FF] hover:bg-[#2962FF]/10 text-xs font-medium flex items-center gap-1 whitespace-nowrap transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in
              </button>
              <button
                type="button"
                onClick={() => handleSignIn('sign-up')}
                title="Sign up"
                className="h-8 px-2.5 rounded-full bg-[#2962FF] hover:bg-[#1E53E5] text-white text-xs font-medium flex items-center whitespace-nowrap transition-colors"
              >
                Sign up
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setOnboardingOpen(true)}
              title={user.email || 'Trader Profile'}
              className="hidden xl:flex h-8 pl-1.5 pr-2.5 rounded-full border border-[#E0E3EB] dark:border-[#363A45] text-[#131722] dark:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] text-xs font-medium items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <span className="w-5 h-5 rounded-full bg-[#2962FF] text-white text-[10px] font-semibold flex items-center justify-center uppercase">
                  {(traderProfile.preferredName || user.displayName || user.email || 'T')[0]}
                </span>
              )}
              {(traderProfile.preferredName || user.displayName || 'Trader').split(/\s+/)[0]}
            </button>
          )}

          {/* Trade Rounded Pill Button */}
          <button
            type="button"
            onClick={() => toggleRightDrawer('order')}
            className={`h-[28px] px-3 rounded-full border text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              rightDrawer === 'order'
                ? 'border-[#2962FF] bg-[#2962FF]/10 text-[#2962FF]'
                : 'border-[#E0E3EB] dark:border-[#363A45] text-[#131722] dark:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
            }`}
          >
            Trade
          </button>

          {/* Dark Pill Action Button */}
          <button
            type="button"
            onClick={() => setActiveTab((t) => (t === 'knowledge' ? 'workspace' : 'knowledge'))}
            className="h-[28px] px-3.5 rounded-full bg-[#131722] dark:bg-white text-white dark:text-[#131722] hover:opacity-90 text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-opacity cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 sm:hidden" />
            <span className="hidden sm:inline">
              {activeTab === 'knowledge' ? 'Chart' : 'Upload'}
            </span>
          </button>
        </div>
      </header>

      {/* Fixed-position Header Popovers (NEVER clipped by header or rendered behind chart) */}
      {headerPopover && (
        <div
          ref={headerPopoverRef}
          style={
            headerPopover.alignRight
              ? { top: headerPopover.top, right: headerPopover.left }
              : { top: headerPopover.top, left: headerPopover.left }
          }
          className="fixed z-[120] bg-white dark:bg-[#1E222D] border border-[#E0E3EB] dark:border-[#2A2E39] rounded-lg shadow-2xl py-1.5 text-xs"
        >
          {headerPopover.id === 'tv' && (
            <div className="w-60">
              <div className="px-3 py-1.5 border-b border-[#E0E3EB] dark:border-[#2A2E39] flex items-center justify-between">
                <span className="font-semibold text-[#131722] dark:text-white">
                  StratView Workspace
                </span>
                <button
                  type="button"
                  onClick={() => setDarkMode((v) => !v)}
                  className="p-1 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                  title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                >
                  {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                </button>
              </div>
              {(
                [
                  ['workspace', 'Supercharts Workspace', CandlestickChart],
                  ['knowledge', 'Knowledge Library (PDF/Book/YT)', BookOpen],
                  ['backtester', '2-Month Strategy Backtester', FlaskConical],
                  [
                    'coach',
                    pendingProposalsCount > 0 ? `AI Coach (${pendingProposalsCount})` : 'AI Coach & Agents',
                    BrainCircuit,
                  ],
                  ['ledger', `Trade Ledger (${trades.length})`, BarChart3],
                  ['settings', 'Trading & Session Settings', Settings],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setHeaderPopover(null);
                  }}
                  className={`w-full px-3 py-2 text-left flex items-center gap-2 transition-colors ${
                    activeTab === id
                      ? 'bg-[#2962FF]/10 text-[#2962FF] font-medium'
                      : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
              <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
              <button
                type="button"
                onClick={() => {
                  setOnboardingOpen(true);
                  setHeaderPopover(null);
                }}
                className="w-full px-3 py-2 text-left text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
              >
                <Settings className="w-3.5 h-3.5 text-[#2962FF]" />
                Trader Profile & Onboarding
              </button>
              {user ? (
                <div className="px-3 py-1.5 flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] text-[#787B86]">
                    {user.displayName || user.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      signOutUser();
                      setHeaderPopover(null);
                    }}
                    className="text-[#F23645] hover:underline flex items-center gap-1 shrink-0"
                  >
                    <LogOut className="w-3 h-3" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderPopover(null);
                    handleSignIn();
                  }}
                  className="w-full px-3 py-2 text-left text-[#2962FF] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 font-medium"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in / Sign up
                </button>
              )}
            </div>
          )}

          {headerPopover.id === 'tf' && (
            <div className="w-[min(352px,calc(100vw-16px))] p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#131722] dark:text-white">
                  Chart interval
                </span>
                <span className="text-[11px] text-[#787B86]">
                  Star intervals to pin on top bar
                </span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#787B86] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={tfSearchQuery}
                  onChange={(e) => setTfSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    const shortcut = parseTimeframeShortcut(tfSearchQuery);
                    if (shortcut) {
                      setActiveTab('workspace');
                      setTimeframe(shortcut);
                      setHeaderPopover(null);
                      return;
                    }
                    const q = tfSearchQuery.trim().toLowerCase();
                    if (!q) return;
                    const firstMatch = TIMEFRAME_GROUPS.flatMap((g) => g.items).find(
                      (item) =>
                        item.label.toLowerCase().includes(q) ||
                        item.short.toLowerCase().includes(q) ||
                        item.id.toLowerCase().includes(q),
                    );
                    if (firstMatch) {
                      setActiveTab('workspace');
                      setTimeframe(firstMatch.id);
                      setHeaderPopover(null);
                    }
                  }}
                  placeholder="Search or add: 5m, 2h, 1D"
                  className="w-full h-8 pl-8 pr-2.5 text-xs rounded-md border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-[#131722] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2962FF]"
                />
              </div>

              <div className="max-h-[360px] overflow-y-auto space-y-3 pr-0.5">
                {TIMEFRAME_GROUPS.map((group) => {
                  const q = tfSearchQuery.trim().toLowerCase();
                  const filteredItems = q
                    ? group.items.filter(
                        (item) =>
                          item.label.toLowerCase().includes(q) ||
                          item.short.toLowerCase().includes(q) ||
                          item.id.toLowerCase().includes(q),
                      )
                    : group.items;
                  if (filteredItems.length === 0) return null;

                  return (
                    <div key={group.label} className="space-y-1.5">
                      <div className="text-[10.5px] font-medium tracking-wider text-[#787B86] uppercase">
                        {group.label}
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {filteredItems.map((item) => {
                          const active = timeframe === item.id;
                          const isFav = favoriteTimeframes.includes(item.id);
                          const pillLabel =
                            item.id === '1d' ? '1D' : item.id === '1w' ? '1W' : item.short;

                          return (
                            <div
                              key={item.id}
                              className={`group relative h-8 rounded-md border transition-colors ${
                                active
                                  ? 'bg-[#2A2E39] dark:bg-white border-[#2A2E39] dark:border-white text-white dark:text-[#131722]'
                                  : 'bg-white dark:bg-[#131722] border-[#E0E3EB] dark:border-[#2A2E39] text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                              }`}
                            >
                              <button
                                type="button"
                                title={item.label}
                                onClick={() => {
                                  setActiveTab('workspace');
                                  setTimeframe(item.id);
                                  setHeaderPopover(null);
                                }}
                                className="w-full h-full flex items-center justify-center text-[12px] font-medium pr-2"
                              >
                                {pillLabel}
                              </button>
                              <button
                                type="button"
                                title={isFav ? 'Remove from top bar favorites' : 'Pin to top bar'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavoriteTimeframe(item.id);
                                }}
                                className={`absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full flex items-center justify-center bg-white dark:bg-[#1E222D] border border-[#E0E3EB] dark:border-[#363A45] shadow-sm transition-opacity ${
                                  isFav || active
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover:opacity-100'
                                }`}
                              >
                                <Star
                                  className={`w-2.5 h-2.5 ${
                                    isFav
                                      ? 'fill-[#F59E0B] text-[#F59E0B]'
                                      : 'text-[#787B86]'
                                  }`}
                                />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {headerPopover.id === 'style' && (
            <div className="w-48">
              {(
                [
                  ['candles', 'Candles'],
                  ['hollow_candles', 'Hollow Candles'],
                  ['heikin_ashi', 'Heikin Ashi'],
                  ['bars', 'Bars'],
                  ['line', 'Line'],
                  ['area', 'Area'],
                  ['baseline', 'Baseline'],
                ] as const
              ).map(([st, lbl]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setChartStyle(st);
                    setHeaderPopover(null);
                  }}
                  className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] ${
                    chartStyle === st
                      ? 'text-[#2962FF] font-semibold'
                      : 'text-[#131722] dark:text-[#D1D4DC]'
                  }`}
                >
                  <span>{lbl}</span>
                  {chartStyle === st && <Check className="w-3.5 h-3.5" />}
                </button>
              ))}
              <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
              <button
                type="button"
                onClick={() => {
                  setAppearance((prev) => ({ ...prev, logScale: !prev.logScale }));
                  setHeaderPopover(null);
                }}
                className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] ${
                  appearance.logScale
                    ? 'text-[#2962FF] font-semibold'
                    : 'text-[#131722] dark:text-[#D1D4DC]'
                }`}
              >
                <span>Logarithmic Scale</span>
                {appearance.logScale && <Check className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}

          {headerPopover.id === 'layout' && (
            <div className="w-36">
              {(
                [
                  ['1x1', 'Single (1x1)'],
                  ['2x1', 'Split (2x1)'],
                  ['2x2', 'Quad (2x2)'],
                ] as const
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setLayoutMode(m);
                    if (m === '1x1') setActivePaneIdx(0);
                    setHeaderPopover(null);
                  }}
                  className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] ${
                    layoutMode === m
                      ? 'text-[#2962FF] font-semibold'
                      : 'text-[#131722] dark:text-[#D1D4DC]'
                  }`}
                >
                  <span>{lbl}</span>
                  {layoutMode === m && <Check className="w-3.5 h-3.5" />}
                </button>
              ))}
            </div>
          )}

          {headerPopover.id === 'save' && (
            <div className="w-60">
              <button
                type="button"
                onClick={() => {
                  handleQuickSaveWorkspace();
                  setHeaderPopover(null);
                }}
                className="w-full px-3 py-2 text-left text-[#131722] dark:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 font-medium"
              >
                <Check className="w-3.5 h-3.5 text-[#089981]" />
                Save Workspace Layout
              </button>

              <div className="px-3 pt-2 pb-1 text-[10px] font-mono uppercase text-[#787B86]">
                Active Strategy
              </div>
              <div className="px-2.5 pb-2">
                <select
                  value={activeStrategyId}
                  onChange={(e) => {
                    if (e.target.value === '__upload__') {
                      setActiveTab('knowledge');
                    } else {
                      handleSwitchActiveStrategy(e.target.value);
                    }
                    setHeaderPopover(null);
                  }}
                  className="w-full h-8 px-2 text-xs rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                >
                  <option value="">No Strategy Loaded</option>
                  {strategies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  <option value="__upload__">+ Upload PDF / Video / Book...</option>
                </select>
              </div>

              <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />

              <div className="px-3 pt-1 pb-1 text-[10px] font-mono uppercase text-[#787B86]">
                Gridlines
              </div>
              <label className="w-full px-3 py-1 text-left text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between cursor-pointer">
                <span>Vertical Gridlines</span>
                <input
                  type="checkbox"
                  checked={appearance.showVertGrid ?? appearance.showGrid}
                  onChange={(e) => {
                    const vert = e.target.checked;
                    const horz = appearance.showHorzGrid ?? appearance.showGrid;
                    setAppearance((prev) => ({
                      ...prev,
                      showVertGrid: vert,
                      showGrid: vert || horz,
                    }));
                  }}
                />
              </label>
              <label className="w-full px-3 py-1 text-left text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between cursor-pointer">
                <span>Horizontal Gridlines</span>
                <input
                  type="checkbox"
                  checked={appearance.showHorzGrid ?? appearance.showGrid}
                  onChange={(e) => {
                    const horz = e.target.checked;
                    const vert = appearance.showVertGrid ?? appearance.showGrid;
                    setAppearance((prev) => ({
                      ...prev,
                      showHorzGrid: horz,
                      showGrid: vert || horz,
                    }));
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setIndicatorsModalTab('appearance');
                  setIndicatorsModalOpen(true);
                  setHeaderPopover(null);
                }}
                className="w-full px-3 py-1.5 text-left text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
              >
                <Settings className="w-3.5 h-3.5 text-[#787B86]" />
                Chart Appearance
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleFullscreen();
                  setHeaderPopover(null);
                }}
                className="w-full px-3 py-1.5 text-left text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5 text-[#787B86]" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 text-[#787B86]" />
                )}
                {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDarkMode((v) => !v);
                  setHeaderPopover(null);
                }}
                className="w-full px-3 py-1.5 text-left text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
              >
                {darkMode ? (
                  <Sun className="w-3.5 h-3.5 text-[#787B86]" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-[#787B86]" />
                )}
                {darkMode ? 'Light Theme' : 'Dark Theme'}
              </button>

              <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />

              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    signOutUser();
                    setHeaderPopover(null);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[#F23645] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out ({(traderProfile.preferredName || user.displayName || user.email || 'User').split(/\s+/)[0]})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderPopover(null);
                    handleSignIn();
                  }}
                  className="w-full px-3 py-2 text-left text-[#2962FF] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 font-medium"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in / Sign up
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {authError && (
        <div className="relative z-40 px-4 py-1.5 text-xs bg-[#F23645]/10 text-[#F23645] border-b border-[#F23645]/30 flex items-center justify-between gap-2">
          <span>{authError}</span>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            aria-label="Dismiss auth error"
            className="p-0.5 rounded hover:bg-[#F23645]/15 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {persistenceWarning && (
        <div className="relative z-40 px-4 py-2 text-xs bg-amber-500/10 text-amber-600 dark:text-amber-400 border-b border-amber-500/30 flex items-center justify-between gap-3">
          <div className="min-w-0 truncate">
            <span className="font-medium">Analysis saved locally — cloud sync incomplete.</span>{' '}
            <span className="opacity-80">
              Retry saves directly without rerunning AI analysis ({persistenceWarning.attemptCount} attempt{persistenceWarning.attemptCount === 1 ? '' : 's'}).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={retryingPersistence}
              onClick={handleRetryPersistence}
              className="px-2.5 py-1 text-xs font-medium bg-amber-500 text-white rounded hover:bg-amber-600 disabled:opacity-60 transition-colors shadow-sm"
            >
              {retryingPersistence ? 'Retrying…' : 'Retry saving'}
            </button>
            <button
              type="button"
              aria-label="Dismiss persistence warning"
              onClick={() => {
                if (user?.uid) clearPendingPersistenceDraft(user.uid);
                setPersistenceWarning(null);
              }}
              className="p-0.5 rounded hover:bg-amber-500/20"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Body (TradingView 4px structural workspace gutter between panels) */}
      <main className="flex-1 min-h-0 flex gap-[4px]">
        {/* Left Main Content Area (Supercharts Workspace or Sub-views) */}
        <div className="flex-1 min-w-0 flex flex-col">
          {activeTab === 'workspace' && (
            <div className="flex-1 min-h-0 flex gap-[4px]">
              {/* TradingView Left Drawing Toolbar (52px exact width with flyouts, favorite star, eye, lock, trash) */}
              <div className="hidden md:flex h-full shrink-0">
                <DrawingToolbar
                  activeTool={activeTool}
                  onSelectTool={setActiveTool}
                  magnetMode={magnetMode}
                  onChangeMagnetMode={setMagnetMode}
                  stayInDrawingMode={stayInDrawingMode}
                  onToggleStayInDrawingMode={() => setStayInDrawingMode((v) => !v)}
                  drawingsLocked={drawingsLocked}
                  onToggleLockDrawings={() => setDrawingsLocked((v) => !v)}
                  drawingsHidden={drawingsHidden}
                  onToggleHideDrawings={() => setDrawingsHidden((v) => !v)}
                  drawingsCount={activeSymbolDrawingsCount}
                  onClearDrawings={() => handleClearSymbolDrawings(activeSymbol)}
                  favoriteTools={favoriteTools}
                  onToggleFavoriteTool={(tool) =>
                    setFavoriteTools((prev) =>
                      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool],
                    )
                  }
                  showFavoritesToolbar={showFavoritesToolbar}
                  onToggleFavoritesToolbar={() => setShowFavoritesToolbar((v) => !v)}
                  darkMode={darkMode}
                />
              </div>

              {/* Center Chart Canvas + Interactive Replay Simulator */}
              <section className="relative flex-1 min-w-0 flex flex-col overflow-hidden">
                {/* Mobile Compact Drawing & Feature Strip (< md) */}
                <div className="md:hidden h-9 shrink-0 px-2 border-b border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#181C27] flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {(
                    [
                      ['cursor', Crosshair, 'Cursor'],
                      ['trendline', TrendingUp, 'Trend'],
                      ['horizontal', Minus, 'S/R'],
                      ['fib', Percent, 'Fib'],
                      ['ruler', Ruler, 'Measure'],
                      ['long_pos', TrendingUp, 'Long'],
                      ['short_pos', TrendingDown, 'Short'],
                    ] as Array<[DrawingToolType, typeof Crosshair, string]>
                  ).map(([toolId, Icon, label]) => (
                    <button
                      key={toolId}
                      type="button"
                      title={label}
                      onClick={() => setActiveTool(toolId)}
                      className={`h-7 px-2 rounded flex items-center gap-1 text-[11px] shrink-0 ${
                        activeTool === toolId
                          ? 'bg-[#2962FF] text-white'
                          : 'text-[#434651] dark:text-[#B2B5BE]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  ))}
                  <button
                    type="button"
                    title={`Magnet Mode: ${magnetMode}`}
                    onClick={() =>
                      setMagnetMode((m) => (m === 'off' ? 'weak' : m === 'weak' ? 'strong' : 'off'))
                    }
                    className={`h-7 px-2 rounded shrink-0 ${
                      magnetMode !== 'off' ? 'bg-[#2962FF]/15 text-[#2962FF]' : 'text-[#787B86]'
                    }`}
                  >
                    <Magnet className="w-3.5 h-3.5" />
                  </button>
                  <span className="h-4 border-l border-[#E0E3EB] dark:border-[#2A2E39] mx-0.5 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setActiveTab('backtester')}
                    className="h-7 px-2 rounded text-[11px] font-medium text-[#2962FF] whitespace-nowrap shrink-0"
                  >
                    Backtest
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('knowledge')}
                    className="h-7 px-2 rounded text-[11px] font-medium text-[#131722] dark:text-[#D1D4DC] whitespace-nowrap shrink-0"
                  >
                    PDF / YT
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('coach')}
                    className="h-7 px-2 rounded text-[11px] font-medium text-[#131722] dark:text-[#D1D4DC] whitespace-nowrap shrink-0"
                  >
                    AI Coach
                  </button>
                </div>
                <div
                  className={`flex-1 min-h-0 grid gap-px bg-[#E0E3EB] dark:bg-[#2A2E39] ${
                    layoutMode === '1x1'
                      ? 'grid-cols-1 grid-rows-1'
                      : layoutMode === '2x1'
                        ? 'grid-cols-2 grid-rows-1'
                        : 'grid-cols-2 grid-rows-2'
                  }`}
                >
                  {visiblePaneSpecs.map((pane, idx) => {
                    const isFocused = idx === activePaneIdx;
                    const fullPaneBars = barsByKey[`${pane.symbol}:${pane.timeframe}`] ?? [];
                    const isReplayPane = pane.symbol === activeSymbol && replayMode === 'playing' && replayTime !== null;
                    const displayedBars = (() => {
                      if (isReplayPane) {
                        const sliced = fullPaneBars.filter((b) => b.time <= replayTime);
                        if (sliced.length === 0) return fullPaneBars.slice(0, 1);
                        return sliced;
                      }
                      return fullPaneBars;
                    })();
                    const paneMeta = symbolMap.get(pane.symbol);

                    return (
                      <div
                        key={pane.id}
                        onClick={() => setActivePaneIdx(idx)}
                        className={`relative bg-white dark:bg-[#131722] min-h-0 flex flex-col ${
                          layoutMode !== '1x1' && isFocused ? 'ring-1 ring-inset ring-[#2962FF]' : ''
                        }`}
                      >
                        {loadingChart && fullPaneBars.length === 0 ? (
                          <div className="flex-1 flex items-center justify-center text-xs font-mono text-[#787B86]">
                            Loading historical data for {pane.symbol}...
                          </div>
                        ) : (
                          <TradingViewChart
                            onRegisterChartApi={
                              isFocused
                                ? (api) => {
                                    chartApiRef.current = api;
                                  }
                                : undefined
                            }
                            symbol={pane.symbol}
                            symbolDescription={paneMeta?.description || pane.symbol}
                            exchange={paneMeta?.exchange}
                            symbolMarket={paneMeta?.market}
                            symbolInstrumentType={paneMeta?.type}
                            pricescale={paneMeta?.pricescale}
                            brokers={brokersCatalog}
                            selectedBrokerId={selectedBrokerId}
                            userRegion={resolvedUserRegion.region}
                            userRegionLabel={resolvedUserRegion.label}
                            onSelectBrokerFeed={(brokerSym, brokerId) => {
                              handleSelectSymbolWithBroker(brokerSym, brokerId);
                            }}
                            onConnectBroker={(brokerSym, brokerId) => {
                              handleConnectBrokerForSymbol(brokerSym, brokerId);
                            }}
                            onOpenTradingPanel={() => {
                              setBottomDockTab('trading');
                              setBottomDockOpen(true);
                            }}
                            timeframe={pane.timeframe}
                            bars={displayedBars}
                            htfBars={(() => {
                              const paneHierarchy = resolveTraderTimeframeHierarchy(
                                activeStrategy,
                                pane.timeframe,
                              );
                              const biasTf = paneHierarchy.biasTimeframe;
                              let rawHtf: OHLCVBar[] = [];
                              if (biasTf && biasTf !== pane.timeframe) {
                                const resolved = barsByKey[`${pane.symbol}:${biasTf}`];
                                if (resolved && resolved.length > 0) rawHtf = resolved;
                              }
                              if (
                                rawHtf.length === 0 &&
                                !['1d', '1w', '1M', '3M', '6M', '12M'].includes(pane.timeframe)
                              ) {
                                rawHtf = barsByKey[`${pane.symbol}:1d`] ?? [];
                              }
                              if (isReplayPane && rawHtf.length > 0) {
                                return rawHtf.filter((b) => b.time <= replayTime);
                              }
                              return rawHtf;
                            })()}
                            marketStatus={
                              paneMeta ? sessionStatus?.marketHours?.[paneMeta.market] : undefined
                            }
                            dataProvenance={
                              provenanceByKey[`${pane.symbol}:${pane.timeframe}`] ?? null
                            }
                            onToggleLogScale={() =>
                              setAppearance((prev) => ({ ...prev, logScale: !prev.logScale }))
                            }
                            onUpdateAppearance={(patch) =>
                              setAppearance((prev) => ({ ...prev, ...patch }))
                            }
                            onChangeTimezone={(tz) => {
                              writeManualTimezoneFlag(true);
                              setSettings((prev) => ({ ...prev, timezone: tz, region: tz }));
                            }}
                            onToggleTheme={() => setDarkMode((v) => !v)}
                            onCreateAlertAtPrice={(price) => {
                              void handleCreateAlert({
                                symbol: pane.symbol,
                                condition:
                                  price >= (currentPrices[pane.symbol] ?? price)
                                    ? 'crossing_up'
                                    : 'crossing_down',
                                targetValue: price,
                                note: `Chart alert @ ${price}`,
                                status: 'ACTIVE',
                              });
                              setRightDrawer('alerts');
                            }}
                            onLoadMoreHistory={(beforeTime) => {
                              void handleLoadMoreHistory(pane.symbol, pane.timeframe, beforeTime);
                            }}
                            loadingMoreHistory={Boolean(
                              loadingMoreByKey[`${pane.symbol}:${pane.timeframe}`],
                            )}
                            hasMoreHistory={Boolean(
                              provenanceByKey[`${pane.symbol}:${pane.timeframe}`]?.hasMoreHistory,
                            )}
                            onRequestRangeTimeframe={(targetTf, targetDaysBack, targetDateSec) => {
                              setPanes((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, timeframe: targetTf } : p)),
                              );
                              setPendingRangeZoom({
                                nonce: Date.now(),
                                daysBack: targetDaysBack,
                                targetDateSec,
                              });
                            }}
                            pendingRangeZoom={isFocused ? pendingRangeZoom : null}
                            onClearPendingRangeZoom={() => setPendingRangeZoom(null)}
                            activeIndicators={isFocused ? indicators : []}
                            onToggleIndicator={handleToggleIndicator}
                            onRemoveIndicator={(id) =>
                              setIndicators((prev) => prev.filter((ind) => ind.id !== id))
                            }
                            onOpenIndicatorsModal={() => {
                              setIndicatorsModalTab('studies');
                              setIndicatorsModalOpen(true);
                            }}
                            onOpenIndicatorSettings={(id) => setEditingIndicatorId(id)}
                            favoriteTools={favoriteTools}
                            showFavoritesToolbar={showFavoritesToolbar}
                            overlays={isFocused ? overlays : null}
                            customStudies={isFocused ? customStudies : []}
                            activeStrategy={isFocused ? activeStrategy : null}
                            trades={trades}
                            backtestTrades={(() => {
                              if (!isFocused || !overlayBacktestOnChart || replayMode !== 'idle' || !latestBacktest) {
                                return [];
                              }
                              return doesBacktestOverlayMatchPane(
                                latestBacktest,
                                { symbol: pane.symbol, timeframe: pane.timeframe },
                                activeStrategy,
                                fullPaneBars,
                              )
                                ? latestBacktest.trades
                                : [];
                            })()}
                            backtestResult={(() => {
                              if (!isFocused || !overlayBacktestOnChart || replayMode !== 'idle' || !latestBacktest) {
                                return null;
                              }
                              return doesBacktestOverlayMatchPane(
                                latestBacktest,
                                { symbol: pane.symbol, timeframe: pane.timeframe },
                                activeStrategy,
                                fullPaneBars,
                              )
                                ? latestBacktest
                                : null;
                            })()}
                            backtestLifecycle={isFocused ? backtestLifecycle : 'idle'}
                            backtestStatusMessage={isFocused ? backtestStatusMessage : null}
                            backtestError={isFocused ? backtestError : null}
                            onRetryBacktest={
                              isFocused
                                ? () => {
                                    inFlightBacktestFpRef.current = '';
                                    setBacktestRetryNonce((n) => n + 1);
                                  }
                                : undefined
                            }
                            onDismissBacktestOverlay={() => setOverlayBacktestOnChart(false)}
                            replayTrades={
                              pane.symbol === activeSymbol && replayMode === 'playing' ? replayTrades : []
                            }
                            replaySelecting={isFocused && replayMode === 'selecting'}
                            replayActive={pane.symbol === activeSymbol && replayMode === 'playing'}
                            onSelectReplayStartTime={
                              isFocused ? handleSelectReplayStartTime : undefined
                            }
                            forexFactoryEvents={
                              forexFactoryBySymbol[pane.symbol] ?? baseHistoricalHighImpactNews
                            }
                            showEconomicNews={showEconomicNews}
                            onToggleEconomicNews={() => setShowEconomicNews((v) => !v)}
                            timezone={settings.timezone}
                            activeSessions={settings.activeSessions}
                            appearance={appearance}
                            chartStyle={chartStyle}
                            darkMode={darkMode}
                            chartMode={chartMode}
                            focusTimestamp={isFocused ? focusTimestamp : null}
                            onClearFocusTimestamp={isFocused ? () => setFocusTimestamp(null) : undefined}
                            activeTool={isFocused ? activeTool : 'cursor'}
                            onSelectTool={isFocused ? setActiveTool : undefined}
                            drawings={drawings}
                            onAddDrawing={handleAddDrawing}
                            onUpdateDrawing={handleUpdateDrawing}
                            onDeleteDrawing={handleDeleteDrawing}
                            onClearDrawings={() => handleClearSymbolDrawings(pane.symbol)}
                            onOpenSettingsModal={() => {
                              setIndicatorsModalTab('appearance');
                              setIndicatorsModalOpen(true);
                            }}
                            onQuickOrder={(side, clickedPrice) => {
                              setActiveTab('workspace');
                              const isPaneReplay = pane.symbol === activeSymbol && replayMode === 'playing';
                              const livePx = isPaneReplay
                                ? (currentReplayBar?.close ?? fullPaneBars[fullPaneBars.length - 1]?.close ?? 0)
                                : (currentPrices[pane.symbol] ?? fullPaneBars[fullPaneBars.length - 1]?.close ?? 0);
                              if (!livePx || livePx <= 0) {
                                setRightDrawer('order');
                                return;
                              }
                              const dec = paneMeta?.pricescale
                                ? Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, paneMeta.pricescale)))))
                                : pane.symbol.startsWith('FX_IDC:')
                                  ? pane.symbol.includes('JPY')
                                    ? 3
                                    : 5
                                  : 2;
                              const minMv = Math.pow(10, -dec);
                              const entryPx =
                                typeof clickedPrice === 'number' && clickedPrice > 0
                                  ? Number(clickedPrice.toFixed(dec))
                                  : livePx;
                              const orderType: OrderType =
                                typeof clickedPrice === 'number' && clickedPrice > 0
                                  ? inferOrderTypeFromPrice(side, entryPx, livePx, minMv)
                                  : 'MARKET';
                              const atr = Math.max(
                                (pane.symbol === activeSymbol ? marketAnalysis?.atr14 : 0) || livePx * 0.004,
                                minMv * 15,
                              );
                              const targetRr = Math.max(1, traderProfile.targetRr || 2);
                              const slDist = atr * 1.5;
                              const tpDist = slDist * targetRr;
                              const sl = Number((side === 'LONG' ? entryPx - slDist : entryPx + slDist).toFixed(dec));
                              const tp = Number((side === 'LONG' ? entryPx + tpDist : entryPx - tpDist).toFixed(dec));
                              const riskPct = settings.riskPerTradePct || traderProfile.riskPerTradePct || 1;

                              if (isPaneReplay) {
                                handlePlaceReplayOrder({
                                  side,
                                  orderType,
                                  entryPrice: entryPx,
                                  stopLoss: sl,
                                  takeProfit: tp,
                                  riskPct,
                                });
                              } else {
                                void handlePlacePaperOrder({
                                  symbol: pane.symbol,
                                  side,
                                  orderType,
                                  entryPrice: entryPx,
                                  stopLoss: sl,
                                  takeProfit: tp,
                                  riskPct,
                                  note: `Instant ${side} ${orderType} order from chart.`,
                                }).catch((err) => {
                                  showPositionToast(
                                    err instanceof Error ? err.message : 'Order blocked by risk rules.',
                                  );
                                  setRightDrawer('order');
                                  setAiOrderPreview({
                                    side,
                                    stopLoss: sl.toFixed(dec),
                                    takeProfit: tp.toFixed(dec),
                                    riskPct,
                                    actionLabel: `Quick ${side === 'LONG' ? 'Buy' : 'Sell'} Order`,
                                    focusedControl: side === 'LONG' ? 'buy_btn' : 'sell_btn',
                                  });
                                });
                              }
                            }}
                            pendingOrders={pendingOrders}
                            accountBalance={
                              pane.symbol === activeSymbol && replayMode === 'playing'
                                ? replayEquity
                                : traderProfile.fictionalCapital || 200
                            }
                            livePrice={
                              pane.symbol === activeSymbol && replayMode === 'playing'
                                ? (currentReplayBar?.close ?? fullPaneBars[fullPaneBars.length - 1]?.close)
                                : (currentPrices[pane.symbol] ?? fullPaneBars[fullPaneBars.length - 1]?.close)
                            }
                            onClosePosition={handleCloseChartPosition}
                            onReversePosition={handleReverseChartPosition}
                            onModifyPositionBracket={handleModifyChartPositionBracket}
                            onModifyPendingOrder={handleModifyPendingOrder}
                            onCancelPendingOrder={handleCancelPendingOrder}
                            onCreateOrderFromPosition={handleCreateOrderFromPositionDrawing}
                            magnetEnabled={magnetMode !== 'off'}
                            magnetMode={magnetMode}
                            stayInDrawingMode={stayInDrawingMode}
                            drawingsLocked={drawingsLocked}
                            onToggleLockDrawings={() => setDrawingsLocked((v) => !v)}
                            drawingsHidden={drawingsHidden}
                            externalSelectedDrawingId={isFocused ? selectedDrawingId : null}
                            onSelectedDrawingChange={isFocused ? setSelectedDrawingId : undefined}
                            openSettingsDrawingId={isFocused ? openSettingsDrawingId : null}
                            onClearOpenSettingsDrawingId={
                              isFocused ? () => setOpenSettingsDrawingId(null) : undefined
                            }
                            compact={layoutMode !== '1x1'}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Interactive Multi-Timeframe Bar Replay Bar (No inline Buy/Sell buttons) */}
                <ReplaySimulatorBar
                  mode={replayMode}
                  isPlaying={replayPlaying}
                  speed={replaySpeed}
                  currentBar={currentReplayBar}
                  currentIndex={replayIndex}
                  totalBars={activeBars.length}
                  replayTrades={replayTrades}
                  replayEquity={replayEquity}
                  startingCapital={replayStartingCapital}
                  timeframeLabel={timeframe}
                  activeTimeframe={timeframe}
                  activeStrategyName={activeStrategy?.name ?? null}
                  trailingStop={trailingStopConfig}
                  autoTradeEnabled={autoTradeEnabled}
                  loadingPreset={replayPresetLoading}
                  presetNotice={replayPresetNotice}
                  onChangeStartingCapital={(amt) => {
                    setReplayStartingCapital(amt);
                    setReplayEquity(amt);
                  }}
                  onChangeTimeframe={(tf) => setTimeframe(tf)}
                  onChangeTrailingStop={setTrailingStopConfig}
                  onToggleAutoTrade={handleToggleAutoTradeSession}
                  onJumpPreset={handleJumpReplayPreset}
                  onStartFromDateAndTimeframe={handleStartReplayFromDateAndTf}
                  onRunDeepDive={handleRunDeepDive}
                  onScrubIndex={(idx) => {
                    setReplayPlaying(false);
                    const targetBar = activeBars[Math.max(0, Math.min(activeBars.length - 1, idx))];
                    if (targetBar) setReplayTime(targetBar.time);
                  }}
                  onTogglePlay={() => setReplayPlaying((p) => !p)}
                  onStepForward={handleStepForwardReplay}
                  onChangeSpeed={setReplaySpeed}
                  onCloseOpenReplayTrade={handleCloseOpenReplayTrade}
                  onResetReplay={() => {
                    stopLiveAiReplay();
                    setReplayPresetNotice(null);
                    setReplayMode('selecting');
                    setReplayTime(null);
                    setReplayTrades([]);
                    setPendingOrders((prev) => prev.filter((o) => o.mode !== 'replay'));
                    setReplayEquity(replayStartingCapital);
                  }}
                  onFinishReplay={() => {
                    aiReplayTokenRef.current += 1;
                    setReplayPresetNotice(null);
                    handleFinishReplay();
                  }}
                  onExitReplay={() => {
                    stopLiveAiReplay();
                    setReplayPresetNotice(null);
                  }}
                  onOpenTradePanel={() => {
                    setRightDrawer('order');
                  }}
                  aiStatusText={aiReplayStatus}
                  newsAlertBanner={aiNewsAlertBanner}
                  aiFocusedControl={
                    aiFocusedControl === 'period_selector' || aiFocusedControl === 'step_btn'
                      ? aiFocusedControl
                      : null
                  }
                  onStopAiReplay={stopLiveAiReplay}
                />

                {/* Collapsible Bottom Dock — sleek TradingView tab strip when collapsed, full drawer when expanded */}
                {bottomDockOpen ? (
                  <BottomTradingDock
                    isOpen={bottomDockOpen}
                    activeTab={bottomDockTab}
                    activeSymbol={activeSymbol}
                    timeframe={timeframe}
                    activeStrategy={activeStrategy}
                    latestBacktest={latestBacktest}
                    backtestHistory={backtestHistory}
                    overlayBacktestOnChart={overlayBacktestOnChart}
                    onSelectHistoricalBacktest={handleSelectHistoricalBacktest}
                    onToggleBacktestOverlay={(show, bt) => {
                      if (bt) setLatestBacktest(bt);
                      setOverlayBacktestOnChart(show);
                    }}
                    onDeleteHistoricalBacktest={handleDeleteHistoricalBacktest}
                    selectedBrokerId={selectedBrokerId}
                    onSelectBroker={setSelectedBrokerId}
                    brokers={brokersCatalog}
                    onBrokersUpdated={setBrokersCatalog}
                    activeSymbolMeta={symbolMap.get(activeSymbol) ?? null}
                    userRegion={resolvedUserRegion.region}
                    userRegionLabel={resolvedUserRegion.label}
                    requestedBrokerConnect={requestedBrokerConnect}
                    onClearRequestedBrokerConnect={() => setRequestedBrokerConnect(null)}
                    trades={trades}
                    pendingOrders={pendingOrders.filter((o) => o.mode === 'live')}
                    startingCapital={traderProfile.fictionalCapital || 200}
                    currentPrices={currentPrices}
                    allowedMarkets={settings.allowedMarkets}
                    onToggleOpen={() => setBottomDockOpen((v) => !v)}
                    onChangeTab={setBottomDockTab}
                    onSelectSymbol={(sym) => {
                      setActiveSymbol(sym);
                      setOverlayBacktestOnChart(false);
                    }}
                    onCompilePineStrategy={handleCompilePineStrategy}
                    onUpdateStrategyPineMeta={handleUpdateStrategyPineMeta}
                    onOpenFullBacktester={(preset) => {
                      if (preset) setBacktesterInitialPreset(preset);
                      setActiveTab('backtester');
                    }}
                    onInspectBacktestTrade={(sym, tf, ts, bt) => {
                      setLatestBacktest(bt);
                      setActiveSymbol(sym);
                      setTimeframe(tf);
                      setOverlayBacktestOnChart(true);
                      setFocusTimestamp(ts);
                      setActiveTab('workspace');
                    }}
                    externalTesterSubTab={externalTesterSubTab}
                    onCloseTrade={handleCloseTrade}
                    onCancelPendingOrder={handleCancelPendingOrder}
                    externalPineDraft={externalPineDraft}
                  />
                ) : (
                  <div className="h-[30px] px-2.5 border-t border-[#EBEBEB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] flex items-center justify-between gap-2 text-[12px] shrink-0 select-none">
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {(
                        [
                          ['screener', 'Screener'],
                          ['pine', 'Pine Editor'],
                          ['tester', 'Strategy Tester'],
                          ['trading', 'Trading Panel'],
                        ] as const
                      ).map(([tabId, label]) => (
                        <button
                          key={tabId}
                          type="button"
                          onClick={() => {
                            setBottomDockTab(tabId);
                            setBottomDockOpen(true);
                          }}
                          className="px-2.5 py-0.5 rounded-[4px] text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] font-medium whitespace-nowrap transition-colors cursor-pointer"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* TradingView Right Watchlist / Drawer Panel (300px exact desktop width matching live TradingView) */}
              {rightDrawer !== 'none' && (
                <div className="fixed inset-x-0 top-[42px] bottom-0 z-50 md:static md:inset-auto md:z-auto md:w-[300px] lg:w-[310px] shrink-0 h-[calc(100dvh-42px)] md:h-full overflow-hidden bg-white dark:bg-[#131722] md:shadow-none shadow-2xl">
                  {(rightDrawer === 'watchlist' ||
                    rightDrawer === 'alerts' ||
                    rightDrawer === 'order') && (
                    <WatchlistAlertsDock
                      initialTab={rightDrawer}
                      watchlists={allowedWatchlists}
                      activeWatchlistId={activeWatchlistId}
                      allSymbols={allowedSymbols}
                      activeSymbol={activeSymbol}
                      currentPrices={currentPrices}
                      quotes={quotesBySymbol}
                      sessionStatus={sessionStatus}
                      alerts={alerts}
                      marketAnalysis={marketAnalysis}
                      settings={settings}
                      tradesTodayCount={tradesTodayCount}
                      onSelectWatchlist={setActiveWatchlistId}
                      onSelectSymbol={(sym) => {
                        setActiveSymbol(sym);
                        setOverlayBacktestOnChart(false);
                      }}
                      onCreateWatchlist={handleCreateWatchlist}
                      onRenameWatchlist={handleRenameWatchlist}
                      onDeleteWatchlist={handleDeleteWatchlist}
                      onToggleFlagSymbol={(wlId, sym) =>
                        handleMutateWatchlist(wlId, (wl) => ({
                          ...wl,
                          flaggedSymbols: wl.flaggedSymbols.includes(sym)
                            ? wl.flaggedSymbols.filter((s) => s !== sym)
                            : [...wl.flaggedSymbols, sym],
                        }))
                      }
                      onRemoveSymbolFromWatchlist={(wlId, sym) =>
                        handleMutateWatchlist(wlId, (wl) => ({
                          ...wl,
                          symbols: wl.symbols.filter((s) => s !== sym),
                          flaggedSymbols: wl.flaggedSymbols.filter((s) => s !== sym),
                        }))
                      }
                      onReorderWatchlistSymbols={(wlId, nextSymbols) =>
                        handleMutateWatchlist(wlId, (wl) => ({
                          ...wl,
                          symbols: nextSymbols,
                        }))
                      }
                      onOpenSymbolSearch={() => setSymbolSearchOpen(true)}
                      onCreateAlert={handleCreateAlert}
                      onToggleAlertStatus={handleToggleAlertStatus}
                      onDeleteAlert={handleDeleteAlert}
                      onPlacePaperOrder={handlePlacePaperOrder}
                      replayActive={replayMode === 'playing'}
                      replayPrice={currentReplayBar?.close ?? null}
                      replayEquity={replayEquity}
                      fictionalCapital={traderProfile.fictionalCapital}
                      openReplayTrade={openReplayTrade}
                      pendingOrders={pendingOrders}
                      onCancelPendingOrder={handleCancelPendingOrder}
                      onPlaceReplayOrder={handlePlaceReplayOrder}
                      onCloseReplayTrade={handleCloseOpenReplayTrade}
                      aiOrderPreview={aiOrderPreview}
                      onClose={() => setRightDrawer('none')}
                    />
                  )}

                  {rightDrawer === 'ai_chat' && (
                    <AiChatPanel
                      messages={messages}
                      activeSymbol={activeSymbol}
                      activeStrategy={activeStrategy}
                      marketAnalysis={marketAnalysis}
                      sessionStatus={sessionStatus}
                      settings={settings}
                      tradesTodayCount={tradesTodayCount}
                      traderName={traderProfile.preferredName || user?.displayName || ''}
                      onSendMessage={handleSendChatMessage}
                      onOpenKnowledgeBase={() => setActiveTab('knowledge')}
                      onQuickUploadFile={handleQuickFileInChat}
                      onQuickUploadYouTube={handleQuickYouTubeInChat}
                      onDevelopDocument={(instruction) =>
                        handleDevelopDocument(undefined, instruction, { postToChat: true })
                      }
                      onViewBacktestOnChart={(sym, tf) => {
                        setActiveSymbol(sym);
                        setTimeframe(tf);
                        setOverlayBacktestOnChart(true);
                        if (latestBacktest?.trades.length) {
                          setFocusTimestamp(latestBacktest.trades[latestBacktest.trades.length - 1].entryTime);
                        }
                        setActiveTab('workspace');
                      }}
                      onViewExecutionLog={() => {
                        setActiveTab('workspace');
                        setBottomDockTab('tester');
                        setBottomDockOpen(true);
                        setExternalTesterSubTab({ tab: 'log', nonce: Date.now() });
                      }}
                      onWatchLiveReplay={() => {
                        void startLiveAiReplay({
                          symbol: latestBacktest?.symbol || activeSymbol,
                          timeframe: latestBacktest?.timeframe || timeframe,
                          startDate: latestBacktest?.windowStart,
                          endDate: latestBacktest?.windowEnd,
                          initialCapital:
                            latestBacktest?.configUsed?.initialCapital ?? latestBacktest?.initialCapital,
                          plannedTrades: latestBacktest?.trades,
                        });
                      }}
                      onResumeWorkflow={handleResumeWorkflowRun}
                      onCancelWorkflow={handleCancelWorkflowRun}
                      onRunDeepDive={handleRunDeepDive}
                      autoTradeEnabled={autoTradeEnabled}
                      onToggleAutoTrade={handleToggleAutoTradeSession}
                      onClose={() => setRightDrawer('none')}
                    />
                  )}

                  {rightDrawer === 'objects' && (
                    <aside className="h-full flex flex-col border-l border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D]">
                      <div className="px-3.5 py-2.5 border-b border-[#E0E3EB] dark:border-[#2A2E39] flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#131722] dark:text-white flex items-center gap-2">
                          <Layers className="w-4 h-4 text-[#2962FF]" />
                          Object Tree & Active Strategy
                        </span>
                        <button
                          type="button"
                          onClick={() => setRightDrawer('none')}
                          className="p-1 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
                        <div className="space-y-2">
                          <div className="text-[11px] font-mono uppercase text-[#787B86]">
                            Active Uploaded Strategy
                          </div>
                          {activeStrategy ? (
                            <div className="p-2.5 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] space-y-1">
                              <div className="font-semibold text-[#131722] dark:text-white">
                                {activeStrategy.name}
                              </div>
                              <div className="text-[11px] text-[#787B86]">
                                Source: {activeStrategy.sourceLabel}
                              </div>
                              <div className="flex items-center justify-between pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleSwitchActiveStrategy('')}
                                  className="text-[11px] text-[#F23645] hover:underline"
                                >
                                  Unload from chart
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('backtester')}
                                  className="text-[11px] text-[#2962FF] hover:underline"
                                >
                                  2M Backtest →
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="p-2.5 rounded border border-dashed border-[#E0E3EB] dark:border-[#2A2E39] text-[#787B86] space-y-2">
                              <p>No strategy loaded on chart. Upload your PDF, book, or YouTube video.</p>
                              <button
                                type="button"
                                onClick={() => setActiveTab('knowledge')}
                                className="text-[#2962FF] font-medium hover:underline"
                              >
                                Open Knowledge Library →
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-mono uppercase text-[#787B86]">
                            <span>Indicators ({indicators.length})</span>
                            <button
                              type="button"
                              onClick={() => {
                                setIndicatorsModalTab('studies');
                                setIndicatorsModalOpen(true);
                              }}
                              className="text-[#2962FF] hover:underline normal-case font-sans"
                            >
                              + Add
                            </button>
                          </div>
                          {indicators.length === 0 ? (
                            <div className="text-[#787B86] text-[11px]">No overlays added.</div>
                          ) : (
                            <div className="divide-y divide-[#E0E3EB] dark:divide-[#2A2E39] border border-[#E0E3EB] dark:border-[#2A2E39] rounded">
                              {indicators.map((ind) => (
                                <div key={ind.id} className="px-2.5 py-1.5 flex items-center justify-between">
                                  <span className="font-mono">{ind.label}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setIndicators((prev) => prev.filter((item) => item.id !== ind.id))
                                    }
                                    className="text-[#787B86] hover:text-[#F23645]"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-mono uppercase text-[#787B86]">
                            <span>Drawings on {symbolShortName} ({activeSymbolDrawingsCount})</span>
                            {activeSymbolDrawingsCount > 0 && (
                              <button
                                type="button"
                                onClick={() => handleClearSymbolDrawings(activeSymbol)}
                                className="text-[10.5px] normal-case font-sans text-[#F23645] hover:underline cursor-pointer"
                              >
                                Clear all
                              </button>
                            )}
                          </div>
                          {activeSymbolDrawingsCount === 0 ? (
                            <div className="text-[#787B86] text-[11px]">No drawings on this symbol.</div>
                          ) : (
                            <div className="divide-y divide-[#E0E3EB] dark:divide-[#2A2E39] border border-[#E0E3EB] dark:border-[#2A2E39] rounded">
                              {drawings
                                .filter((d) => d.symbol === activeSymbol)
                                .map((d) => {
                                  const isSel = selectedDrawingId === d.id;
                                  return (
                                    <div
                                      key={d.id}
                                      onClick={() => {
                                        setActiveTool('cursor');
                                        setSelectedDrawingId(d.id);
                                      }}
                                      className={`px-2 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                                        isSel
                                          ? 'bg-[#2962FF]/12 text-[#2962FF]'
                                          : 'hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]/60'
                                      } ${d.hidden ? 'opacity-50' : ''}`}
                                    >
                                      <div className="min-w-0 flex items-center gap-1.5">
                                        <span
                                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                                          style={{ backgroundColor: d.color }}
                                        />
                                        <span className="font-mono uppercase text-[10.5px] truncate">
                                          {d.tool.replace(/_/g, ' ')}
                                          {d.text ? ` · ${d.text}` : ` @ ${d.p1.price}`}
                                        </span>
                                      </div>
                                      <div
                                        className="flex items-center gap-0.5 shrink-0"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleUpdateDrawing({ ...d, hidden: !d.hidden })
                                          }
                                          title={d.hidden ? 'Show drawing' : 'Hide drawing'}
                                          className="p-1 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white cursor-pointer"
                                        >
                                          {d.hidden ? (
                                            <EyeOff className="w-3 h-3" />
                                          ) : (
                                            <Eye className="w-3 h-3" />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleUpdateDrawing({ ...d, locked: !d.locked })
                                          }
                                          title={d.locked ? 'Unlock drawing' : 'Lock drawing'}
                                          className={`p-1 rounded cursor-pointer ${
                                            d.locked
                                              ? 'text-[#2962FF]'
                                              : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white'
                                          }`}
                                        >
                                          {d.locked ? (
                                            <Lock className="w-3 h-3" />
                                          ) : (
                                            <Unlock className="w-3 h-3" />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveTool('cursor');
                                            setSelectedDrawingId(d.id);
                                            setOpenSettingsDrawingId(d.id);
                                          }}
                                          title="Drawing settings"
                                          className="p-1 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white cursor-pointer"
                                        >
                                          <Settings className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteDrawing(d.id)}
                                          title="Delete drawing"
                                          className="p-1 rounded text-[#787B86] hover:text-[#F23645] cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          )}
                        </div>
                      </div>
                    </aside>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'knowledge' && (
            <KnowledgeBaseView
              documents={documents}
              strategies={strategies}
              activeStrategyId={activeStrategyId}
              activeSymbol={activeSymbol}
              onAnalyzeSource={handleAnalyzeKnowledgeSource}
              onDevelopDocument={(docId, instruction) => handleDevelopDocument(docId, instruction)}
              onSelectStrategy={(id) => {
                handleSwitchActiveStrategy(id);
                setActiveTab('workspace');
              }}
              onSendToBacktest={(id) => {
                handleSwitchActiveStrategy(id);
                setActiveTab('backtester');
              }}
              onApproveStrategySpec={async (id) => {
                const target = strategies.find((s) => s.id === id);
                if (!target?.compilerSpec) return;
                const version = Math.max(1, target.strategyVersion ?? 1);
                const updatedSpec: CompiledStrategySpec = {
                  ...target.compilerSpec,
                  learning_stage: '03_IMPLEMENTED',
                  implementation_spec: target.compilerSpec.implementation_spec
                    ? {
                        ...target.compilerSpec.implementation_spec,
                        approval_status: 'APPROVED',
                      }
                    : undefined,
                };
                setStrategies((prev) =>
                  prev.map((s) =>
                    s.id === id
                      ? {
                          ...s,
                          approvalStatus: 'APPROVED',
                          latestApprovedVersion: version,
                          compilerSpec: updatedSpec,
                          updatedAt: new Date().toISOString(),
                        }
                      : s,
                  ),
                );
                if (user?.uid) {
                  await approveStrategyVersionInFirestore(
                    user.uid,
                    { ...target, compilerSpec: updatedSpec },
                    `Trader approved strategy v${version}`,
                  );
                } else {
                  writeStrategyPineMeta([target.id, `name:${target.name}`], { compilerSpec: updatedSpec });
                }
              }}
              onAddSpecRevisionNote={async (id, note) => {
                const target = strategies.find((s) => s.id === id);
                if (!target?.compilerSpec?.implementation_spec) return;
                const spec = target.compilerSpec.implementation_spec;
                const nextVersion = Math.max(1, target.strategyVersion ?? 1) + 1;
                const updatedSpec: CompiledStrategySpec = {
                  ...target.compilerSpec,
                  learning_stage: '02_SPEC_PENDING',
                  implementation_spec: {
                    ...spec,
                    approval_status: 'REVISION_REQUESTED',
                    revision_number: nextVersion,
                    revision_notes: [
                      ...(spec.revision_notes || []),
                      { note, createdAt: new Date().toISOString() },
                    ].slice(-20),
                  },
                };
                setStrategies((prev) =>
                  prev.map((s) =>
                    s.id === id
                      ? {
                          ...s,
                          strategyVersion: nextVersion,
                          approvalStatus: 'REVISION_REQUESTED',
                          compilerSpec: updatedSpec,
                          updatedAt: new Date().toISOString(),
                        }
                      : s,
                  ),
                );
                if (user?.uid) {
                  await recordStrategyRevisionInFirestore(
                    user.uid,
                    target,
                    note,
                    updatedSpec,
                    'user_revision',
                  );
                } else {
                  writeStrategyPineMeta([target.id, `name:${target.name}`], { compilerSpec: updatedSpec });
                }
              }}
              onValidateStrategy={async (id) => {
                const target = strategies.find((s) => s.id === id);
                if (!target) throw new Error('Strategy not found.');
                const res = await authFetch('/api/strategies/validate', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    strategy: target,
                    symbol: activeSymbol,
                    timeframe: target.timeframe || timeframe,
                  }),
                });
                const json = (await res.json()) as { report?: StrategyValidationReport; error?: string };
                if (!res.ok || !json.report) {
                  throw new Error(json.error || 'Strategy validation failed.');
                }
                const report = json.report;
                const updatedSpec: CompiledStrategySpec | undefined = target.compilerSpec
                  ? {
                      ...target.compilerSpec,
                      learning_stage:
                        report.overallStatus === 'BLOCKED'
                          ? target.compilerSpec.learning_stage
                          : '04_VALIDATED',
                      validation_report: report,
                    }
                  : undefined;
                setStrategies((prev) =>
                  prev.map((s) =>
                    s.id === id && updatedSpec
                      ? {
                          ...s,
                          compilerSpec: updatedSpec,
                          executionRestricted: computeExecutionRestricted({ ...s, compilerSpec: updatedSpec }),
                          updatedAt: new Date().toISOString(),
                        }
                      : s,
                  ),
                );
                if (user?.uid) {
                  await recordStrategyValidationInFirestore(user.uid, target, report);
                } else if (updatedSpec) {
                  writeStrategyPineMeta([target.id, `name:${target.name}`], { compilerSpec: updatedSpec });
                }
              }}
              onRunParityAudit={async (id) => {
                const target = strategies.find((s) => s.id === id);
                if (!target) throw new Error('Strategy not found.');
                const res = await authFetch('/api/strategies/parity', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    strategy: target,
                    symbol: activeSymbol,
                    timeframe: target.timeframe || timeframe,
                  }),
                });
                const json = (await res.json()) as {
                  audit?: PineCodeAuditReport;
                  parity?: StrategyParityReport;
                  error?: string;
                };
                if (!res.ok || !json.audit || !json.parity) {
                  throw new Error(json.error || 'Audit & parity verification failed.');
                }
                if (user?.uid) {
                  await Promise.all([
                    recordStrategyAuditInFirestore(user.uid, target, json.audit),
                    recordStrategyParityInFirestore(user.uid, target, json.parity),
                  ]);
                }
                return { audit: json.audit, parity: json.parity };
              }}
              onVerifyTradingViewCsv={async (id, csvText) => {
                const target = strategies.find((s) => s.id === id);
                if (!target) throw new Error('Strategy not found.');
                const res = await authFetch('/api/strategies/verify-tradingview', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    strategy: target,
                    symbol: activeSymbol,
                    timeframe: target.timeframe || timeframe,
                    csvText,
                  }),
                });
                const json = (await res.json()) as {
                  report?: ExternalTradingViewVerificationReport;
                  error?: string;
                };
                if (!res.ok || !json.report) {
                  throw new Error(json.error || 'TradingView CSV verification failed.');
                }
                if (user?.uid) {
                  const savedEntry = await recordTradingViewVerificationInFirestore(
                    user.uid,
                    target,
                    json.report,
                  );
                  setStrategies((prev) =>
                    prev.map((s) =>
                      s.id === id
                        ? {
                            ...s,
                            tvVerificationHistory: [
                              savedEntry,
                              ...(s.tvVerificationHistory || []),
                            ].slice(0, 30),
                          }
                        : s,
                    ),
                  );
                }
                return json.report;
              }}
              workflowRuns={workflowRuns}
              onReviseWorkflowStage={handleReviseWorkflowStage}
              onResumeWorkflowRun={handleResumeWorkflowRun}
              onCancelWorkflowRun={handleCancelWorkflowRun}
              onLoadStrategyHistory={
                user?.uid
                  ? async (id) => {
                      const hist = await fetchStrategyHistory(user.uid, id);
                      return { tvVerifications: hist.tvVerifications };
                    }
                  : undefined
              }
              onDeleteDoc={handleDeleteDoc}
              onDeleteStrategy={handleDeleteStrategy}
            />
          )}

          {activeTab === 'backtester' && (
            <BacktesterView
              strategies={strategies}
              symbols={allowedSymbols}
              selectedStrategyId={activeStrategyId}
              selectedSymbol={activeSymbol}
              selectedTimeframe={timeframe}
              initialRangePreset={backtesterInitialPreset}
              settings={settings}
              defaultInitialCapital={defaultUnifiedCapital}
              defaultRiskPerTradePct={defaultRiskPerTradePct}
              lifecycleState={backtestLifecycle}
              lifecycleError={backtestError}
              darkMode={darkMode}
              latestResult={latestBacktest}
              backtestHistory={backtestHistory}
              onSelectHistoricalBacktest={handleSelectHistoricalBacktest}
              onDeleteHistoricalBacktest={handleDeleteHistoricalBacktest}
              onRunBacktest={handleRunBacktest}
              onRetryAutoBacktest={() => {
                inFlightBacktestFpRef.current = '';
                setBacktestRetryNonce((n) => n + 1);
              }}
              onDeployStrategyToWorkspace={(stratId, sym, tf) => {
                handleSwitchActiveStrategy(stratId);
                setPanes((prev) =>
                  prev.map((p, idx) =>
                    idx === activePaneIdx ? { ...p, symbol: sym, timeframe: tf } : p,
                  ),
                );
                setChartMode('strategy');
                setActiveTab('workspace');
              }}
              onWatchBacktestReplay={(opts) => {
                if (opts.strategyId) setActiveStrategyId(opts.strategyId);
                void startLiveAiReplay({
                  symbol: opts.symbol,
                  timeframe: opts.timeframe,
                  startDate: opts.startDate,
                  endDate: opts.endDate,
                  initialCapital:
                    latestBacktest?.configUsed?.initialCapital ?? latestBacktest?.initialCapital,
                  plannedTrades: opts.plannedTrades,
                });
              }}
              onInspectTradeOnChart={(sym, tf, timestamp, result) => {
                setLatestBacktest(result);
                setPanes((prev) =>
                  prev.map((p, idx) =>
                    idx === activePaneIdx ? { ...p, symbol: sym, timeframe: tf } : p,
                  ),
                );
                setOverlayBacktestOnChart(true);
                setChartMode('strategy');
                setFocusTimestamp(timestamp);
                setActiveTab('workspace');
              }}
              onOpenKnowledgeBase={() => setActiveTab('knowledge')}
            />
          )}

          {activeTab === 'coach' && (
            <BehaviorCoachView
              report={behaviorReport}
              profile={behaviorProfile}
              proposals={proposals}
              analyzing={analyzingBehavior}
              onRefreshAnalysis={() => runBehaviorAnalysis(true)}
              onToggleRetention={handleToggleRetention}
              onDismissObservation={handleDismissObservation}
              onResetBehaviorMemory={handleResetBehaviorMemory}
              onApproveProposal={handleApproveProposal}
              onDismissProposal={handleDismissProposal}
            />
          )}

          {activeTab === 'ledger' && (
            <TradeLedgerView
              trades={trades}
              currentPrices={currentPrices}
              onCloseTrade={handleCloseTrade}
              onFocusSymbol={(sym) => {
                setActiveSymbol(sym);
                setActiveTab('workspace');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              sessionStatus={sessionStatus}
              regionPresets={regionPresets}
              allSymbols={symbols}
              activeSymbol={activeSymbol}
              onSaveSettings={handleSaveSettings}
            />
          )}
        </div>

        {/* Rightmost Vertical Icon Rail faithfully matching TradingView reference screenshot */}
        <RightIconRail
          activeTab={activeTab}
          rightDrawer={rightDrawer}
          bottomDockOpen={bottomDockOpen}
          bottomDockTab={bottomDockTab}
          hasChatMessages={messages.length > 0}
          pendingProposalsCount={pendingProposalsCount}
          alertsActiveCount={alerts.filter((a) => a.status === 'ACTIVE').length}
          onToggleRightDrawer={toggleRightDrawer}
          onSelectTab={setActiveTab}
          onToggleBottomDock={(tab) => {
            setActiveTab('workspace');
            setBottomDockTab(tab);
            setBottomDockOpen((o) => (bottomDockTab === tab ? !o : true));
          }}
          onOpenHelpProfile={() => setOnboardingOpen(true)}
        />
      </main>

      {/* TradingView Symbol Search Modal — searches all exchanges & instruments regardless of auto-trade allowedMarkets */}
      <SymbolSearchModal
        isOpen={symbolSearchOpen}
        symbols={symbols}
        activeSymbol={activeSymbol}
        activeWatchlistName={allowedWatchlists.find((w) => w.id === activeWatchlistId)?.name}
        watchlistSymbols={
          allowedWatchlists.find((w) => w.id === activeWatchlistId)?.symbols ?? []
        }
        brokers={brokersCatalog}
        userRegion={resolvedUserRegion.region}
        userRegionLabel={resolvedUserRegion.label}
        onClose={() => setSymbolSearchOpen(false)}
        onSelectSymbol={(sym, brokerId) => {
          handleSelectSymbolWithBroker(sym, brokerId);
        }}
        onConnectBrokerForSymbol={(sym, brokerId) => {
          handleConnectBrokerForSymbol(sym, brokerId);
        }}
        onAddToWatchlist={(sym) =>
          handleMutateWatchlist(activeWatchlistId, (wl) => ({
            ...wl,
            symbols: wl.symbols.includes(sym) ? wl.symbols : [...wl.symbols, sym],
          }))
        }
        onRemoveFromWatchlist={(sym) =>
          handleMutateWatchlist(activeWatchlistId, (wl) => ({
            ...wl,
            symbols: wl.symbols.length > 1 ? wl.symbols.filter((s) => s !== sym) : wl.symbols,
            flaggedSymbols: wl.flaggedSymbols.filter((s) => s !== sym),
          }))
        }
        onRegisterDiscoveredSymbols={(discovered) => {
          setSymbols((prev) => {
            const existing = new Set(prev.map((s) => s.symbol));
            const additions = discovered.filter((d) => !existing.has(d.symbol));
            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
        }}
      />

      {/* TradingView Indicators & Appearance Modal */}
      <IndicatorsModal
        isOpen={indicatorsModalOpen}
        initialTab={indicatorsModalTab}
        indicators={indicators}
        appearance={appearance}
        strategies={strategies}
        activeStrategyId={activeStrategyId}
        onActivateStrategy={handleSwitchActiveStrategy}
        onDeactivateStrategy={() => handleSwitchActiveStrategy('')}
        onUpdateStrategyChartConfig={handleUpdateStrategyChartConfig}
        onDeleteStrategy={handleDeleteStrategy}
        onClose={() => setIndicatorsModalOpen(false)}
        onAddIndicator={(ind) => setIndicators((prev) => [...prev, ind])}
        onUpdateIndicator={handleUpdateIndicator}
        onToggleIndicator={handleToggleIndicator}
        onRemoveIndicator={(id) =>
          setIndicators((prev) => prev.filter((ind) => ind.id !== id))
        }
        onOpenIndicatorSettings={(id) => setEditingIndicatorId(id)}
        onUpdateAppearance={setAppearance}
        onOpenPineEditor={(draft) => {
          if (draft?.code) {
            setExternalPineDraft({ code: draft.code, title: draft.title, nonce: Date.now() });
          }
          setBottomDockTab('pine');
          setBottomDockOpen(true);
        }}
      />

      {/* TradingView-Exact Indicator Settings Modal (Inputs | Style | Visibility) */}
      <IndicatorSettingsModal
        indicator={indicators.find((ind) => ind.id === editingIndicatorId) ?? null}
        onClose={() => setEditingIndicatorId(null)}
        onSave={handleUpdateIndicator}
      />

      {/* Custom StratView Auth Modal (Clerk headless hooks — no Clerk branding/badge) */}
      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
      />

      {/* Trader Onboarding & Profile Modal */}
      <OnboardingModal
        isOpen={onboardingOpen}
        user={user}
        profile={traderProfile}
        detectingLocation={detectingLocation}
        onDetectLocation={() => detectIpLocation(true)}
        onSignInGoogle={handleSignIn}
        onSaveProfile={handleSaveTraderProfile}
        onClose={() => setOnboardingOpen(false)}
      />

      {/* Post-Replay Accurate Session Results Modal */}
      <ReplaySummaryModal
        summary={lastReplaySummary}
        isOpen={replaySummaryOpen}
        onSaveToAiLearning={handleSaveReplayToAiLearning}
        onStartNewReplay={() => {
          setReplaySummaryOpen(false);
          setActiveTab('workspace');
          setReplayMode('selecting');
          setReplayTime(null);
          setReplayTrades([]);
          setPendingOrders((prev) => prev.filter((o) => o.mode !== 'replay'));
          setReplayEquity(replayStartingCapital);
        }}
        onClose={() => {
          setReplaySummaryOpen(false);
          cleanupTemporaryBacktestAndReplayArtifacts();
        }}
      />

      {/* Non-blocking TradingView Position / Order Execution Toast */}
      {positionToast && (
        <div className="pointer-events-none fixed top-12 left-1/2 -translate-x-1/2 z-[120] px-3.5 py-1.5 rounded-md bg-[#131722]/95 dark:bg-[#2A2E39]/98 text-white border border-white/15 shadow-xl text-xs font-medium tracking-tight">
          {positionToast}
        </div>
      )}
    </div>
  );
}
