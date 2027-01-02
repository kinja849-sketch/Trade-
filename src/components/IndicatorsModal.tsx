import {
  Activity,
  BookOpen,
  Braces,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Search,
  Settings,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  TRADINGVIEW_INDICATOR_CATALOG,
  buildIndicatorLabel,
  createIndicatorInstance,
  getIndicatorDefinition,
  type IndicatorCatalogCategory,
  type TradingViewIndicatorDefinition,
} from '../lib/indicatorsLibrary';
import type {
  ChartAppearanceConfig,
  ChartIndicatorInstance,
  ChartIndicatorSource,
  ChartIndicatorType,
  StrategySavedChartConfig,
  Timeframe,
  TradingStrategy,
} from '../types/trading';
import { DEFAULT_APPEARANCE } from '../lib/firestoreStore';

interface IndicatorsModalProps {
  isOpen: boolean;
  initialTab?: 'studies' | 'appearance';
  indicators: ChartIndicatorInstance[];
  strategies?: TradingStrategy[];
  activeStrategyId?: string;
  appearance: ChartAppearanceConfig;
  onClose: () => void;
  onAddIndicator: (ind: ChartIndicatorInstance) => void;
  onUpdateIndicator?: (id: string, patch: Partial<ChartIndicatorInstance>) => void;
  onToggleIndicator: (id: string) => void;
  onRemoveIndicator: (id: string) => void;
  onOpenIndicatorSettings?: (id: string) => void;
  onActivateStrategy?: (strategyId: string) => void;
  onDeactivateStrategy?: () => void;
  onUpdateStrategyChartConfig?: (strategyId: string, config: StrategySavedChartConfig) => void;
  onDeleteStrategy?: (strategyId: string) => void;
  onUpdateAppearance: (next: ChartAppearanceConfig) => void;
  onOpenPineEditor: (draft?: { code: string; title: string }) => void;
}

type SidebarSection = 'all' | 'strategies' | 'favorites' | 'builtin' | 'community' | 'active';
type ChartSettingsTab = 'symbol' | 'canvas' | 'scales' | 'trading';
type SubCategoryFilter = 'all' | IndicatorCatalogCategory;

const FAVORITES_STORAGE_KEY = 'stratview.favorite_indicators.v2';
const DEFAULT_FAVORITES: ChartIndicatorType[] = [
  'ema',
  'sma',
  'vwap',
  'rsi',
  'macd',
  'bb',
  'supertrend',
  'asian_session_range',
  'market_sessions',
  'sqzmom',
];

const SOURCE_OPTIONS: Array<{ value: ChartIndicatorSource; label: string }> = [
  { value: 'close', label: 'Close' },
  { value: 'open', label: 'Open' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
  { value: 'hl2', label: 'HL2' },
  { value: 'hlc3', label: 'HLC3' },
  { value: 'ohlc4', label: 'OHLC4' },
];

function loadFavoriteTypes(): ChartIndicatorType[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return DEFAULT_FAVORITES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is ChartIndicatorType => typeof v === 'string');
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_FAVORITES;
}

function getParamValue(ind: ChartIndicatorInstance, key: string, fallback: number): number {
  if (key === 'period') return ind.period ?? fallback;
  if (key === 'stdDev') return ind.stdDev ?? fallback;
  if (key === 'multiplier') return ind.multiplier ?? fallback;
  if (key === 'fastPeriod') return ind.fastPeriod ?? fallback;
  if (key === 'slowPeriod') return ind.slowPeriod ?? fallback;
  if (key === 'signalPeriod') return ind.signalPeriod ?? fallback;
  return ind.params?.[key] ?? fallback;
}

function buildParamPatch(
  ind: ChartIndicatorInstance,
  key: string,
  val: number,
): Partial<ChartIndicatorInstance> {
  let next: ChartIndicatorInstance;
  if (key === 'period') {
    next = { ...ind, period: val };
  } else if (key === 'stdDev') {
    next = { ...ind, stdDev: val };
  } else if (key === 'multiplier') {
    next = { ...ind, multiplier: val };
  } else if (key === 'fastPeriod') {
    next = { ...ind, fastPeriod: val };
  } else if (key === 'slowPeriod') {
    next = { ...ind, slowPeriod: val };
  } else if (key === 'signalPeriod') {
    next = { ...ind, signalPeriod: val };
  } else {
    next = { ...ind, params: { ...(ind.params ?? {}), [key]: val } };
  }
  return {
    period: next.period,
    stdDev: next.stdDev,
    multiplier: next.multiplier,
    fastPeriod: next.fastPeriod,
    slowPeriod: next.slowPeriod,
    signalPeriod: next.signalPeriod,
    params: next.params,
    label: buildIndicatorLabel(next),
  };
}

