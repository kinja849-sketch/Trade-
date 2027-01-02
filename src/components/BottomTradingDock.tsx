import {
  Activity,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  Globe2,
  History,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  Table2,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { authFetch } from '../lib/authFetch';
import {
  buildExecutionLogFilename,
  downloadExecutionLogFile,
  formatBacktestExecutionLog,
} from '../lib/backtestLogFormatter';
import { BrokerBadge } from './BrokerBadge';
import { getAssetInstrumentClass, getBrokersForInstrument } from '../lib/brokerCatalog';
import type {
  BacktestResult,
  BrokerProfile,
  BrokerProviderId,
  BrokerRegion,
  MarketCategory,
  PendingOrder,
  StrategyVisualSpec,
  Timeframe,
  TradeRecord,
  TradingStrategy,
  TradingViewSymbolMeta,
} from '../types/trading';

interface ScreenerRow {
  symbol: string;
  name: string;
  description: string;
  exchange: string;
  market: MarketCategory;
  price: number;
  change2M: number;
  trend: 'Uptrend' | 'Downtrend' | 'Consolidation';
  rsi14: number;
  atrPct: number;
  macdHistogram: number;
  volume: number;
  signalBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
}

interface BottomTradingDockProps {
  isOpen: boolean;
  activeTab: 'pine' | 'screener' | 'tester' | 'trading';
  activeSymbol: string;
  timeframe: Timeframe;
  activeStrategy: TradingStrategy | null;
  latestBacktest: BacktestResult | null;
  backtestHistory?: BacktestResult[];
  overlayBacktestOnChart?: boolean;
  onSelectHistoricalBacktest?: (bt: BacktestResult, showOnChart?: boolean) => void;
  onToggleBacktestOverlay?: (show: boolean, bt?: BacktestResult) => void;
  onDeleteHistoricalBacktest?: (backtestId: string) => void;
  selectedBrokerId?: BrokerProviderId;
  onSelectBroker?: (brokerId: BrokerProviderId) => void;
  brokers?: BrokerProfile[];
  onBrokersUpdated?: (brokers: BrokerProfile[]) => void;
  activeSymbolMeta?: TradingViewSymbolMeta | null;
  userRegion?: BrokerRegion;
  userRegionLabel?: string;
  requestedBrokerConnect?: { brokerId: BrokerProviderId; nonce: number } | null;
  onClearRequestedBrokerConnect?: () => void;
  trades: TradeRecord[];
  pendingOrders?: PendingOrder[];
  startingCapital?: number;
  currentPrices: Record<string, number>;
  allowedMarkets?: MarketCategory[];
  onToggleOpen: () => void;
  onChangeTab: (tab: 'pine' | 'screener' | 'tester' | 'trading') => void;
  onSelectSymbol: (symbol: string) => void;
  onCompilePineStrategy: (pineCode: string) => Promise<{ comprehensionSummary?: string } | void>;
  onUpdateStrategyPineMeta?: (
    strategyId: string,
    patch: { pineScript: string; visualSpec?: StrategyVisualSpec; engineType?: TradingStrategy['engineType'] },
  ) => void;
  onOpenFullBacktester: (preset?: '1M' | '2M' | '6M' | '1Y' | '2Y' | '3Y' | '5Y' | 'ALL') => void;
  onInspectBacktestTrade?: (symbol: string, timeframe: Timeframe, timestamp: number, result: BacktestResult) => void;
  externalTesterSubTab?: { tab: 'overview' | 'log' | 'history'; nonce: number } | null;
  onCloseTrade: (trade: TradeRecord, exitPrice: number) => Promise<void>;
  onCancelPendingOrder?: (orderId: string) => void;
  externalPineDraft?: { code: string; title: string; nonce: number } | null;
}

const DEFAULT_PINE = `//@version=6
strategy("Pure Price Action Structure & Liquidity", overlay=true, initial_capital=100000, max_boxes_count=20)

swingLen  = input.int(6, "Swing Pivot Length", minval=3, maxval=25)
atrMultSL = input.float(1.5, "Stop Loss (ATR Mult)")
tpRR      = input.float(2.0, "Take Profit (R:R)")

ph = ta.pivothigh(high, swingLen, swingLen)
pl = ta.pivotlow(low, swingLen, swingLen)
var float lastHigh = na
var float lastLow  = na
if not na(ph)
    lastHigh := ph
if not na(pl)
    lastLow := pl

bullSweep = not na(lastLow) and low < lastLow and close > lastLow
bearSweep = not na(lastHigh) and high > lastHigh and close < lastHigh
bullBos   = not na(lastHigh) and ta.crossover(close, lastHigh)
bearBos   = not na(lastLow) and ta.crossunder(close, lastLow)

longCond  = bullSweep or bullBos
shortCond = bearSweep or bearBos
`;

export function BottomTradingDock({
  isOpen,
  activeTab,
  activeSymbol,
  timeframe,
  activeStrategy,
  latestBacktest,
  backtestHistory = [],
  overlayBacktestOnChart = false,
  onSelectHistoricalBacktest,
  onToggleBacktestOverlay,
  onDeleteHistoricalBacktest,
  selectedBrokerId = 'paper',
  onSelectBroker,
  brokers: externalBrokers,
  onBrokersUpdated,
  activeSymbolMeta,
  userRegion = 'GLOBAL',
  userRegionLabel = 'Global',
  requestedBrokerConnect,
  onClearRequestedBrokerConnect,
  trades,
  pendingOrders = [],
  startingCapital = 200,
  currentPrices,
  allowedMarkets,
  onToggleOpen,
  onChangeTab,
  onSelectSymbol,
  onCompilePineStrategy,
  onUpdateStrategyPineMeta,
  onOpenFullBacktester,
  onInspectBacktestTrade,
  externalTesterSubTab,
  onCloseTrade,
  onCancelPendingOrder,
  externalPineDraft,
}: BottomTradingDockProps) {
  const [pineCode, setPineCode] = useState(DEFAULT_PINE);
  const [pineCopied, setPineCopied] = useState(false);
  const [pineStatus, setPineStatus] = useState<string | null>(null);
  const [pineError, setPineError] = useState<string | null>(null);
  const [rectifyNotes, setRectifyNotes] = useState('');
  const [pineBusy, setPineBusy] = useState(false);

  const [screenerRows, setScreenerRows] = useState<ScreenerRow[]>([]);
  const [screenerLoading, setScreenerLoading] = useState(false);
  const [screenerMarketFilter, setScreenerMarketFilter] = useState<'all' | MarketCategory>('all');
  const [testerSubTab, setTesterSubTab] = useState<'overview' | 'log' | 'history'>('overview');
  const [logViewMode, setLogViewMode] = useState<'structured' | 'raw'>('structured');
  const [expandedLogTradeId, setExpandedLogTradeId] = useState<string | null>(null);
  const [logCopied, setLogCopied] = useState(false);
  const [localBrokers, setLocalBrokers] = useState<BrokerProfile[]>([]);
  const brokers = externalBrokers && externalBrokers.length > 0 ? externalBrokers : localBrokers;
  const setBrokers = (next: BrokerProfile[]) => {
    setLocalBrokers(next);
    onBrokersUpdated?.(next);
  };
  const [showBrokerDrawer, setShowBrokerDrawer] = useState(false);
  const [brokerFilterTab, setBrokerFilterTab] = useState<'asset' | 'region' | 'all' | 'connected'>('asset');
  const [connectingBroker, setConnectingBroker] = useState<BrokerProfile | null>(null);
  const [partnerInfoBroker, setPartnerInfoBroker] = useState<BrokerProfile | null>(null);
  const [brokerCreds, setBrokerCreds] = useState<Record<string, string>>({});
  const [brokerBusy, setBrokerBusy] = useState(false);
  const [brokerError, setBrokerError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || activeTab !== 'trading') return;
    if (externalBrokers && externalBrokers.length > 0) return;
    let cancelled = false;
    authFetch(`/api/brokers/catalog?region=${encodeURIComponent(userRegion)}`)
      .then((r) => r.json())
      .then((json: { brokers?: BrokerProfile[] }) => {
        if (!cancelled && Array.isArray(json.brokers)) setBrokers(json.brokers);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, userRegion, externalBrokers]);

  // Honor external request to jump straight to Execution Log / Overview / History in Strategy Tester
  useEffect(() => {
    if (!externalTesterSubTab) return;
    setTesterSubTab(externalTesterSubTab.tab);
  }, [externalTesterSubTab]);

  // Honor external "Connect Broker" request triggered from Symbol Search or Chart Header Broker Popover
  useEffect(() => {
    if (!requestedBrokerConnect) return;
    const target = brokers.find((b) => b.id === requestedBrokerConnect.brokerId);
    setShowBrokerDrawer(true);
    setBrokerFilterTab('asset');
    if (target) {
      if (target.executionMode === 'rest_api' && !target.connected) {
        setConnectingBroker(target);
        setPartnerInfoBroker(null);
        setBrokerCreds({});
        setBrokerError(null);
      } else if (target.executionMode === 'partner_portal') {
        setPartnerInfoBroker(target);
        setConnectingBroker(null);
      } else {
        onSelectBroker?.(target.id);
        setConnectingBroker(null);
        setPartnerInfoBroker(null);
      }
    }
    onClearRequestedBrokerConnect?.();
  }, [requestedBrokerConnect, brokers, onSelectBroker, onClearRequestedBrokerConnect]);

  const shortActiveTicker = activeSymbol.includes(':') ? activeSymbol.split(':')[1] : activeSymbol;
  const activeAssetClass = useMemo(
    () =>
      getAssetInstrumentClass({
        symbol: activeSymbol,
        name: activeSymbolMeta?.name || shortActiveTicker,
        market: activeSymbolMeta?.market,
        type: activeSymbolMeta?.type,
      }),
    [activeSymbol, activeSymbolMeta, shortActiveTicker],
  );

  const assetSupportedMatches = useMemo(
    () =>
      getBrokersForInstrument(
        {
          symbol: activeSymbol,
          name: activeSymbolMeta?.name || shortActiveTicker,
          description: activeSymbolMeta?.description || shortActiveTicker,
          market: activeSymbolMeta?.market || 'stocks',
          type: activeAssetClass,
        },
        userRegion,
        brokers,
        { includeOtherRegions: true, includePaper: true },
      ),
    [activeSymbol, activeSymbolMeta, shortActiveTicker, activeAssetClass, userRegion, brokers],
  );

  const assetSupportedBrokerIds = useMemo(
    () => new Set(assetSupportedMatches.map((m) => m.broker.id)),
    [assetSupportedMatches],
  );

  const displayedBrokers = useMemo(() => {
    if (brokerFilterTab === 'asset') {
      return assetSupportedMatches.map((m) => m.broker);
    }
    if (brokerFilterTab === 'region') {
      return brokers.filter((b) => b.regionEligible !== false);
    }
    if (brokerFilterTab === 'connected') {
      return brokers.filter((b) => b.connected);
    }
    return brokers;
  }, [brokerFilterTab, assetSupportedMatches, brokers]);

  const activeBrokerProfile =
    brokers.find((b) => b.id === selectedBrokerId) ||
    brokers.find((b) => b.id === 'paper') ||
    null;

  const handleBrokerConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectingBroker || brokerBusy) return;
    setBrokerError(null);
    setBrokerBusy(true);
    try {
      const res = await authFetch('/api/brokers/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brokerId: connectingBroker.id,
          credentials: brokerCreds,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        brokers?: BrokerProfile[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Broker authorization failed.');
      }
      if (Array.isArray(json.brokers)) setBrokers(json.brokers);
      onSelectBroker?.(connectingBroker.id);
      setConnectingBroker(null);
      setBrokerCreds({});
    } catch (err) {
      setBrokerError(err instanceof Error ? err.message : 'Broker authorization failed.');
    } finally {
      setBrokerBusy(false);
    }
  };

  const handleBrokerDisconnect = async (brokerId: BrokerProviderId) => {
    try {
      const res = await authFetch('/api/brokers/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brokerId }),
      });
      const json = (await res.json().catch(() => ({}))) as { brokers?: BrokerProfile[] };
      if (Array.isArray(json.brokers)) setBrokers(json.brokers);
      if (selectedBrokerId === brokerId) onSelectBroker?.('paper');
    } catch {
      // ignore
    }
  };

  // Auto-sync Pine Editor with activeStrategy's saved Pine Script
  useEffect(() => {
    if (activeStrategy?.pineScript) {
      setPineCode(activeStrategy.pineScript);
      if (activeStrategy.visualSpec?.comprehensionNote) {
        setPineStatus(activeStrategy.visualSpec.comprehensionNote);
      }
    }
  }, [activeStrategy?.id, activeStrategy?.pineScript, activeStrategy?.visualSpec?.comprehensionNote]);

  // Load free open-source indicator Pine v6 source when opened from Indicators Modal
  useEffect(() => {
    if (externalPineDraft?.code) {
      setPineCode(externalPineDraft.code);
      setPineStatus(`Loaded open-source Pine v6 source for "${externalPineDraft.title}".`);
      setPineError(null);
    }
  }, [externalPineDraft?.nonce, externalPineDraft?.code, externalPineDraft?.title]);

  const openTrades = trades.filter((t) => t.status === 'OPEN');
  const closedPnl = trades
    .filter((t) => t.status === 'CLOSED')
    .reduce((sum, t) => sum + t.pnl, 0);
  const unrealizedPnl = openTrades.reduce((sum, t) => {
    const live = currentPrices[t.symbol] ?? t.entryPrice;
    const diff = t.side === 'LONG' ? live - t.entryPrice : t.entryPrice - live;
    return sum + diff * t.quantity;
  }, 0);

  const loadScreener = async () => {
    setScreenerLoading(true);
    try {
      const res = await fetch(`/api/screener?timeframe=${timeframe}`);
      const json = await res.json();
      if (Array.isArray(json.rows)) setScreenerRows(json.rows);
    } finally {
      setScreenerLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && activeTab === 'screener' && screenerRows.length === 0) {
      loadScreener();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeTab]);

  const handleLoadOrRectifyWithAi = async (useAi: boolean) => {
    if (!activeStrategy) return;
    setPineBusy(true);
    setPineStatus(null);
    setPineError(null);
    try {
      const res = await authFetch('/api/pine/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          strategy: { ...activeStrategy, pineScript: pineCode },
          rectificationNotes: rectifyNotes.trim() || undefined,
          symbol: activeSymbol,
          timeframe,
          useAi,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Pine script generation failed.');
      if (json.code) {
        setPineCode(json.code);
        setPineStatus(
          json.comprehensionSummary ||
            `Loaded faithful Pine Script v6 for "${activeStrategy.name}".`,
        );
        if (onUpdateStrategyPineMeta) {
          onUpdateStrategyPineMeta(activeStrategy.id, {
            pineScript: json.code,
            visualSpec: json.visualSpec,
            engineType: json.detectedEngineType,
          });
        }
        setRectifyNotes('');
      }
    } catch (err) {
      setPineError(err instanceof Error ? err.message : 'Pine AI study failed.');
    } finally {
      setPineBusy(false);
    }
  };

  const handleCompile = async () => {
    setPineBusy(true);
    setPineStatus(null);
    setPineError(null);
    try {
      const result = await onCompilePineStrategy(pineCode);
      setPineStatus(
        result && result.comprehensionSummary
          ? `AI Comprehended & Applied: ${result.comprehensionSummary}`
          : 'Compiled Pine Script v6 into active chart indicator & backtest engine.',
      );
    } catch (err) {
      setPineError(err instanceof Error ? err.message : 'Compile failed.');
    } finally {
      setPineBusy(false);
    }
  };

  const filteredScreener = screenerRows.filter((r) => {
    const marketOk = !allowedMarkets || allowedMarkets.length === 0 || allowedMarkets.includes(r.market);
    return marketOk && (screenerMarketFilter === 'all' || r.market === screenerMarketFilter);
  });

  return (
    <div className="border-t border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] shrink-0">
      {/* Dock Tab Strip */}
      <div className="h-9 px-3 flex items-center justify-between border-b border-slate-200 dark:border-[#2A2E39]">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              ['pine', 'Pine Editor', Code2],
              ['screener', 'Screener', Table2],
              ['tester', 'Strategy Tester', FlaskConical],
              ['trading', `Trading Panel (${openTrades.length})`, Wallet],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = isOpen && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onChangeTab(id);
                  if (!isOpen) onToggleOpen();
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#2962FF]/15 text-[#2962FF]'
                    : 'text-slate-600 dark:text-[#B2B5BE] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden md:inline text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#787B86]">
            Paper Equity:{' '}
            <span className="text-slate-900 dark:text-white">
              ${(startingCapital + closedPnl + unrealizedPnl).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </span>
          <button
            type="button"
            onClick={onToggleOpen}
            className="p-1 rounded text-slate-500 dark:text-[#787B86] hover:text-slate-900 dark:hover:text-white"
            title={isOpen ? 'Collapse bottom panel' : 'Expand bottom panel'}
          >
            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Panel Body */}
      {isOpen && (
        <div className="h-52 sm:h-60 max-h-[42vh] overflow-hidden flex flex-col bg-slate-50 dark:bg-[#131722]">
          {activeTab === 'pine' && (
            <div className="h-full flex flex-col p-3 gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-600 dark:text-[#B2B5BE] flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-white shrink-0">
                    Pine Script v6 Architect
                  </span>
                  {activeStrategy && (
                    <span className="truncate font-mono text-[10.5px] text-[#2962FF]">
                      · {activeStrategy.name} ({activeStrategy.engineType})
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <input
                    type="text"
                    value={rectifyNotes}
                    onChange={(e) => setRectifyNotes(e.target.value)}
                    placeholder="Rectify rules (e.g. pure price action, FVG + sweep)..."
                    className="h-7 w-48 sm:w-64 px-2 text-[11px] rounded border border-slate-300 dark:border-[#363A45] bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
                  />
                  <button
                    type="button"
                    disabled={!activeStrategy || pineBusy}
                    onClick={() => handleLoadOrRectifyWithAi(true)}
                    className="px-2.5 py-1 text-xs rounded border border-[#2962FF]/40 bg-[#2962FF]/10 text-[#2962FF] hover:bg-[#2962FF]/15 flex items-center gap-1 whitespace-nowrap disabled:opacity-45"
                  >
                    {pineBusy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    AI Study & Rectify Pine
                  </button>
                  <button
                    type="button"
                    disabled={!activeStrategy || pineBusy}
                    onClick={() => handleLoadOrRectifyWithAi(false)}
                    className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-[#363A45] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] whitespace-nowrap disabled:opacity-45"
                  >
                    Template
                  </button>
                  <button
                    type="button"
                    disabled={!pineCode.trim()}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(pineCode);
                        setPineCopied(true);
                        setTimeout(() => setPineCopied(false), 1800);
                      } catch {
                        // ignore clipboard permission fallback
                      }
                    }}
                    className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-[#363A45] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] flex items-center gap-1 whitespace-nowrap disabled:opacity-45"
                  >
                    {pineCopied ? (
                      <Check className="w-3 h-3 text-[#089981]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {pineCopied ? 'Copied' : 'Copy Pine'}
                  </button>
                  <button
                    type="button"
                    disabled={pineBusy}
                    onClick={handleCompile}
                    className="px-3 py-1 text-xs font-medium rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                  >
                    {pineBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    Compile & Apply
                  </button>
                </div>
              </div>

              {pineStatus && (
                <div className="text-[11px] px-2.5 py-1 rounded bg-[#089981]/10 border border-[#089981]/30 text-[#089981]">
                  {pineStatus}
                </div>
              )}
              {pineError && (
                <div className="text-[11px] px-2.5 py-1 rounded bg-[#F23645]/10 border border-[#F23645]/30 text-[#F23645]">
                  {pineError}
                </div>
              )}

              <textarea
                value={pineCode}
                onChange={(e) => setPineCode(e.target.value)}
                spellCheck={false}
                className="flex-1 w-full p-2.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] font-mono text-xs text-slate-900 dark:text-[#D1D4DC] focus:outline-none focus:border-[#2962FF] resize-none"
              />
            </div>
          )}

          {activeTab === 'screener' && (
            <div className="h-full flex flex-col">
              <div className="px-3 py-1.5 border-b border-slate-200 dark:border-[#2A2E39] flex items-center justify-between gap-2 bg-white dark:bg-[#1E222D]">
                <div className="flex items-center gap-1.5">
                  {(['all', 'forex', 'metals', 'crypto', 'stocks', 'futures'] as const)
                    .filter((m) => m === 'all' || !allowedMarkets || allowedMarkets.length === 0 || allowedMarkets.includes(m))
                    .map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setScreenerMarketFilter(m)}
                      className={`px-2 py-0.5 text-[11px] rounded capitalize ${
                        screenerMarketFilter === m
                          ? 'bg-[#2962FF] text-white'
                          : 'text-slate-600 dark:text-[#B2B5BE] hover:bg-slate-100 dark:hover:bg-[#2A2E39]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={loadScreener}
                  className="px-2.5 py-1 text-[11px] rounded border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${screenerLoading ? 'animate-spin' : ''}`} />
                  Scan 2M Data ({timeframe.toUpperCase()})
                </button>
              </div>

              <div className="flex-1 overflow-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-[#181C27] text-[10px] font-mono uppercase text-slate-500 dark:text-[#787B86]">
                    <tr>
                      <th className="px-3 py-1.5">Ticker</th>
                      <th className="px-3 py-1.5">Last</th>
                      <th className="px-3 py-1.5">2M Chg</th>
                      <th className="px-3 py-1.5">Trend</th>
                      <th className="px-3 py-1.5">RSI(14)</th>
                      <th className="px-3 py-1.5">ATR%</th>
                      <th className="px-3 py-1.5">MACD</th>
                      <th className="px-3 py-1.5">Signal Bias</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#2A2E39] font-mono tabular-nums">
                    {filteredScreener.map((r) => (
                      <tr
                        key={r.symbol}
                        onClick={() => onSelectSymbol(r.symbol)}
                        className={`cursor-pointer hover:bg-slate-100 dark:hover:bg-[#262B38] ${
                          r.symbol === activeSymbol ? 'bg-[#2962FF]/10' : ''
                        }`}
                      >
                        <td className="px-3 py-1.5 font-sans">
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">
                            {r.name}
                          </span>{' '}
                          <span className="text-[11px] text-slate-500 dark:text-[#787B86]">
                            {r.exchange}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-slate-900 dark:text-white">{r.price}</td>
                        <td
                          className={`px-3 py-1.5 ${
                            r.change2M >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                          }`}
                        >
                          {r.change2M >= 0 ? '+' : ''}
                          {r.change2M}%
                        </td>
                        <td className="px-3 py-1.5 text-slate-700 dark:text-[#D1D4DC]">
                          {r.trend}
                        </td>
                        <td className="px-3 py-1.5 text-slate-700 dark:text-[#D1D4DC]">
                          {r.rsi14}
                        </td>
                        <td className="px-3 py-1.5 text-slate-700 dark:text-[#D1D4DC]">
                          {r.atrPct}%
                        </td>
                        <td
                          className={`px-3 py-1.5 ${
                            r.macdHistogram >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                          }`}
                        >
                          {r.macdHistogram}
                        </td>
                        <td className="px-3 py-1.5">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] rounded ${
                              r.signalBias === 'BULLISH'
                                ? 'bg-[#089981]/15 text-[#089981]'
                                : r.signalBias === 'BEARISH'
                                  ? 'bg-[#F23645]/15 text-[#F23645]'
                                  : 'bg-slate-200 dark:bg-[#2A2E39] text-slate-500'
                            }`}
                          >
                            {r.signalBias}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'tester' && (
            <div className="h-full flex flex-col overflow-hidden">
              <div className="px-4 py-1.5 border-b border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#181C27] flex items-center justify-between gap-2 shrink-0 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTesterSubTab('overview')}
                    className={`px-2 py-0.5 rounded font-medium ${
                      testerSubTab === 'overview'
                        ? 'bg-[#2962FF] text-white'
                        : 'text-slate-600 dark:text-[#B2B5BE] hover:bg-slate-200 dark:hover:bg-[#2A2E39]'
                    }`}
                  >
                    Overview
                  </button>
                  <button
                    type="button"
                    onClick={() => setTesterSubTab('log')}
                    className={`px-2 py-0.5 rounded font-medium inline-flex items-center gap-1 ${
                      testerSubTab === 'log'
                        ? 'bg-[#2962FF] text-white'
                        : 'text-slate-600 dark:text-[#B2B5BE] hover:bg-slate-200 dark:hover:bg-[#2A2E39]'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    Execution Log ({latestBacktest?.trades.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTesterSubTab('history')}
                    className={`px-2 py-0.5 rounded font-medium inline-flex items-center gap-1 ${
                      testerSubTab === 'history'
                        ? 'bg-[#2962FF] text-white'
                        : 'text-slate-600 dark:text-[#B2B5BE] hover:bg-slate-200 dark:hover:bg-[#2A2E39]'
                    }`}
                  >
                    <History className="w-3 h-3" />
                    History ({backtestHistory.length})
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {latestBacktest && onToggleBacktestOverlay && (
                    <button
                      type="button"
                      onClick={() => onToggleBacktestOverlay(!overlayBacktestOnChart, latestBacktest)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium inline-flex items-center gap-1 border ${
                        overlayBacktestOnChart
                          ? 'border-[#2962FF] bg-[#2962FF]/15 text-[#2962FF]'
                          : 'border-slate-300 dark:border-[#363A45] text-slate-600 dark:text-[#B2B5BE] hover:border-[#2962FF]'
                      }`}
                    >
                      {overlayBacktestOnChart ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      {overlayBacktestOnChart ? 'Hide Chart Overlays' : 'Show on Chart'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenFullBacktester()}
                    className="px-2.5 py-0.5 text-[11px] rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white cursor-pointer"
                  >
                    Open Full Backtester
                  </button>
                </div>
              </div>

              {testerSubTab === 'log' ? (
                <div className="flex-1 flex flex-col overflow-hidden">
                  {!latestBacktest ? (
                    <div className="flex-1 flex items-center justify-center text-xs text-slate-500 dark:text-[#787B86] px-4">
                      Run a backtest via AI Copilot or the Full Backtester to view the trade-by-trade Execution Log and download the .log file.
                    </div>
                  ) : (
                    <>
                      <div className="px-3 py-1.5 border-b border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
                        <div className="flex items-center gap-2 min-w-0 font-mono text-slate-600 dark:text-[#B2B5BE]">
                          <span className="font-sans font-semibold text-slate-900 dark:text-white truncate">
                            {latestBacktest.strategyName}
                          </span>
                          <span>
                            · ${latestBacktest.initialCapital.toLocaleString()} → ${latestBacktest.finalEquity.toLocaleString()}
                          </span>
                          <span>· {latestBacktest.windowStart || '—'} to {latestBacktest.windowEnd || '—'}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setLogViewMode((m) => (m === 'structured' ? 'raw' : 'structured'))
                            }
                            className="px-2 py-0.5 rounded border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] inline-flex items-center gap-1"
                          >
                            <FileText className="w-3 h-3" />
                            {logViewMode === 'structured' ? 'Raw .log File' : 'Trade Cards'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(
                                  formatBacktestExecutionLog(latestBacktest),
                                );
                                setLogCopied(true);
                                setTimeout(() => setLogCopied(false), 1800);
                              } catch {
                                // ignore clipboard fallback
                              }
                            }}
                            className="px-2 py-0.5 rounded border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] inline-flex items-center gap-1"
                          >
                            {logCopied ? (
                              <Check className="w-3 h-3 text-[#089981]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {logCopied ? 'Copied' : 'Copy Log'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadExecutionLogFile(
                                buildExecutionLogFilename(
                                  'backtest-log',
                                  latestBacktest.symbol,
                                  latestBacktest.timeframe,
                                ),
                                formatBacktestExecutionLog(latestBacktest),
                              )
                            }
                            className="px-2 py-0.5 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            Download .log
                          </button>
                        </div>
                      </div>
                      <div className="flex-1 overflow-auto p-2">
                        {logViewMode === 'raw' ? (
                          <pre className="p-2.5 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-[10.5px] leading-relaxed font-mono text-slate-800 dark:text-[#D1D4DC] whitespace-pre overflow-x-auto">
                            {formatBacktestExecutionLog(latestBacktest)}
                          </pre>
                        ) : latestBacktest.trades.length === 0 ? (
                          <div className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-xs text-slate-600 dark:text-[#B2B5BE] space-y-1">
                            <div className="font-medium text-slate-900 dark:text-white">
                              0 trades executed across {latestBacktest.barsEvaluated ?? 0} bars.
                            </div>
                            <div>{latestBacktest.diagnostics?.summary || latestBacktest.verdictReason}</div>
                          </div>
                        ) : (
                          <div className="border border-slate-200 dark:border-[#2A2E39] rounded bg-white dark:bg-[#1E222D] divide-y divide-slate-200 dark:divide-[#2A2E39]">
                            {latestBacktest.trades.map((t, idx) => {
                              const isExpanded = expandedLogTradeId === t.id;
                              const entryDt = new Date(t.entryTime * 1000)
                                .toISOString()
                                .slice(0, 16)
                                .replace('T', ' ');
                              const exitDt = new Date(t.exitTime * 1000)
                                .toISOString()
                                .slice(0, 16)
                                .replace('T', ' ');
                              return (
                                <div key={t.id}>
                                  <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums hover:bg-slate-50 dark:hover:bg-[#262B38]">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedLogTradeId(isExpanded ? null : t.id)
                                      }
                                      className="flex-1 flex items-center gap-2 text-left min-w-0"
                                    >
                                      {isExpanded ? (
                                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                      )}
                                      <span className="text-slate-400">#{idx + 1}</span>
                                      <span
                                        className={`font-semibold ${
                                          t.side === 'LONG' ? 'text-[#089981]' : 'text-[#F23645]'
                                        }`}
                                      >
                                        {t.side}
                                      </span>
                                      <span className="text-slate-600 dark:text-[#B2B5BE] whitespace-nowrap">
                                        {entryDt}
                                      </span>
                                      <span className="text-slate-900 dark:text-white whitespace-nowrap">
                                        {t.entryPrice} → {t.exitPrice}
                                      </span>
                                      <span className="text-slate-500 font-sans truncate">
                                        {t.exitReason}
                                        {t.zoneLabel ? ` · ${t.zoneLabel}` : ''}
                                      </span>
                                    </button>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span
                                        className={
                                          t.pnl >= 0
                                            ? 'text-[#089981] font-semibold'
                                            : 'text-[#F23645] font-semibold'
                                        }
                                      >
                                        {t.pnl >= 0 ? `+$${t.pnl.toFixed(2)}` : `-$${Math.abs(t.pnl).toFixed(2)}`} ({t.rMultiple >= 0 ? `+${t.rMultiple}R` : `${t.rMultiple}R`})
                                      </span>
                                      {onInspectBacktestTrade && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onInspectBacktestTrade(
                                              latestBacktest.symbol,
                                              latestBacktest.timeframe,
                                              t.entryTime,
                                              latestBacktest,
                                            )
                                          }
                                          className="px-1.5 py-0.5 rounded bg-[#2962FF]/15 text-[#2962FF] hover:bg-[#2962FF] hover:text-white font-sans text-[10px]"
                                        >
                                          Chart
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  {isExpanded && (
                                    <div className="px-4 py-2 bg-slate-50 dark:bg-[#131722] border-t border-slate-200 dark:border-[#2A2E39] space-y-1.5 text-[11px]">
                                      <div className="font-mono text-slate-600 dark:text-[#B2B5BE]">
                                        Entry {t.entryPrice} ({entryDt} UTC) · Exit {t.exitPrice} ({exitDt} UTC) · SL {t.stopLoss} · TP {t.takeProfit} · Qty {t.quantity ?? '—'} · Risk {t.riskAmount !== undefined ? `$${t.riskAmount.toFixed(2)}` : '—'} · HTF {(t.htfBiasAtEntry || '—').toUpperCase()} · Session {t.session.toUpperCase()}
                                      </div>
                                      <div className="text-slate-800 dark:text-[#D1D4DC]">
                                        {t.comprehension?.summary || t.explanation || t.signalRule}
                                      </div>
                                      {t.comprehension?.ruleChecks && t.comprehension.ruleChecks.length > 0 && (
                                        <div className="space-y-0.5 pt-0.5">
                                          {t.comprehension.ruleChecks.map((rc) => (
                                            <div key={rc.id} className="flex items-start gap-1.5 text-[10.5px]">
                                              <span
                                                className={`px-1 rounded font-mono font-semibold shrink-0 ${
                                                  rc.status === 'PASS'
                                                    ? 'bg-[#089981]/15 text-[#089981]'
                                                    : rc.status === 'WARN'
                                                      ? 'bg-[#F59E0B]/15 text-[#D97706]'
                                                      : 'bg-[#F23645]/15 text-[#F23645]'
                                                }`}
                                              >
                                                {rc.status}
                                              </span>
                                              <span className="text-slate-600 dark:text-[#B2B5BE]">
                                                <strong className="text-slate-900 dark:text-white">{rc.rule}:</strong> {rc.evidence}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                      {t.trailingUpdates && t.trailingUpdates.length > 0 && (
                                        <div className="text-[10.5px] font-mono text-[#2962FF]">
                                          Trailing SL Updates: {t.trailingUpdates.map((u) => `${u.previousSl}→${u.newSl} (${u.currentR}R)`).join(' · ')}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : testerSubTab === 'history' ? (
                <div className="flex-1 overflow-auto">
                  {backtestHistory.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-[#787B86] px-4">
                      Completed backtest sessions are archived here automatically with strategy version, configuration, trades, and metrics.
                    </div>
                  ) : (
                    <table className="w-full min-w-[700px] text-left text-xs">
                      <thead className="sticky top-0 bg-slate-100 dark:bg-[#181C27] text-[10px] font-mono uppercase text-slate-500 dark:text-[#787B86]">
                        <tr>
                          <th className="px-3 py-1.5">Strategy &amp; Ver</th>
                          <th className="px-3 py-1.5">Instrument / TF</th>
                          <th className="px-3 py-1.5">Return</th>
                          <th className="px-3 py-1.5">Win Rate</th>
                          <th className="px-3 py-1.5">PF</th>
                          <th className="px-3 py-1.5">Trades</th>
                          <th className="px-3 py-1.5">Date</th>
                          <th className="px-3 py-1.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#2A2E39] font-mono tabular-nums">
                        {backtestHistory.map((run) => {
                          const isSelectedRun = latestBacktest?.id === run.id;
                          return (
                            <tr
                              key={run.id}
                              className={
                                isSelectedRun
                                  ? 'bg-[#2962FF]/8'
                                  : 'hover:bg-slate-50 dark:hover:bg-[#1E222D]'
                              }
                            >
                              <td className="px-3 py-1.5 font-sans font-medium text-slate-900 dark:text-white">
                                {run.strategyName}{' '}
                                <span className="text-[10px] font-mono text-slate-500">
                                  v{run.strategyVersion || 1}
                                </span>
                              </td>
                              <td className="px-3 py-1.5 text-slate-600 dark:text-[#B2B5BE]">
                                {run.symbol.split(':')[1] || run.symbol} · {run.timeframe.toUpperCase()}
                              </td>
                              <td
                                className={`px-3 py-1.5 font-semibold ${
                                  run.totalReturnPct >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                                }`}
                              >
                                {run.totalReturnPct >= 0 ? '+' : ''}
                                {run.totalReturnPct}%
                              </td>
                              <td className="px-3 py-1.5">{run.winRate}%</td>
                              <td className="px-3 py-1.5">{run.profitFactor}</td>
                              <td className="px-3 py-1.5">{run.totalTrades}</td>
                              <td className="px-3 py-1.5 text-[10.5px] text-slate-500">
                                {run.createdAt ? new Date(run.createdAt).toLocaleDateString() : '—'}
                              </td>
                              <td className="px-3 py-1.5 text-right whitespace-nowrap space-x-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectHistoricalBacktest?.(run, false);
                                    setTesterSubTab('overview');
                                  }}
                                  className="px-2 py-0.5 rounded border border-slate-300 dark:border-[#363A45] text-[10.5px] font-sans text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF]"
                                >
                                  Review
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSelectHistoricalBacktest?.(run, true)}
                                  className="px-2 py-0.5 rounded bg-[#2962FF]/15 text-[#2962FF] hover:bg-[#2962FF] hover:text-white text-[10.5px] font-sans"
                                >
                                  Overlay
                                </button>
                                {onDeleteHistoricalBacktest && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteHistoricalBacktest(run.id)}
                                    title="Delete historical backtest"
                                    className="p-0.5 text-slate-400 hover:text-[#F23645] align-middle"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 inline" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div className="flex-1 p-4 overflow-auto flex flex-col justify-between">
                  {latestBacktest ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {latestBacktest.strategyName}
                          </span>{' '}
                          <span className="font-mono text-slate-500 dark:text-[#787B86]">
                            v{latestBacktest.strategyVersion || 1} · {latestBacktest.symbol} ({latestBacktest.timeframe.toUpperCase()})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(['1Y', '2Y', '3Y'] as const).map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => onOpenFullBacktester(preset)}
                              className="px-2 py-1 text-[11px] font-mono rounded border border-slate-300 dark:border-[#363A45] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF] transition-colors cursor-pointer"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-3 font-mono tabular-nums text-xs">
                        <div className="p-2.5 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D]">
                          <div className="text-[10px] text-slate-500">NET RETURN</div>
                          <div
                            className={`text-sm font-semibold ${
                              latestBacktest.totalReturnPct >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                            }`}
                          >
                            {latestBacktest.totalReturnPct >= 0 ? '+' : ''}
                            {latestBacktest.totalReturnPct}%
                          </div>
                        </div>
                        <div className="p-2.5 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D]">
                          <div className="text-[10px] text-slate-500">WIN RATE</div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {latestBacktest.winRate}%
                          </div>
                        </div>
                        <div className="p-2.5 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D]">
                          <div className="text-[10px] text-slate-500">PROFIT FACTOR</div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {latestBacktest.profitFactor}
                          </div>
                        </div>
                        <div className="p-2.5 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D]">
                          <div className="text-[10px] text-slate-500">MAX DD</div>
                          <div className="text-sm font-semibold text-[#F23645]">
                            -{latestBacktest.maxDrawdownPct}%
                          </div>
                        </div>
                        <div className="p-2.5 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D]">
                          <div className="text-[10px] text-slate-500">VERDICT</div>
                          <div className="text-sm font-semibold text-[#2962FF]">
                            {latestBacktest.verdict}
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#B2B5BE]">
                        {latestBacktest.verdictReason}
                      </p>
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-[#787B86]">
                      <Activity className="w-5 h-5 text-[#2962FF]" />
                      <span>No backtest selected. Run a new multi-year test or review saved History:</span>
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {(['1Y', '2Y', '3Y'] as const).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => onOpenFullBacktester(preset)}
                            className="px-3 py-1.5 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white font-medium cursor-pointer"
                          >
                            Run {preset} Backtest
                          </button>
                        ))}
                        {backtestHistory.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setTesterSubTab('history')}
                            className="px-3 py-1.5 rounded border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF] cursor-pointer"
                          >
                            Open History ({backtestHistory.length})
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'trading' && (
            <div className="h-full flex flex-col overflow-hidden">
              {/* TradingView-style Authorized Broker Connection Bar */}
              <div className="px-3 py-1.5 border-b border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#181C27] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    {activeBrokerProfile ? (
                      <BrokerBadge broker={activeBrokerProfile} size="xs" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[#089981]" />
                    )}
                    {activeBrokerProfile?.name || 'StratView Paper Trading'}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-[#787B86] truncate hidden sm:inline">
                    {activeBrokerProfile?.statusDetail || 'Connected · Simulated execution using live market quotes'}
                  </span>
                  <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2962FF]/10 text-[#2962FF] text-[10.5px] font-medium">
                    {Math.max(0, assetSupportedMatches.length - 1)} brokers support {shortActiveTicker} ({activeAssetClass})
                  </span>
                  {activeBrokerProfile?.balance !== undefined && activeBrokerProfile.id !== 'paper' && (
                    <span className="font-mono text-[11px] text-[#089981]">
                      Bal: ${activeBrokerProfile.balance.toLocaleString()} {activeBrokerProfile.currency || 'USD'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowBrokerDrawer((v) => !v)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-[#363A45] text-[11px] font-medium text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Link2 className="w-3 h-3" />
                  {showBrokerDrawer
                    ? 'Back to Positions'
                    : `Brokers & Feeds (${Math.max(0, assetSupportedMatches.length - 1)} for ${shortActiveTicker})`}
                </button>
              </div>

              {showBrokerDrawer ? (
                <div className="flex-1 overflow-auto p-3 space-y-3">
                  {/* Broker Filter Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1 flex-wrap">
                      {(
                        [
                          ['asset', `Supports ${shortActiveTicker} (${assetSupportedMatches.length})`],
                          ['region', `My Region · ${userRegionLabel}`],
                          ['all', `All Brokers (${brokers.length})`],
                          ['connected', `Connected (${brokers.filter((b) => b.connected).length})`],
                        ] as const
                      ).map(([tabId, label]) => (
                        <button
                          key={tabId}
                          type="button"
                          onClick={() => setBrokerFilterTab(tabId)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                            brokerFilterTab === tabId
                              ? 'bg-[#2962FF] text-white'
                              : 'bg-slate-100 dark:bg-[#2A2E39] text-slate-700 dark:text-[#D1D4DC] hover:bg-slate-200 dark:hover:bg-[#363A45]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[10.5px] text-slate-500 dark:text-[#787B86] inline-flex items-center gap-1">
                      <Globe2 className="w-3 h-3" />
                      Active Asset: <strong className="text-slate-700 dark:text-white">{activeSymbol}</strong> ({activeAssetClass})
                    </span>
                  </div>

                  {partnerInfoBroker && (
                    <div className="p-3 rounded-md border border-[#2962FF]/40 bg-[#2962FF]/5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <BrokerBadge broker={partnerInfoBroker} size="md" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {partnerInfoBroker.name} — TradingView Partner Broker ({partnerInfoBroker.exchangeCode})
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-[#B2B5BE]">
                            Supports {partnerInfoBroker.supportedInstrumentTypes.join(', ')} · Regions:{' '}
                            {partnerInfoBroker.regions.join(', ')}. Open your official {partnerInfoBroker.shortName} account or trade {shortActiveTicker} immediately using live market data in Paper Mode.
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectBroker?.(partnerInfoBroker.id);
                            onSelectSymbol(`${partnerInfoBroker.exchangeCode}:${shortActiveTicker}`);
                            setPartnerInfoBroker(null);
                            setShowBrokerDrawer(false);
                          }}
                          className="px-2.5 py-1 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white font-medium text-[11px] cursor-pointer"
                        >
                          Trade {shortActiveTicker} (Paper + {partnerInfoBroker.shortName} Feed)
                        </button>
                        {partnerInfoBroker.tradeUrl && (
                          <a
                            href={partnerInfoBroker.tradeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF] font-medium text-[11px] inline-flex items-center gap-1"
                          >
                            <span>Open {partnerInfoBroker.shortName}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setPartnerInfoBroker(null)}
                          className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  )}

                  {connectingBroker && (
                    <form
                      onSubmit={handleBrokerConnectSubmit}
                      className="p-3 rounded-md border border-[#2962FF]/40 bg-[#2962FF]/5 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                          <BrokerBadge broker={connectingBroker} size="sm" />
                          Authorize {connectingBroker.name} (Verified against Live Broker API)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setConnectingBroker(null);
                            setBrokerError(null);
                          }}
                          className="text-slate-500 hover:text-slate-900 dark:hover:text-white text-[11px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(connectingBroker.requiresCredentials || []).map((field) => (
                          <label key={field.key} className="space-y-1">
                            <span className="block text-[10.5px] text-slate-600 dark:text-[#B2B5BE]">
                              {field.label}
                            </span>
                            <input
                              type={field.secret ? 'password' : 'text'}
                              value={brokerCreds[field.key] || ''}
                              onChange={(e) =>
                                setBrokerCreds((prev) => ({ ...prev, [field.key]: e.target.value }))
                              }
                              placeholder={field.placeholder}
                              className="w-full px-2 py-1 rounded border border-slate-300 dark:border-[#363A45] bg-white dark:bg-[#131722] text-slate-900 dark:text-white font-mono text-[11px]"
                            />
                          </label>
                        ))}
                      </div>
                      {brokerError && <div className="text-[11px] text-[#F23645]">{brokerError}</div>}
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={brokerBusy}
                          className="px-3 py-1 rounded bg-[#2962FF] hover:bg-[#1E53E5] disabled:opacity-60 text-white font-medium text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {brokerBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                          {brokerBusy ? 'Verifying with Broker…' : 'Verify & Connect'}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {displayedBrokers.map((b) => {
                      const isSelected = b.id === selectedBrokerId;
                      const supportsActive = assetSupportedBrokerIds.has(b.id);
                      return (
                        <div
                          key={b.id}
                          className={`p-2.5 rounded-md border text-xs space-y-1.5 ${
                            isSelected
                              ? 'border-[#2962FF] bg-[#2962FF]/5'
                              : 'border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <BrokerBadge broker={b} size="sm" />
                              <span className="font-semibold text-slate-900 dark:text-white truncate">
                                {b.name}
                              </span>
                            </div>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono shrink-0 ${
                                b.connected
                                  ? 'bg-[#089981]/15 text-[#089981]'
                                  : b.executionMode === 'rest_api'
                                    ? 'bg-[#2962FF]/12 text-[#2962FF]'
                                    : 'bg-slate-200 dark:bg-[#2A2E39] text-slate-600 dark:text-[#B2B5BE]'
                              }`}
                            >
                              {b.connected
                                ? b.executionMode === 'data_only'
                                  ? 'FEED LIVE'
                                  : 'CONNECTED'
                                : b.executionMode === 'rest_api'
                                  ? 'DIRECT API'
                                  : 'PARTNER'}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-[#787B86] line-clamp-2">
                            {b.statusDetail}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {b.supportedInstrumentTypes.slice(0, 4).map((t) => (
                              <span
                                key={t}
                                className={`px-1.5 py-0.2 rounded text-[9px] font-mono uppercase ${
                                  t === activeAssetClass
                                    ? 'bg-[#2962FF]/15 text-[#2962FF] font-semibold'
                                    : 'bg-slate-100 dark:bg-[#2A2E39] text-slate-500 dark:text-[#9598A1]'
                                }`}
                              >
                                {t}
                              </span>
                            ))}
                            {b.regionEligible === false && userRegion !== 'GLOBAL' && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-medium bg-amber-500/12 text-amber-600 dark:text-amber-400">
                                Non-{userRegion}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between pt-1 gap-1">
                            <span className="text-[10px] font-mono text-slate-400 truncate max-w-[100px]">
                              {b.exchangeCode}
                            </span>
                            {b.executionMode === 'rest_api' ? (
                              b.connected ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSelectBroker?.(b.id);
                                      if (supportsActive && b.id !== 'paper') {
                                        onSelectSymbol(`${b.exchangeCode}:${shortActiveTicker}`);
                                      }
                                    }}
                                    className="px-2 py-0.5 rounded bg-[#2962FF] text-white text-[10.5px] cursor-pointer"
                                  >
                                    {isSelected ? 'Active' : 'Trade'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleBrokerDisconnect(b.id)}
                                    className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-[#363A45] text-[10.5px] text-slate-500 hover:text-[#F23645] cursor-pointer"
                                  >
                                    Disconnect
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConnectingBroker(b);
                                    setPartnerInfoBroker(null);
                                    setBrokerCreds({});
                                    setBrokerError(null);
                                  }}
                                  className="px-2 py-0.5 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white text-[10.5px] cursor-pointer"
                                >
                                  Connect
                                </button>
                              )
                            ) : b.executionMode === 'partner_portal' ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPartnerInfoBroker(b);
                                    setConnectingBroker(null);
                                  }}
                                  className={`px-2 py-0.5 rounded text-[10.5px] cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#2962FF] text-white'
                                      : 'border border-[#2962FF]/40 bg-[#2962FF]/10 text-[#2962FF] hover:bg-[#2962FF] hover:text-white'
                                  }`}
                                >
                                  {isSelected ? 'Active' : 'Connect / Trade'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectBroker?.(b.id);
                                  if (supportsActive && b.id !== 'paper') {
                                    onSelectSymbol(`${b.exchangeCode}:${shortActiveTicker}`);
                                  }
                                }}
                                className={`px-2 py-0.5 rounded text-[10.5px] cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#2962FF] text-white'
                                    : 'border border-slate-300 dark:border-[#363A45] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF]'
                                }`}
                              >
                                {isSelected ? 'Active' : 'Select'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex-1 overflow-auto">
                  {openTrades.length === 0 && pendingOrders.length === 0 ? (
                    <div className="h-full flex items-center justify-center px-4 text-center text-xs text-slate-500 dark:text-[#787B86]">
                      No open positions or pending orders. Click BUY/SELL on the chart, use the Order Ticket, or convert a Long/Short Position drawing.
                    </div>
                  ) : (
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="sticky top-0 bg-slate-100 dark:bg-[#181C27] text-[10px] font-mono uppercase text-slate-500 dark:text-[#787B86]">
                        <tr>
                          <th className="px-3 py-1.5">Symbol</th>
                          <th className="px-3 py-1.5">Type / Side</th>
                          <th className="px-3 py-1.5">Qty</th>
                          <th className="px-3 py-1.5">Entry</th>
                          <th className="px-3 py-1.5">Mark</th>
                          <th className="px-3 py-1.5">SL / TP</th>
                          <th className="px-3 py-1.5">Unrealized</th>
                          <th className="px-3 py-1.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#2A2E39] font-mono tabular-nums">
                    {openTrades.map((t) => {
                      const mark = currentPrices[t.symbol] ?? t.entryPrice;
                      const uPnl = Number(
                        ((t.side === 'LONG' ? mark - t.entryPrice : t.entryPrice - mark) * t.quantity).toFixed(2),
                      );
                      return (
                        <tr key={t.id}>
                          <td className="px-3 py-1.5 font-semibold text-slate-900 dark:text-white">
                            {t.symbol}
                          </td>
                          <td
                            className={`px-3 py-1.5 font-semibold ${
                              t.side === 'LONG' ? 'text-[#089981]' : 'text-[#F23645]'
                            }`}
                          >
                            {t.side}
                          </td>
                          <td className="px-3 py-1.5">{t.quantity}</td>
                          <td className="px-3 py-1.5">{t.entryPrice}</td>
                          <td className="px-3 py-1.5">{mark}</td>
                          <td className="px-3 py-1.5 text-[11px]">
                            <span className="text-[#F23645]">{t.stopLoss > 0 ? t.stopLoss : '—'}</span> /{' '}
                            <span className="text-[#089981]">{t.takeProfit > 0 ? t.takeProfit : '—'}</span>
                          </td>
                          <td
                            className={`px-3 py-1.5 font-semibold ${
                              uPnl >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                            }`}
                          >
                            {uPnl >= 0 ? '+' : ''}${uPnl.toFixed(2)}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => onCloseTrade(t, mark)}
                              className="px-2 py-0.5 text-[11px] rounded border border-[#F23645]/40 text-[#F23645] hover:bg-[#F23645] hover:text-white cursor-pointer"
                            >
                              Close
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {pendingOrders.map((o) => {
                      const mark = currentPrices[o.symbol] ?? o.entryPrice;
                      return (
                        <tr key={o.id} className="bg-[#2962FF]/[0.03]">
                          <td className="px-3 py-1.5 font-semibold text-slate-900 dark:text-white">
                            {o.symbol}
                          </td>
                          <td
                            className={`px-3 py-1.5 font-semibold ${
                              o.side === 'LONG' ? 'text-[#2962FF]' : 'text-[#F23645]'
                            }`}
                          >
                            {o.side === 'LONG' ? 'BUY' : 'SELL'} {o.orderType}
                          </td>
                          <td className="px-3 py-1.5">{o.quantity}</td>
                          <td className="px-3 py-1.5">{o.entryPrice}</td>
                          <td className="px-3 py-1.5">{mark}</td>
                          <td className="px-3 py-1.5 text-[11px]">
                            <span className="text-[#F23645]">{o.stopLoss > 0 ? o.stopLoss : '—'}</span> /{' '}
                            <span className="text-[#089981]">{o.takeProfit > 0 ? o.takeProfit : '—'}</span>
                          </td>
                          <td className="px-3 py-1.5 text-[11px] text-[#787B86]">PENDING</td>
                          <td className="px-3 py-1.5 text-right">
                            {onCancelPendingOrder && (
                              <button
                                type="button"
                                onClick={() => onCancelPendingOrder(o.id)}
                                className="px-2 py-0.5 text-[11px] rounded border border-slate-300 dark:border-[#363A45] text-[#787B86] hover:bg-[#F23645] hover:border-[#F23645] hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