export function IndicatorsModal({
  isOpen,
  initialTab = 'studies',
  indicators,
  strategies = [],
  activeStrategyId = '',
  appearance,
  onClose,
  onAddIndicator,
  onUpdateIndicator,
  onToggleIndicator,
  onRemoveIndicator,
  onOpenIndicatorSettings,
  onActivateStrategy,
  onDeactivateStrategy,
  onUpdateStrategyChartConfig,
  onDeleteStrategy,
  onUpdateAppearance,
  onOpenPineEditor,
}: IndicatorsModalProps) {
  const [tab, setTab] = useState<'studies' | 'appearance'>(initialTab);
  const [chartSettingsTab, setChartSettingsTab] = useState<ChartSettingsTab>('symbol');
  const [section, setSection] = useState<SidebarSection>('all');
  const [editingStrategyId, setEditingStrategyId] = useState<string | null>(null);
  const [category, setCategory] = useState<SubCategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState<ChartIndicatorType[]>(() =>
    typeof window !== 'undefined' ? loadFavoriteTypes() : DEFAULT_FAVORITES,
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sourcePreviewDef, setSourcePreviewDef] = useState<TradingViewIndicatorDefinition | null>(
    null,
  );
  const [infoPreviewDef, setInfoPreviewDef] = useState<TradingViewIndicatorDefinition | null>(null);
  const [copiedSource, setCopiedSource] = useState(false);
  const [justAddedType, setJustAddedType] = useState<ChartIndicatorType | null>(null);

  useEffect(() => {
    setTab(initialTab);
    if (isOpen) {
      setSearchQuery('');
      setEditingId(null);
      setSourcePreviewDef(null);
      setInfoPreviewDef(null);
      setCopiedSource(false);
    }
  }, [initialTab, isOpen]);

  const toggleFavorite = (type: ChartIndicatorType) => {
    setFavorites((prev) => {
      const next = prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type];
      try {
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const builtinCount = useMemo(
    () => TRADINGVIEW_INDICATOR_CATALOG.filter((d) => d.sourceGroup === 'builtin').length,
    [],
  );
  const communityCount = useMemo(
    () => TRADINGVIEW_INDICATOR_CATALOG.filter((d) => d.sourceGroup === 'community').length,
    [],
  );

  const filteredStrategies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return strategies;
    return strategies.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.methodology.toLowerCase().includes(q) ||
        s.sourceLabel.toLowerCase().includes(q) ||
        (s.traderName || '').toLowerCase().includes(q) ||
        s.timeframe.toLowerCase().includes(q),
    );
  }, [strategies, searchQuery]);

  const activeStrategyObj = useMemo(
    () => strategies.find((s) => s.id === activeStrategyId) ?? null,
    [strategies, activeStrategyId],
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TRADINGVIEW_INDICATOR_CATALOG.filter((st) => {
      if (section === 'favorites' && !favorites.includes(st.type)) return false;
      if (section === 'builtin' && st.sourceGroup !== 'builtin') return false;
      if (section === 'community' && st.sourceGroup !== 'community') return false;
      if (category !== 'all' && st.category !== category) return false;
      if (!q) return true;
      return (
        st.name.toLowerCase().includes(q) ||
        st.shortCode.toLowerCase().includes(q) ||
        st.description.toLowerCase().includes(q) ||
        st.author.toLowerCase().includes(q) ||
        st.category.replace('_', ' ').includes(q)
      );
    });
  }, [searchQuery, section, category, favorites]);

  const activeCountByType = useMemo(() => {
    const map = new Map<ChartIndicatorType, number>();
    for (const ind of indicators) {
      map.set(ind.type, (map.get(ind.type) ?? 0) + 1);
    }
    return map;
  }, [indicators]);

  if (!isOpen) return null;

  const subCategories: Array<{ id: SubCategoryFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'sessions', label: 'Sessions & Killzones' },
    { id: 'moving_averages', label: 'Moving Averages' },
    { id: 'trend', label: 'Trend' },
    { id: 'momentum', label: 'Oscillators' },
    { id: 'volatility', label: 'Volatility' },
    { id: 'volume', label: 'Volume' },
    { id: 'support_resistance', label: 'Pivots & S/R' },
  ];

  const handleAddStudy = (type: ChartIndicatorType) => {
    const nextInd = createIndicatorInstance(type);
    onAddIndicator(nextInd);
    setJustAddedType(type);
    window.setTimeout(() => {
      setJustAddedType((prev) => (prev === type ? null : prev));
    }, 900);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-[84vh] bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-lg shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#2A2E39] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-[#2962FF] shrink-0" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              Indicators, Metrics &amp; Strategies
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#089981]/12 text-[#089981] text-[10.5px] font-medium">
              {TRADINGVIEW_INDICATOR_CATALOG.length} Free Open-Source
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center rounded-md border border-slate-200 dark:border-[#2A2E39] p-0.5 bg-slate-50 dark:bg-[#131722]">
              <button
                type="button"
                onClick={() => setTab('studies')}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap transition-colors ${
                  tab === 'studies'
                    ? 'bg-[#2962FF] text-white'
                    : 'text-slate-600 dark:text-[#B2B5BE] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Indicators ({indicators.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('appearance')}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap transition-colors ${
                  tab === 'appearance'
                    ? 'bg-[#2962FF] text-white'
                    : 'text-slate-600 dark:text-[#B2B5BE] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Chart Settings
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPineEditor();
              }}
              className="hidden md:flex px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF] items-center gap-1.5 whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              Pine Editor
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Indicators Modal"
              className="p-1 rounded text-slate-500 dark:text-[#787B86] hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {tab === 'studies' ? (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Search Bar */}
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#2A2E39] shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 dark:text-[#787B86] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (section === 'active' && e.target.value.trim()) {
                      setSection('all');
                    }
                  }}
                  placeholder="Search free TradingView indicators (Asian Session Range, Sessions, Killzones, RSI, MACD, Ichimoku, Squeeze, VWAP...)"
                  className="w-full h-9 pl-9 pr-8 text-xs rounded-md border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2962FF]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* TradingView Two-Pane Body */}
            <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
              {/* Left Navigation Sidebar */}
              <aside className="sm:w-52 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-[#2A2E39] p-2 flex sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto shrink-0 bg-slate-50/70 dark:bg-[#181C27]">
                {(
                  [
                    {
                      id: 'all' as SidebarSection,
                      label: 'All Free Sources',
                      count: TRADINGVIEW_INDICATOR_CATALOG.length + strategies.length,
                      icon: Sparkles,
                    },
                    {
                      id: 'strategies' as SidebarSection,
                      label: 'My Strategies',
                      count: strategies.length,
                      icon: BookOpen,
                    },
                    {
                      id: 'favorites' as SidebarSection,
                      label: 'Favorites',
                      count: favorites.length,
                      icon: Star,
                    },
                    {
                      id: 'builtin' as SidebarSection,
                      label: 'Technicals (Built-in)',
                      count: builtinCount,
                      icon: Activity,
                    },
                    {
                      id: 'community' as SidebarSection,
                      label: 'Community Scripts',
                      count: communityCount,
                      icon: Users,
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setSourcePreviewDef(null);
                      }}
                      className={`px-2.5 py-2 rounded-md text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#2962FF]/12 text-[#2962FF]'
                          : 'text-slate-700 dark:text-[#B2B5BE] hover:bg-slate-200/60 dark:hover:bg-[#2A2E39]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="text-[10.5px] font-mono opacity-75">{item.count}</span>
                    </button>
                  );
                })}

                <div className="hidden sm:block my-1.5 border-t border-slate-200 dark:border-[#2A2E39]" />

                <button
                  type="button"
                  onClick={() => {
                    setSection('active');
                    setSourcePreviewDef(null);
                  }}
                  className={`px-2.5 py-2 rounded-md text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap transition-colors ${
                    section === 'active'
                      ? 'bg-[#2962FF]/12 text-[#2962FF]'
                      : 'text-slate-700 dark:text-[#B2B5BE] hover:bg-slate-200/60 dark:hover:bg-[#2A2E39]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>Active on Chart</span>
                  </span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      indicators.length + (activeStrategyObj ? 1 : 0) > 0
                        ? 'bg-[#2962FF] text-white'
                        : 'bg-slate-200 dark:bg-[#2A2E39] text-slate-600 dark:text-[#B2B5BE]'
                    }`}
                  >
                    {indicators.length + (activeStrategyObj ? 1 : 0)}
                  </span>
                </button>
              </aside>

              {/* Right Content Area */}
              <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                {/* Inline Open-Source Pine v6 Preview Drawer */}
                {sourcePreviewDef && (
                  <div className="border-b border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] p-3 shrink-0">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <BookOpen className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {sourcePreviewDef.name}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#089981]/12 text-[#089981] shrink-0">
                          Pine v6 · Open Source
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(sourcePreviewDef.pineSource).catch(() => {});
                            setCopiedSource(true);
                            window.setTimeout(() => setCopiedSource(false), 1500);
                          }}
                          className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] flex items-center gap-1"
                        >
                          {copiedSource ? (
                            <Check className="w-3 h-3 text-[#089981]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedSource ? 'Copied' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const draft = {
                              code: sourcePreviewDef.pineSource,
                              title: sourcePreviewDef.name,
                            };
                            onClose();
                            onOpenPineEditor(draft);
                          }}
                          className="px-2 py-1 text-[11px] rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white flex items-center gap-1"
                        >
                          <Code2 className="w-3 h-3" />
                          Open in Pine Editor
                        </button>
                        <button
                          type="button"
                          onClick={() => setSourcePreviewDef(null)}
                          className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          title="Close source code"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <pre className="text-[11px] font-mono leading-relaxed text-slate-800 dark:text-[#D1D4DC] bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded p-2.5 max-h-40 overflow-auto">
                      {sourcePreviewDef.pineSource}
                    </pre>
                  </div>
                )}

                {section === 'strategies' ? (
                  <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-mono uppercase text-slate-500 dark:text-[#787B86]">
                      <span>Saved Strategy Indicators ({filteredStrategies.length})</span>
                      <span>Retains rules, Pine Script &amp; chart config</span>
                    </div>
                    {filteredStrategies.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 dark:text-[#787B86] border border-dashed border-slate-300 dark:border-[#2A2E39] rounded">
                        No saved strategy indicators match. Upload a document, YouTube link, or compile Pine Script to save strategies here permanently.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filteredStrategies.map((strat) => {
                          const isActive = strat.id === activeStrategyId;
                          const isCustomizing = editingStrategyId === strat.id;
                          const savedTf = strat.savedChartConfig?.timeframe || strat.timeframe;
                          const effVisual = {
                            showZones: strat.savedChartConfig?.visualSpec?.showZones ?? strat.visualSpec?.showZones ?? true,
                            showKeyLevels: strat.savedChartConfig?.visualSpec?.showKeyLevels ?? strat.visualSpec?.showKeyLevels ?? true,
                            showBosMarkers: strat.savedChartConfig?.visualSpec?.showBosMarkers ?? strat.visualSpec?.showBosMarkers ?? true,
                            showLiquiditySweeps: strat.savedChartConfig?.visualSpec?.showLiquiditySweeps ?? strat.visualSpec?.showLiquiditySweeps ?? true,
                            showEmaLines: strat.savedChartConfig?.visualSpec?.showEmaLines ?? strat.visualSpec?.showEmaLines ?? false,
                          };
                          const opDefCount = strat.compilerSpec?.operational_definitions?.length ?? 0;
                          const ruleCount =
                            (strat.compilerSpec?.explicit_entry_rules?.length ?? 0) ||
                            strat.entryRules.length;
                          const execCount =
                            (strat.compilerSpec?.executable_logic?.long_conditions?.length ?? 0) +
                            (strat.compilerSpec?.executable_logic?.short_conditions?.length ?? 0);

                          return (
                            <div
                              key={strat.id}
                              className={`rounded-md border p-3 space-y-2 transition-colors ${
                                isActive
                                  ? 'border-[#2962FF] bg-[#2962FF]/5'
                                  : 'border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D]'
                              }`}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                      {strat.name}
                                    </span>
                                    {isActive && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#2962FF] text-white text-[9.5px] font-mono uppercase">
                                        Active on Chart
                                      </span>
                                    )}
                                    {strat.pineScript && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#089981]/15 text-[#089981] text-[9.5px] font-mono">
                                        Pine v6
                                      </span>
                                    )}
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#2A2E39] text-slate-600 dark:text-[#B2B5BE] text-[9.5px] font-mono">
                                      {savedTf.toUpperCase()}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-[#787B86] truncate">
                                    {strat.methodology} · {ruleCount} rules · {opDefCount} opDefs · {execCount} exec conditions
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isActive ? (
                                    <button
                                      type="button"
                                      onClick={() => onDeactivateStrategy?.()}
                                      className="px-2.5 py-1 rounded text-[11px] font-medium border border-amber-500/50 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                                      title="Deactivate from chart while preserving all saved rules and settings"
                                    >
                                      Deactivate
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => onActivateStrategy?.(strat.id)}
                                      className="px-2.5 py-1 rounded text-[11px] font-medium bg-[#2962FF] hover:bg-[#1E53E5] text-white"
                                    >
                                      Apply to Chart
                                    </button>
                                  )}
                                  {onUpdateStrategyChartConfig && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingStrategyId(isCustomizing ? null : strat.id)
                                      }
                                      className={`p-1.5 rounded border text-xs ${
                                        isCustomizing
                                          ? 'border-[#2962FF] text-[#2962FF] bg-[#2962FF]/10'
                                          : 'border-slate-300 dark:border-[#363A45] text-slate-600 dark:text-[#B2B5BE] hover:border-[#2962FF]'
                                      }`}
                                      title="Customize strategy timeframe & visual representation"
                                    >
                                      <Settings className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {strat.pineScript && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        onOpenPineEditor({
                                          code: strat.pineScript!,
                                          title: strat.name,
                                        });
                                      }}
                                      className="p-1.5 rounded border border-slate-300 dark:border-[#363A45] text-slate-600 dark:text-[#B2B5BE] hover:border-[#2962FF] hover:text-[#2962FF]"
                                      title="Open strategy Pine Script in Pine Editor"
                                    >
                                      <Code2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {onDeleteStrategy &&
                                    !strat.id.startsWith('strat-ema-') &&
                                    !strat.id.startsWith('strat-session-') && (
                                      <button
                                        type="button"
                                        onClick={() => onDeleteStrategy(strat.id)}
                                        className="p-1.5 rounded border border-slate-300 dark:border-[#363A45] text-slate-400 hover:border-[#F23645] hover:text-[#F23645]"
                                        title="Permanently delete saved strategy"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                </div>
                              </div>

                              {isCustomizing && onUpdateStrategyChartConfig && (
                                <div className="pt-2 border-t border-slate-200 dark:border-[#2A2E39] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                                  <label className="flex items-center justify-between gap-2">
                                    <span className="text-slate-600 dark:text-[#B2B5BE]">
                                      Default Timeframe
                                    </span>
                                    <select
                                      value={savedTf}
                                      onChange={(e) =>
                                        onUpdateStrategyChartConfig(strat.id, {
                                          ...(strat.savedChartConfig || {}),
                                          timeframe: e.target.value as Timeframe,
                                          updatedAt: new Date().toISOString(),
                                        })
                                      }
                                      className="px-2 py-1 rounded border border-slate-300 dark:border-[#363A45] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white font-mono text-[11px]"
                                    >
                                      {(['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w'] as Timeframe[]).map(
                                        (tf) => (
                                          <option key={tf} value={tf}>
                                            {tf.toUpperCase()}
                                          </option>
                                        ),
                                      )}
                                    </select>
                                  </label>

                                  {(
                                    [
                                      ['showZones', 'Supply / Demand / OB / FVG Zones'],
                                      ['showKeyLevels', 'Key Support & Resistance Levels'],
                                      ['showBosMarkers', 'BOS / CHoCH Structure Markers'],
                                      ['showLiquiditySweeps', 'Liquidity Sweep Markers'],
                                      ['showEmaLines', 'Strategy MA / Indicator Lines'],
                                    ] as const
                                  ).map(([k, lbl]) => (
                                    <label
                                      key={k}
                                      className="flex items-center justify-between gap-2 cursor-pointer"
                                    >
                                      <span className="text-slate-600 dark:text-[#B2B5BE]">
                                        {lbl}
                                      </span>
                                      <input
                                        type="checkbox"
                                        checked={effVisual[k]}
                                        onChange={(e) =>
                                          onUpdateStrategyChartConfig(strat.id, {
                                            ...(strat.savedChartConfig || {}),
                                            visualSpec: {
                                              ...(strat.savedChartConfig?.visualSpec || {}),
                                              [k]: e.target.checked,
                                            },
                                            updatedAt: new Date().toISOString(),
                                          })
                                        }
                                        className="rounded border-slate-300 text-[#2962FF]"
                                      />
                                    </label>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : section === 'active' ? (
                  <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                    {activeStrategyObj && (
                      <div className="rounded-md border border-[#2962FF]/50 bg-[#2962FF]/5 p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {activeStrategyObj.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#2962FF] text-white text-[9.5px] font-mono uppercase">
                                Strategy Indicator
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-[#787B86]">
                              {activeStrategyObj.methodology} · {(activeStrategyObj.savedChartConfig?.timeframe || activeStrategyObj.timeframe).toUpperCase()} · Saved in My Strategies
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSection('strategies');
                                setEditingStrategyId(activeStrategyObj.id);
                              }}
                              className="px-2 py-1 rounded text-[11px] border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF]"
                            >
                              Customize
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeactivateStrategy?.()}
                              className="px-2 py-1 rounded text-[11px] border border-amber-500/50 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                            >
                              Deactivate
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] font-mono uppercase text-slate-500 dark:text-[#787B86]">
                      <span>Active Studies on Chart ({indicators.length})</span>
                      <span>Click gear to edit inputs &amp; colors</span>
                    </div>
                    {indicators.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 dark:text-[#787B86] border border-dashed border-slate-300 dark:border-[#2A2E39] rounded">
                        No indicators added yet. Browse Technicals or Community Scripts on the left to add free TradingView indicators.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded">
                        {indicators.map((ind) => {
                          const def = getIndicatorDefinition(ind.type);
                          const isEditing = editingId === ind.id;
                          return (
                            <div key={ind.id} className="px-3 py-2.5 space-y-2 text-xs">
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className="w-3 h-3 rounded-sm shrink-0"
                                    style={{ backgroundColor: ind.color }}
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`font-mono font-medium truncate ${
                                          ind.visible
                                            ? 'text-slate-900 dark:text-white'
                                            : 'text-slate-400 dark:text-[#787B86] line-through'
                                        }`}
                                      >
                                        {ind.label}
                                      </span>
                                      <span className="px-1.5 py-0.2 rounded text-[9.5px] font-mono uppercase bg-slate-100 dark:bg-[#131722] text-slate-500 dark:text-[#787B86]">
                                        {def.overlay ? 'Overlay' : 'Pane'}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-[#787B86] truncate">
                                      {def.name} · {def.author}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setSourcePreviewDef(def)}
                                    title="View open-source Pine v6 code"
                                    className="p-1.5 rounded border border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-[#B2B5BE] hover:text-[#2962FF]"
                                  >
                                    <Code2 className="w-3.5 h-3.5" />
                                  </button>
                                  {(onOpenIndicatorSettings || onUpdateIndicator) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (onOpenIndicatorSettings) {
                                          onClose();
                                          onOpenIndicatorSettings(ind.id);
                                        } else {
                                          setEditingId(isEditing ? null : ind.id);
                                        }
                                      }}
                                      title="Settings (Inputs / Style / Visibility)"
                                      className={`p-1.5 rounded border transition-colors ${
                                        isEditing
                                          ? 'border-[#2962FF] bg-[#2962FF]/10 text-[#2962FF]'
                                          : 'border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-[#B2B5BE] hover:text-[#2962FF]'
                                      }`}
                                    >
                                      <Settings2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onToggleIndicator(ind.id)}
                                    title={ind.visible ? 'Hide study' : 'Show study'}
                                    className="p-1.5 rounded border border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-[#B2B5BE] hover:text-[#2962FF]"
                                  >
                                    {ind.visible ? (
                                      <Eye className="w-3.5 h-3.5" />
                                    ) : (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveIndicator(ind.id)}
                                    title="Remove study"
                                    className="p-1.5 rounded border border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-[#B2B5BE] hover:text-[#F23645]"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Dynamic Parameter Editor for ALL 75 Indicators */}
                              {isEditing && onUpdateIndicator && (
                                <div className="p-2.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] flex flex-wrap items-center gap-3">
                                  {def.paramDefs.map((pDef) => (
                                    <label key={pDef.key} className="flex items-center gap-1.5">
                                      <span className="text-[11px] text-slate-500 dark:text-[#787B86]">
                                        {pDef.label}:
                                      </span>
                                      <input
                                        type="number"
                                        min={pDef.min}
                                        max={pDef.max}
                                        step={pDef.step ?? 1}
                                        value={getParamValue(ind, pDef.key, pDef.defaultValue)}
                                        onChange={(e) => {
                                          const raw = Number(e.target.value);
                                          if (!Number.isFinite(raw)) return;
                                          const clamped = Math.max(pDef.min, Math.min(pDef.max, raw));
                                          onUpdateIndicator(ind.id, buildParamPatch(ind, pDef.key, clamped));
                                        }}
                                        className="w-16 px-1.5 py-0.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white font-mono tabular-nums"
                                      />
                                    </label>
                                  ))}

                                  {def.supportsSource && (
                                    <label className="flex items-center gap-1.5">
                                      <span className="text-[11px] text-slate-500 dark:text-[#787B86]">
                                        Source:
                                      </span>
                                      <select
                                        value={ind.source ?? def.defaultSource ?? 'close'}
                                        onChange={(e) =>
                                          onUpdateIndicator(ind.id, {
                                            source: e.target.value as ChartIndicatorSource,
                                          })
                                        }
                                        className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white text-[11px]"
                                      >
                                        {SOURCE_OPTIONS.map((opt) => (
                                          <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                  )}

                                  <label className="flex items-center gap-1.5">
                                    <span className="text-[11px] text-slate-500 dark:text-[#787B86]">
                                      Color:
                                    </span>
                                    <input
                                      type="color"
                                      value={ind.color}
                                      onChange={(e) =>
                                        onUpdateIndicator(ind.id, { color: e.target.value })
                                      }
                                      className="w-6 h-6 rounded border border-slate-300 dark:border-[#2A2E39] cursor-pointer bg-transparent"
                                    />
                                  </label>

                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="ml-auto px-2 py-0.5 rounded bg-[#2962FF] text-white text-[11px] font-medium flex items-center gap-1"
                                  >
                                    <Check className="w-3 h-3" />
                                    Done
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Sub-category filter bar */}
                    <div className="px-3.5 py-2 border-b border-slate-200 dark:border-[#2A2E39] flex items-center justify-between gap-2 shrink-0 flex-wrap">
                      <div className="flex items-center gap-1 flex-wrap">
                        {subCategories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategory(cat.id)}
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-full border transition-colors ${
                              category === cat.id
                                ? 'bg-[#2962FF]/12 border-[#2962FF]/40 text-[#2962FF]'
                                : 'border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-[#B2B5BE] hover:bg-slate-100 dark:hover:bg-[#2A2E39]'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-[#787B86]">
                        {filteredCatalog.length} scripts
                      </span>
                    </div>

                    {/* Inline Info / Read-More Drawer (triggered by document icon) */}
                    {infoPreviewDef && (
                      <div className="border-b border-slate-200 dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] px-4 py-2.5 flex items-start justify-between gap-3 shrink-0">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[#131722] dark:text-white">
                              {infoPreviewDef.name}
                            </span>
                            <span className="text-[#2962FF] font-medium">
                              by {infoPreviewDef.author}
                            </span>
                            {infoPreviewDef.boosts && (
                              <span className="text-[#787B86] font-mono text-[11px]">
                                · {infoPreviewDef.boosts} boosts
                              </span>
                            )}
                          </div>
                          <p className="text-[11.5px] text-slate-600 dark:text-[#B2B5BE]">
                            {infoPreviewDef.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInfoPreviewDef(null)}
                          className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* TradingView-Exact Indicator Catalog List (Grouped COMMUNITY / TECHNICALS with Star, Name, Blue Author, Boosts, {} & Doc Icons) */}
                    <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-3">
                      {filteredCatalog.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500 dark:text-[#787B86]">
                          No indicators match &ldquo;{searchQuery}&rdquo; in this section.
                        </div>
                      ) : (
                        (() => {
                          const communityItems = filteredCatalog.filter(
                            (s) => s.sourceGroup === 'community',
                          );
                          const builtinItems = filteredCatalog.filter(
                            (s) => s.sourceGroup === 'builtin',
                          );
                          const groups: Array<{
                            heading: string;
                            items: TradingViewIndicatorDefinition[];
                          }> = [];
                          if (section === 'community') {
                            groups.push({ heading: 'COMMUNITY', items: communityItems });
                          } else if (section === 'builtin') {
                            groups.push({ heading: 'TECHNICALS', items: builtinItems });
                          } else {
                            if (communityItems.length > 0) {
                              groups.push({ heading: 'COMMUNITY', items: communityItems });
                            }
                            if (builtinItems.length > 0) {
                              groups.push({ heading: 'TECHNICALS', items: builtinItems });
                            }
                          }

                          return groups.map((grp) => (
                            <div key={grp.heading} className="space-y-0.5">
                              <div className="px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[#787B86]">
                                {grp.heading}
                              </div>
                              {grp.items.map((st) => {
                                const isFav = favorites.includes(st.type);
                                const activeCount = activeCountByType.get(st.type) ?? 0;
                                const addedFlash = justAddedType === st.type;
                                return (
                                  <div
                                    key={st.type}
                                    onClick={() => handleAddStudy(st.type)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        handleAddStudy(st.type);
                                      }
                                    }}
                                    className={`px-3 py-2 rounded-[8px] flex items-center justify-between gap-3 cursor-pointer transition-colors group ${
                                      addedFlash
                                        ? 'bg-[#089981]/14'
                                        : 'hover:bg-[#E3EFFD] dark:hover:bg-[#2962FF]/15'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleFavorite(st.type);
                                        }}
                                        title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                                        className="p-0.5 rounded text-[#787B86] hover:text-[#F59E0B] shrink-0"
                                      >
                                        <Star
                                          className={`w-4 h-4 stroke-[1.6] ${
                                            isFav ? 'fill-[#F59E0B] text-[#F59E0B]' : ''
                                          }`}
                                        />
                                      </button>
                                      <span className="text-[13.5px] font-normal text-[#131722] dark:text-[#D1D4DC] truncate">
                                        {st.name}
                                      </span>
                                      {activeCount > 0 && (
                                        <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-[#2962FF]/12 text-[#2962FF] shrink-0">
                                          {activeCount}
                                        </span>
                                      )}
                                      {addedFlash && (
                                        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#089981] shrink-0">
                                          <Check className="w-3.5 h-3.5" />
                                          Added
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-4 shrink-0">
                                      {st.sourceGroup === 'community' ? (
                                        <>
                                          <span className="text-[13px] font-normal text-[#2962FF] min-w-[88px] text-right truncate">
                                            {st.author}
                                          </span>
                                          <span className="hidden sm:inline text-[13px] tabular-nums text-[#131722] dark:text-[#D1D4DC] min-w-[46px] text-right">
                                            {st.boosts ?? '—'}
                                          </span>
                                        </>
                                      ) : (
                                        <span className="hidden sm:inline text-[11px] text-[#787B86]">
                                          {st.overlay ? 'Overlay' : 'Pane'}
                                        </span>
                                      )}
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setInfoPreviewDef(null);
                                            setSourcePreviewDef((prev) =>
                                              prev?.type === st.type ? null : st,
                                            );
                                          }}
                                          title="Source code (Pine v6)"
                                          className={`p-1 rounded transition-colors ${
                                            sourcePreviewDef?.type === st.type
                                              ? 'text-[#2962FF] bg-[#2962FF]/10'
                                              : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white'
                                          }`}
                                        >
                                          <Braces className="w-4 h-4 stroke-[1.6]" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setSourcePreviewDef(null);
                                            setInfoPreviewDef((prev) =>
                                              prev?.type === st.type ? null : st,
                                            );
                                          }}
                                          title="Read more"
                                          className={`p-1 rounded transition-colors ${
                                            infoPreviewDef?.type === st.type
                                              ? 'text-[#2962FF] bg-[#2962FF]/10'
                                              : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white'
                                          }`}
                                        >
                                          <FileText className="w-4 h-4 stroke-[1.6]" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ));
                        })()
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden text-xs">
            {/* TradingView-Style Left Settings Tabs */}
            <aside className="sm:w-44 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-[#2A2E39] p-2 flex sm:flex-col gap-1 overflow-x-auto shrink-0 bg-slate-50/70 dark:bg-[#181C27]">
              {(
                [
                  { id: 'symbol' as ChartSettingsTab, label: 'Symbol & Candles' },
                  { id: 'canvas' as ChartSettingsTab, label: 'Canvas & Grid' },
                  { id: 'scales' as ChartSettingsTab, label: 'Scales & Lines' },
                  { id: 'trading' as ChartSettingsTab, label: 'Trading & Reset' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setChartSettingsTab(item.id)}
                  className={`px-2.5 py-2 rounded-md text-xs font-medium text-left whitespace-nowrap transition-colors ${
                    chartSettingsTab === item.id
                      ? 'bg-[#2962FF]/12 text-[#2962FF]'
                      : 'text-slate-700 dark:text-[#B2B5BE] hover:bg-slate-200/60 dark:hover:bg-[#2A2E39]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </aside>

            {/* Right Settings Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {chartSettingsTab === 'symbol' && (
                <div className="space-y-4">
                  <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-[#787B86]">
                    Candlestick Body, Border, Wick &amp; Volume Appearance
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] flex items-center justify-between">
                      <span className="font-medium text-slate-900 dark:text-white">Body Up (Bullish)</span>
                      <input
                        type="color"
                        value={appearance.upColor}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, upColor: e.target.value })
                        }
                        className="w-8 h-7 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] flex items-center justify-between">
                      <span className="font-medium text-slate-900 dark:text-white">Body Down (Bearish)</span>
                      <input
                        type="color"
                        value={appearance.downColor}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, downColor: e.target.value })
                        }
                        className="w-8 h-7 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] space-y-2.5">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-medium text-slate-900 dark:text-white">Candle Borders</span>
                      <input
                        type="checkbox"
                        checked={appearance.borderVisible !== false}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, borderVisible: e.target.checked })
                        }
                        className="rounded border-slate-300 text-[#2962FF]"
                      />
                    </label>
                    {appearance.borderVisible !== false && (
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <label className="flex items-center justify-between text-slate-600 dark:text-[#B2B5BE]">
                          <span>Border Up</span>
                          <input
                            type="color"
                            value={appearance.borderUpColor || appearance.upColor}
                            onChange={(e) =>
                              onUpdateAppearance({ ...appearance, borderUpColor: e.target.value })
                            }
                            className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between text-slate-600 dark:text-[#B2B5BE]">
                          <span>Border Down</span>
                          <input
                            type="color"
                            value={appearance.borderDownColor || appearance.downColor}
                            onChange={(e) =>
                              onUpdateAppearance({ ...appearance, borderDownColor: e.target.value })
                            }
                            className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] space-y-2.5">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-medium text-slate-900 dark:text-white">Candle Wicks</span>
                      <input
                        type="checkbox"
                        checked={appearance.wickVisible !== false}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, wickVisible: e.target.checked })
                        }
                        className="rounded border-slate-300 text-[#2962FF]"
                      />
                    </label>
                    {appearance.wickVisible !== false && (
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <label className="flex items-center justify-between text-slate-600 dark:text-[#B2B5BE]">
                          <span>Wick Up</span>
                          <input
                            type="color"
                            value={appearance.wickUpColor || appearance.upColor}
                            onChange={(e) =>
                              onUpdateAppearance({ ...appearance, wickUpColor: e.target.value })
                            }
                            className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between text-slate-600 dark:text-[#B2B5BE]">
                          <span>Wick Down</span>
                          <input
                            type="color"
                            value={appearance.wickDownColor || appearance.downColor}
                            onChange={(e) =>
                              onUpdateAppearance({ ...appearance, wickDownColor: e.target.value })
                            }
                            className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] space-y-2.5">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-medium text-slate-900 dark:text-white">Volume Histogram</span>
                      <input
                        type="checkbox"
                        checked={Boolean(appearance.showVolume)}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, showVolume: e.target.checked })
                        }
                        className="rounded border-slate-300 text-[#2962FF]"
                      />
                    </label>
                    {appearance.showVolume && (
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <label className="flex items-center justify-between text-slate-600 dark:text-[#B2B5BE]">
                          <span>Volume Up</span>
                          <input
                            type="color"
                            value={appearance.volumeUpColor || appearance.upColor}
                            onChange={(e) =>
                              onUpdateAppearance({ ...appearance, volumeUpColor: e.target.value })
                            }
                            className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between text-slate-600 dark:text-[#B2B5BE]">
                          <span>Volume Down</span>
                          <input
                            type="color"
                            value={appearance.volumeDownColor || appearance.downColor}
                            onChange={(e) =>
                              onUpdateAppearance({ ...appearance, volumeDownColor: e.target.value })
                            }
                            className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {chartSettingsTab === 'canvas' && (
                <div className="space-y-4">
                  <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-[#787B86]">
                    Chart Background, Gradients, Gridlines, Crosshair &amp; Watermark
                  </div>

                  {/* Background Solid vs Vertical Gradient */}
                  <div className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-white">Background</span>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={appearance.backgroundType || 'solid'}
                          onChange={(e) =>
                            onUpdateAppearance({
                              ...appearance,
                              backgroundType: e.target.value as 'solid' | 'gradient',
                            })
                          }
                          className="px-2 py-1 rounded border border-slate-300 dark:border-[#363A45] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white text-xs"
                        >
                          <option value="solid">Solid</option>
                          <option value="gradient">Vertical Gradient</option>
                        </select>
                        {(appearance.backgroundColor || appearance.backgroundType === 'gradient') && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({
                                ...appearance,
                                backgroundType: 'solid',
                                backgroundColor: '',
                              })
                            }
                            className="px-2 py-1 rounded text-[11px] border border-slate-300 dark:border-[#363A45] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          >
                            Theme Default
                          </button>
                        )}
                      </div>
                    </div>

                    {(appearance.backgroundType || 'solid') === 'solid' ? (
                      <label className="flex items-center justify-between text-slate-600 dark:text-[#B2B5BE]">
                        <span>Background Color</span>
                        <input
                          type="color"
                          value={appearance.backgroundColor || '#131722'}
                          onChange={(e) =>
                            onUpdateAppearance({
                              ...appearance,
                              backgroundType: 'solid',
                              backgroundColor: e.target.value,
                            })
                          }
                          className="w-8 h-7 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                        />
                      </label>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex items-center justify-between text-slate-600 dark:text-[#B2B5BE]">
                          <span>Top Color</span>
                          <input
                            type="color"
                            value={appearance.backgroundTopColor || '#131722'}
                            onChange={(e) =>
                              onUpdateAppearance({
                                ...appearance,
                                backgroundType: 'gradient',
                                backgroundTopColor: e.target.value,
                              })
                            }
                            className="w-8 h-7 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between text-slate-600 dark:text-[#B2B5BE]">
                          <span>Bottom Color</span>
                          <input
                            type="color"
                            value={appearance.backgroundBottomColor || '#1E222D'}
                            onChange={(e) =>
                              onUpdateAppearance({
                                ...appearance,
                                backgroundType: 'gradient',
                                backgroundBottomColor: e.target.value,
                              })
                            }
                            className="w-8 h-7 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Gridlines */}
                  <div className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-900 dark:text-white">Grid Lines</span>
                      <select
                        value={appearance.gridStyle || 'solid'}
                        onChange={(e) =>
                          onUpdateAppearance({
                            ...appearance,
                            gridStyle: e.target.value as 'solid' | 'dashed' | 'dotted',
                          })
                        }
                        className="px-2 py-1 rounded border border-slate-300 dark:border-[#363A45] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white text-xs"
                      >
                        <option value="solid">Solid</option>
                        <option value="dashed">Dashed</option>
                        <option value="dotted">Dotted</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-[#D1D4DC]">
                        <input
                          type="checkbox"
                          checked={appearance.showVertGrid ?? appearance.showGrid}
                          onChange={(e) => {
                            const nextVert = e.target.checked;
                            const nextHorz = appearance.showHorzGrid ?? appearance.showGrid;
                            onUpdateAppearance({
                              ...appearance,
                              showVertGrid: nextVert,
                              showHorzGrid: nextHorz,
                              showGrid: nextVert || nextHorz,
                            });
                          }}
                          className="rounded border-slate-300 text-[#2962FF]"
                        />
                        Vertical Grid Lines
                      </label>
                      <input
                        type="color"
                        value={appearance.vertGridColor || '#2A2E39'}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, vertGridColor: e.target.value })
                        }
                        className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-[#D1D4DC]">
                        <input
                          type="checkbox"
                          checked={appearance.showHorzGrid ?? appearance.showGrid}
                          onChange={(e) => {
                            const nextHorz = e.target.checked;
                            const nextVert = appearance.showVertGrid ?? appearance.showGrid;
                            onUpdateAppearance({
                              ...appearance,
                              showVertGrid: nextVert,
                              showHorzGrid: nextHorz,
                              showGrid: nextVert || nextHorz,
                            });
                          }}
                          className="rounded border-slate-300 text-[#2962FF]"
                        />
                        Horizontal Grid Lines
                      </label>
                      <input
                        type="color"
                        value={appearance.horzGridColor || '#2A2E39'}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, horzGridColor: e.target.value })
                        }
                        className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Crosshair & Watermark */}
                  <div className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-white">Crosshair</span>
                      <div className="flex items-center gap-2">
                        <select
                          value={appearance.crosshairStyle || 'dashed'}
                          onChange={(e) =>
                            onUpdateAppearance({
                              ...appearance,
                              crosshairStyle: e.target.value as 'solid' | 'dashed' | 'dotted',
                            })
                          }
                          className="px-2 py-1 rounded border border-slate-300 dark:border-[#363A45] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white text-xs"
                        >
                          <option value="solid">Solid</option>
                          <option value="dashed">Dashed</option>
                          <option value="dotted">Dotted</option>
                        </select>
                        <input
                          type="color"
                          value={appearance.crosshairColor || '#758696'}
                          onChange={(e) =>
                            onUpdateAppearance({ ...appearance, crosshairColor: e.target.value })
                          }
                          className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-[#2A2E39] space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-900 dark:text-white">
                          <input
                            type="checkbox"
                            checked={Boolean(appearance.showWatermark)}
                            onChange={(e) =>
                              onUpdateAppearance({ ...appearance, showWatermark: e.target.checked })
                            }
                            className="rounded border-slate-300 text-[#2962FF]"
                          />
                          Symbol Watermark
                        </label>
                        {appearance.showWatermark && (
                          <input
                            type="color"
                            value={appearance.watermarkColor || '#787B86'}
                            onChange={(e) =>
                              onUpdateAppearance({ ...appearance, watermarkColor: e.target.value })
                            }
                            className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                          />
                        )}
                      </div>
                      {appearance.showWatermark && (
                        <label className="flex items-center justify-between gap-3 text-slate-600 dark:text-[#B2B5BE]">
                          <span>Watermark Opacity ({Math.round((appearance.watermarkOpacity ?? 0.06) * 100)}%)</span>
                          <input
                            type="range"
                            min={2}
                            max={40}
                            value={Math.round((appearance.watermarkOpacity ?? 0.06) * 100)}
                            onChange={(e) =>
                              onUpdateAppearance({
                                ...appearance,
                                watermarkOpacity: Number(e.target.value) / 100,
                              })
                            }
                            className="w-36 accent-[#2962FF]"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {chartSettingsTab === 'scales' && (
                <div className="space-y-3">
                  <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-[#787B86]">
                    Price &amp; Time Scales, Axis Colors &amp; Sessions
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] flex items-center justify-between">
                      <span className="text-slate-700 dark:text-[#D1D4DC]">Scale Text Color</span>
                      <input
                        type="color"
                        value={appearance.scaleTextColor || '#9598A1'}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, scaleTextColor: e.target.value })
                        }
                        className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] flex items-center justify-between">
                      <span className="text-slate-700 dark:text-[#D1D4DC]">Scale Border Color</span>
                      <input
                        type="color"
                        value={appearance.scaleBorderColor || '#2A2E39'}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, scaleBorderColor: e.target.value })
                        }
                        className="w-7 h-6 rounded border border-slate-300 dark:border-[#2A2E39] bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded">
                    <label className="px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                      <span className="text-slate-800 dark:text-[#D1D4DC] font-medium">
                        Logarithmic Price Scale (Log)
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(appearance.logScale)}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, logScale: e.target.checked })
                        }
                        className="rounded border-slate-300 text-[#2962FF]"
                      />
                    </label>
                    <label className="px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                      <span className="text-slate-800 dark:text-[#D1D4DC]">Invert Price Scale</span>
                      <input
                        type="checkbox"
                        checked={Boolean(appearance.invertScale)}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, invertScale: e.target.checked })
                        }
                        className="rounded border-slate-300 text-[#2962FF]"
                      />
                    </label>
                    <label className="px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                      <span className="text-slate-800 dark:text-[#D1D4DC]">
                        Countdown to Bar Close
                      </span>
                      <input
                        type="checkbox"
                        checked={appearance.showCountdown !== false}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, showCountdown: e.target.checked })
                        }
                        className="rounded border-slate-300 text-[#2962FF]"
                      />
                    </label>
                    <label className="px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                      <span className="text-slate-800 dark:text-[#D1D4DC]">
                        Mark Market Sessions (Asian / London / NY)
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(appearance.showSessionMarkers)}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, showSessionMarkers: e.target.checked })
                        }
                        className="rounded border-slate-300 text-[#2962FF]"
                      />
                    </label>
                  </div>
                </div>
              )}

              {chartSettingsTab === 'trading' && (
                <div className="space-y-4">
                  <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-[#787B86]">
                    Chart Trading Controls &amp; Defaults
                  </div>
                  <div className="border border-slate-200 dark:border-[#2A2E39] rounded">
                    <label className="px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                      <span className="text-slate-800 dark:text-[#D1D4DC]">
                        Buy / Sell Quick Order Buttons
                      </span>
                      <input
                        type="checkbox"
                        checked={appearance.showBuySellButtons !== false}
                        onChange={(e) =>
                          onUpdateAppearance({ ...appearance, showBuySellButtons: e.target.checked })
                        }
                        className="rounded border-slate-300 text-[#2962FF]"
                      />
                    </label>
                  </div>
                  <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-[#2A2E39]">
                    <span className="text-slate-500 dark:text-[#787B86]">
                      Restore all chart canvas, candle, grid, and scale settings to defaults.
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateAppearance({ ...DEFAULT_APPEARANCE })}
                      className="px-3 py-1.5 rounded border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF] font-medium"
                    >
                      Reset Defaults
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
