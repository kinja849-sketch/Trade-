import { AreaSeries, ColorType, createChart, type UTCTimestamp } from 'lightweight-charts';
import { Check, CheckCircle2, ChevronDown, ChevronRight, Copy, Download, FileText, Loader2, Play, ShieldAlert, TrendingUp } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  buildExecutionLogFilename,
  downloadExecutionLogFile,
  formatBacktestExecutionLog,
} from '../lib/backtestLogFormatter';
import {
  TIMEFRAME_GROUPS,
  type BacktestLifecycleState,
  type BacktestResult,
  type Timeframe,
  type TradingSettings,
  type TradingStrategy,
  type TradingViewSymbolMeta,
} from '../types/trading';

export type BacktestRangePreset = '1M' | '2M' | '6M' | '1Y' | '2Y' | '3Y' | '5Y' | 'ALL' | 'CUSTOM';

const BACKTEST_RANGE_PRESETS: Array<{ id: Exclude<BacktestRangePreset, 'CUSTOM'>; label: string }> = [
  { id: '1M', label: '1M' },
  { id: '2M', label: '2M' },
  { id: '6M', label: '6M' },
  { id: '1Y', label: '1Y' },
  { id: '2Y', label: '2Y' },
  { id: '3Y', label: '3Y' },
  { id: '5Y', label: '5Y' },
  { id: 'ALL', label: 'All' },
];

export function computeBacktestPresetDates(
  preset: Exclude<BacktestRangePreset, 'CUSTOM'>,
  nowDate: Date = new Date(),
): { startDate: string; endDate: string } {
  if (preset === 'ALL') return { startDate: '', endDate: '' };
  const end = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()));
  const start = new Date(end.getTime());
  if (preset === '1M') start.setUTCMonth(start.getUTCMonth() - 1);
  else if (preset === '2M') start.setUTCMonth(start.getUTCMonth() - 2);
  else if (preset === '6M') start.setUTCMonth(start.getUTCMonth() - 6);
  else if (preset === '1Y') start.setUTCFullYear(start.getUTCFullYear() - 1);
  else if (preset === '2Y') start.setUTCFullYear(start.getUTCFullYear() - 2);
  else if (preset === '3Y') start.setUTCFullYear(start.getUTCFullYear() - 3);
  else if (preset === '5Y') start.setUTCFullYear(start.getUTCFullYear() - 5);
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

interface BacktesterViewProps {
  strategies: TradingStrategy[];
  symbols: TradingViewSymbolMeta[];
  selectedStrategyId: string;
  selectedSymbol: string;
  selectedTimeframe?: Timeframe;
  initialRangePreset?: Exclude<BacktestRangePreset, 'CUSTOM'>;
  settings: TradingSettings;
  defaultInitialCapital?: number;
  defaultRiskPerTradePct?: number;
  lifecycleState?: BacktestLifecycleState;
  lifecycleError?: string | null;
  darkMode: boolean;
  latestResult: BacktestResult | null;
  backtestHistory?: BacktestResult[];
  onSelectHistoricalBacktest?: (bt: BacktestResult, showOnChart?: boolean) => void;
  onDeleteHistoricalBacktest?: (backtestId: string) => void;
  onRunBacktest: (params: {
    strategy: TradingStrategy;
    symbol: string;
    timeframe: Timeframe;
    initialCapital: number;
    enforceSessionSchedule: boolean;
    riskPerTradePct?: number;
    configSourceOfTruth?: 'user_profile' | 'manual_override' | 'chat_override' | 'default';
    startDate?: string;
    endDate?: string;
  }) => Promise<BacktestResult>;
  onRetryAutoBacktest?: () => void;
  onDeployStrategyToWorkspace: (strategyId: string, symbol: string, timeframe: Timeframe) => void;
  onWatchBacktestReplay?: (opts: {
    strategyId: string;
    symbol: string;
    timeframe: Timeframe;
    startDate?: string;
    endDate?: string;
    plannedTrades?: import('../types/trading').BacktestTrade[];
  }) => void;
  onInspectTradeOnChart: (symbol: string, timeframe: Timeframe, timestamp: number, result: BacktestResult) => void;
  onOpenKnowledgeBase?: () => void;
}

export function BacktesterView({
  strategies,
  symbols,
  selectedStrategyId,
  selectedSymbol,
  selectedTimeframe = '4h',
  initialRangePreset = '1Y',
  settings,
  defaultInitialCapital = 10000,
  defaultRiskPerTradePct = 1,
  lifecycleState = 'idle',
  lifecycleError = null,
  darkMode,
  latestResult,
  backtestHistory = [],
  onSelectHistoricalBacktest,
  onDeleteHistoricalBacktest,
  onRunBacktest,
  onRetryAutoBacktest,
  onDeployStrategyToWorkspace,
  onWatchBacktestReplay,
  onInspectTradeOnChart,
  onOpenKnowledgeBase,
}: BacktesterViewProps) {
  const [strategyId, setStrategyId] = useState(selectedStrategyId || strategies[0]?.id || '');
  const [symbol, setSymbol] = useState(selectedSymbol);
  const [timeframe, setTimeframe] = useState<Timeframe>(selectedTimeframe);
  const [initialCapital, setInitialCapital] = useState(defaultInitialCapital);
  const [capitalCustomized, setCapitalCustomized] = useState(false);
  const [rangePreset, setRangePreset] = useState<BacktestRangePreset>(initialRangePreset);
  const [startDate, setStartDate] = useState(() => computeBacktestPresetDates(initialRangePreset).startDate);
  const [endDate, setEndDate] = useState(() => computeBacktestPresetDates(initialRangePreset).endDate);
  const [respectSchedule, setRespectSchedule] = useState(settings.enforceSessionSchedule);
  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<BacktestResult | null>(latestResult);
  const [showRawExecutionLog, setShowRawExecutionLog] = useState(false);
  const [expandedTradeId, setExpandedTradeId] = useState<string | null>(null);
  const [logCopied, setLogCopied] = useState(false);

  const equityChartRef = useRef<HTMLDivElement | null>(null);

  const applyRangePreset = (preset: Exclude<BacktestRangePreset, 'CUSTOM'>) => {
    const dates = computeBacktestPresetDates(preset);
    setRangePreset(preset);
    setStartDate(dates.startDate);
    setEndDate(dates.endDate);
  };

  useEffect(() => {
    if (selectedStrategyId) setStrategyId(selectedStrategyId);
  }, [selectedStrategyId]);

  useEffect(() => {
    if (selectedSymbol) setSymbol(selectedSymbol);
  }, [selectedSymbol]);

  useEffect(() => {
    if (selectedTimeframe) setTimeframe(selectedTimeframe);
  }, [selectedTimeframe]);

  useEffect(() => {
    applyRangePreset(initialRangePreset);
  }, [initialRangePreset]);

  useEffect(() => {
    if (!capitalCustomized) {
      setInitialCapital(defaultInitialCapital);
    }
  }, [defaultInitialCapital, capitalCustomized]);

  useEffect(() => {
    setRespectSchedule(settings.enforceSessionSchedule);
  }, [settings.enforceSessionSchedule]);

  useEffect(() => {
    if (latestResult) setResult(latestResult);
  }, [latestResult]);

  useEffect(() => {
    if (!result || !equityChartRef.current || result.equityCurve.length === 0) return;
    const el = equityChartRef.current;
    const chart = createChart(el, {
      width: el.clientWidth,
      height: 220,
      layout: {
        background: { type: ColorType.Solid, color: darkMode ? '#131722' : '#FFFFFF' },
        textColor: darkMode ? '#B2B5BE' : '#434651',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: {
          visible: false,
          color: 'transparent',
        },
        horzLines: {
          visible: true,
          color: darkMode ? 'rgba(42,46,57,0.35)' : 'rgba(226, 232, 240, 0.7)',
        },
      },
      rightPriceScale: { borderColor: darkMode ? '#2A2E39' : '#E2E8F0' },
      timeScale: { borderColor: darkMode ? '#2A2E39' : '#E2E8F0', timeVisible: true },
    });

    const isPositive = result.totalReturnPct >= 0;
    const area = chart.addSeries(AreaSeries, {
      lineColor: isPositive ? '#089981' : '#F23645',
      topColor: isPositive ? 'rgba(8, 153, 129, 0.28)' : 'rgba(242, 54, 69, 0.28)',
      bottomColor: isPositive ? 'rgba(8, 153, 129, 0.02)' : 'rgba(242, 54, 69, 0.02)',
      lineWidth: 2,
    });

    area.setData(
      result.equityCurve.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.equity,
      })),
    );
    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (equityChartRef.current) {
        chart.applyOptions({ width: equityChartRef.current.clientWidth });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [result, darkMode]);

  const activeStrategy = strategies.find((s) => s.id === strategyId) ?? strategies[0];

  const runWithCurrentControls = async () => {
    if (!activeStrategy) return;
    setErrorMsg(null);
    setIsRunning(true);
    try {
      const res = await onRunBacktest({
        strategy: activeStrategy,
        symbol,
        timeframe,
        initialCapital: Math.max(10, Number(initialCapital || defaultInitialCapital)),
        enforceSessionSchedule: respectSchedule,
        riskPerTradePct: defaultRiskPerTradePct,
        configSourceOfTruth: capitalCustomized ? 'manual_override' : 'user_profile',
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Backtest failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    await runWithCurrentControls();
  };

  return (
    <div className="h-full overflow-y-auto p-4 lg:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-[#2A2E39] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
            Multi-Year Historical Backtester
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#787B86] mt-1">
            Validate strategies derived from uploaded materials or chat instructions across deep historical market data (back to 1998 on Daily/Weekly/Monthly) and inspect trades directly on the chart.
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <form
        onSubmit={handleRun}
        className="border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] rounded-md p-4 space-y-3"
      >
        {/* Multi-Year Lookback Period Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-[#2A2E39]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-[#B2B5BE] mr-1">
              Backtest Period:
            </span>
            {BACKTEST_RANGE_PRESETS.map((p) => {
              const active = rangePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyRangePreset(p.id)}
                  className={`px-2.5 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2962FF] text-white font-semibold shadow-xs'
                      : 'bg-slate-100 dark:bg-[#131722] text-slate-700 dark:text-[#D1D4DC] border border-slate-200 dark:border-[#2A2E39] hover:border-[#2962FF] hover:text-[#2962FF]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
            {rangePreset === 'CUSTOM' && (
              <span className="px-2 py-0.5 text-[11px] font-mono rounded bg-[#2962FF]/15 text-[#2962FF]">
                Custom
              </span>
            )}
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-[#787B86]">
            {startDate && endDate
              ? `${startDate} → ${endDate}`
              : startDate
                ? `From ${startDate} to Latest`
                : 'Full Available History'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-3 items-end">
        <div className="lg:col-span-2 space-y-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-[#B2B5BE]">
            Strategy
          </label>
          <select
            value={activeStrategy?.id || ''}
            onChange={(e) => setStrategyId(e.target.value)}
            disabled={strategies.length === 0}
            className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
          >
            {strategies.length === 0 ? (
              <option value="">No strategy uploaded yet</option>
            ) : (
              strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.sourceLabel})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-[#B2B5BE]">
            Instrument
          </label>
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
          >
            {symbols.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-[#B2B5BE]">
            Timeframe
          </label>
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as Timeframe)}
            className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
          >
            {TIMEFRAME_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label} ({item.short})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-[#B2B5BE]">
              Capital ($)
            </label>
            {capitalCustomized && (
              <button
                type="button"
                onClick={() => {
                  setCapitalCustomized(false);
                  setInitialCapital(defaultInitialCapital);
                }}
                className="text-[10px] text-[#2962FF] hover:underline"
              >
                Use ${defaultInitialCapital.toLocaleString()}
              </button>
            )}
          </div>
          <input
            type="number"
            min={10}
            step={10}
            value={initialCapital}
            onChange={(e) => {
              setCapitalCustomized(true);
              setInitialCapital(Number(e.target.value));
            }}
            className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-[#B2B5BE]">
            From Date
          </label>
          <input
            type="date"
            min="1998-01-01"
            value={startDate}
            onChange={(e) => {
              setRangePreset('CUSTOM');
              setStartDate(e.target.value);
            }}
            className="w-full px-2.5 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-[#B2B5BE]">
            To Date
          </label>
          <input
            type="date"
            min="1998-01-01"
            value={endDate}
            onChange={(e) => {
              setRangePreset('CUSTOM');
              setEndDate(e.target.value);
            }}
            className="w-full px-2.5 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
          />
        </div>

        <div className="lg:col-span-2 flex flex-col gap-2">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-[#B2B5BE] cursor-pointer">
            <input
              type="checkbox"
              checked={respectSchedule}
              onChange={(e) => setRespectSchedule(e.target.checked)}
              className="rounded border-slate-400 accent-[#2962FF]"
            />
            Enforce Sessions & {settings.maxTradesPerDay}/day Cap
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              disabled={isRunning || !activeStrategy}
              className="flex-1 py-2 px-3 text-xs font-medium bg-[#2962FF] hover:bg-[#1E53E5] disabled:opacity-60 text-white rounded-md flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Run Backtest
            </button>
            {onWatchBacktestReplay && (
              <button
                type="button"
                disabled={isRunning || !activeStrategy}
                onClick={() => {
                  if (!activeStrategy) return;
                  onWatchBacktestReplay({
                    strategyId: activeStrategy.id,
                    symbol,
                    timeframe,
                    startDate: startDate || undefined,
                    endDate: endDate || undefined,
                  });
                }}
                title="Switch to chart and watch bars replay live as AI evaluates rules, checks Forex Factory news, and places trades"
                className="py-2 px-2.5 text-xs font-medium bg-[#089981] hover:bg-[#07826D] disabled:opacity-60 text-white rounded-md flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Bar Replay
              </button>
            )}
          </div>
        </div>
        </div>
      </form>

      {(errorMsg || (lifecycleState === 'failed' && lifecycleError)) && (
        <div className="text-xs text-[#F23645] border border-[#F23645]/40 bg-[#F23645]/10 rounded-md px-4 py-3 flex items-center justify-between gap-3">
          <span>{errorMsg || lifecycleError}</span>
          <button
            type="button"
            onClick={() => {
              if (errorMsg) void runWithCurrentControls();
              else onRetryAutoBacktest?.();
            }}
            className="px-2.5 py-1 rounded bg-[#F23645] hover:bg-[#d92d3b] text-white text-[11px] font-medium shrink-0 transition-colors"
          >
            Retry Backtest
          </button>
        </div>
      )}

      {!result ? (
        <div className="border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] rounded-md p-10 text-center space-y-3">
          <TrendingUp className="w-7 h-7 text-[#2962FF] mx-auto" />
          <div className="text-sm font-medium text-slate-900 dark:text-white">
            {strategies.length === 0
              ? 'Upload a trading PDF, book, or YouTube video to backtest your strategy'
              : 'Select a strategy and run a multi-year historical evaluation'}
          </div>
          <p className="text-xs text-slate-500 dark:text-[#787B86] max-w-md mx-auto">
            {strategies.length === 0
              ? 'Automated historical backtests evaluate rules extracted directly from your uploaded materials, or you can practice bar-by-bar directly on the chart with Replay.'
              : 'Results include equity curves, Sharpe ratio, max drawdown, Asian/London/New York session breakdown, and clickable trade markers on the TradingView chart.'}
          </p>
          {strategies.length === 0 && onOpenKnowledgeBase && (
            <button
              type="button"
              onClick={onOpenKnowledgeBase}
              className="px-4 py-2 text-xs font-medium rounded-md bg-[#2962FF] hover:bg-[#1E53E5] text-white transition-colors"
            >
              Upload Material in Knowledge Library
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Execution Config & Provenance Strip */}
          {result.configUsed && (
            <div className="border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#181C27] rounded-md px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-600 dark:text-[#B2B5BE]">
              <span>
                Capital: <strong className="text-slate-900 dark:text-white">${result.configUsed.initialCapital.toLocaleString()}</strong>
                {result.configUsed.sourceOfTruth ? ` (${result.configUsed.sourceOfTruth.replace('_', ' ')})` : ''}
              </span>
              <span>Risk/Trade: {result.configUsed.riskPerTradePct}%</span>
              <span>
                Sessions: {result.configUsed.enforceSessionSchedule ? result.configUsed.activeSessions.join(', ') : 'All 24/7'}
              </span>
              <span>
                Costs: {result.configUsed.commissionPct}% fee · {result.configUsed.slippageBps}bps slip · {result.configUsed.fillMode}
              </span>
              {result.htfDataStatus && (
                <span
                  className={
                    result.htfDataStatus.mode === 'unavailable'
                      ? 'text-[#F23645]'
                      : result.htfDataStatus.mode === 'resampled_causal_fallback'
                        ? 'text-[#F59E0B]'
                        : ''
                  }
                >
                  HTF: {result.htfDataStatus.detail}
                </span>
              )}
              {result.requestedWindow?.coverageNote && (
                <span className="text-[#F59E0B]">{result.requestedWindow.coverageNote}</span>
              )}
              {result.executionFingerprint && (
                <span className="ml-auto text-[10px] text-slate-400 dark:text-[#787B86]">
                  {result.executionFingerprint}
                </span>
              )}
            </div>
          )}

          {/* Reliability Verdict */}
          <div className="border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] rounded-md p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              {result.status !== 'BLOCKED' &&
              result.status !== 'FAILED' &&
              result.status !== 'INSUFFICIENT_DATA' &&
              result.verdict === 'RELIABLE' ? (
                <CheckCircle2 className="w-5 h-5 text-[#089981] shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    result.status !== 'BLOCKED' &&
                    result.status !== 'FAILED' &&
                    result.status !== 'INSUFFICIENT_DATA' &&
                    result.verdict === 'MODERATE'
                      ? 'text-[#F59E0B]'
                      : 'text-[#F23645]'
                  }`}
                />
              )}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase">
                  <span
                    className={
                      result.status === 'BLOCKED' ||
                      result.status === 'FAILED' ||
                      result.status === 'INSUFFICIENT_DATA'
                        ? 'text-[#F23645] font-semibold'
                        : result.verdict === 'RELIABLE'
                          ? 'text-[#089981] font-semibold'
                          : result.verdict === 'MODERATE'
                            ? 'text-[#F59E0B] font-semibold'
                            : 'text-[#F23645] font-semibold'
                    }
                  >
                    {result.status === 'BLOCKED'
                      ? 'Blocked: Execution Restricted'
                      : result.status === 'INSUFFICIENT_DATA'
                        ? 'Insufficient Historical Data'
                        : result.status === 'FAILED'
                          ? 'Execution Failed'
                          : `Verdict: ${result.verdict.replace('_', ' ')}`}
                  </span>
                  <span className="text-slate-500 dark:text-[#787B86]">
                    · {result.strategyName} · {result.symbol} ({result.timeframe.toUpperCase()})
                    {result.windowStart && result.windowEnd
                      ? ` · ${result.windowStart} → ${result.windowEnd}`
                      : ''}
                    {result.barsEvaluated ? ` · ${result.barsEvaluated.toLocaleString()} bars` : ''}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-[#D1D4DC]">
                  {result.verdictReason}
                </p>
              </div>
            </div>

            {result.status !== 'BLOCKED' && result.status !== 'FAILED' && result.status !== 'INSUFFICIENT_DATA' ? (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onWatchBacktestReplay && (
                  <button
                    type="button"
                    onClick={() =>
                      onWatchBacktestReplay({
                        strategyId: result.strategyId,
                        symbol: result.symbol,
                        timeframe: result.timeframe,
                        startDate: result.windowStart || startDate || undefined,
                        endDate: result.windowEnd || endDate || undefined,
                        plannedTrades: result.trades,
                      })
                    }
                    className="px-4 py-2 text-xs font-medium bg-[#2962FF] hover:bg-[#1E53E5] text-white rounded-md whitespace-nowrap transition-colors cursor-pointer"
                  >
                    Watch AI Bar Replay Live
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onDeployStrategyToWorkspace(result.strategyId, result.symbol, result.timeframe)
                  }
                  className="px-4 py-2 text-xs font-medium bg-[#089981] hover:bg-[#07826D] text-white rounded-md whitespace-nowrap transition-colors cursor-pointer"
                >
                  Load Strategy & Overlay Trades
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void runWithCurrentControls()}
                className="px-4 py-2 text-xs font-medium bg-[#2962FF] hover:bg-[#1E53E5] text-white rounded-md whitespace-nowrap shrink-0 transition-colors"
              >
                Re-check & Retry
              </button>
            )}
          </div>

          {/* KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#2A2E39]">
            {[
              {
                label: 'Net Return',
                value: `${result.totalReturnPct >= 0 ? '+' : ''}${result.totalReturnPct}%`,
                color: result.totalReturnPct >= 0 ? 'text-[#089981]' : 'text-[#F23645]',
              },
              {
                label: 'Final Equity',
                value: `$${result.finalEquity.toLocaleString()}`,
                color: 'text-slate-900 dark:text-white',
              },
              {
                label: 'Win Rate',
                value: `${result.winRate}%`,
                color: 'text-slate-900 dark:text-white',
              },
              {
                label: 'Profit Factor',
                value: String(result.profitFactor),
                color: result.profitFactor >= 1.3 ? 'text-[#089981]' : 'text-slate-900 dark:text-white',
              },
              {
                label: 'Max Drawdown',
                value: `-${result.maxDrawdownPct}%`,
                color: 'text-[#F23645]',
              },
              {
                label: 'Expectancy',
                value: `$${result.expectancyDollar}`,
                color: result.expectancyDollar >= 0 ? 'text-[#089981]' : 'text-[#F23645]',
              },
              {
                label: 'Sharpe Est.',
                value: String(result.sharpeRatio),
                color: 'text-slate-900 dark:text-white',
              },
              {
                label: 'Trades Executed',
                value: `${result.totalTrades} (${result.winningTrades}W/${result.losingTrades}L)`,
                color: 'text-slate-900 dark:text-white',
              },
            ].map((kpi) => (
              <div key={kpi.label} className="p-3 space-y-1">
                <div className="text-[11px] text-slate-500 dark:text-[#787B86]">{kpi.label}</div>
                <div className={`text-sm font-mono font-semibold tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          {/* Equity Curve & Session Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] rounded-md p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Historical Portfolio Equity Curve
                </span>
                <span className="font-mono text-slate-500 dark:text-[#787B86]">
                  Skipped: {result.skippedBySession} off-session · {result.skippedByDailyCap} daily cap
                </span>
              </div>
              <div ref={equityChartRef} className="w-full h-[220px]" />
            </div>

            <div className="lg:col-span-4 border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] rounded-md p-4 space-y-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Performance by Market Session
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-[#2A2E39] text-xs">
                {(
                  [
                    ['asian', 'Asian Session'],
                    ['london', 'London Session'],
                    ['new_york', 'New York Session'],
                    ['off_hours', 'Off-Hours / Daily'],
                  ] as const
                ).map(([key, label]) => {
                  const st = result.sessionBreakdown[key];
                  return (
                    <div key={key} className="py-2.5 flex items-center justify-between font-mono tabular-nums">
                      <div>
                        <div className="font-sans font-medium text-slate-800 dark:text-[#D1D4DC]">
                          {label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#787B86]">
                          {st.trades} trades · {st.winRate}% win
                        </div>
                      </div>
                      <div className={st.pnl >= 0 ? 'text-[#089981]' : 'text-[#F23645]'}>
                        {st.pnl >= 0 ? `+$${st.pnl}` : `-$${Math.abs(st.pnl)}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Trade-by-Trade Evaluation Table */}
          <div className="border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#2A2E39] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Individual Backtest Trades ({result.trades.length})
                </h3>
                {result.timeframeHierarchy && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#181C27] border border-slate-200 dark:border-[#2A2E39] text-[10px] font-mono text-slate-600 dark:text-[#B2B5BE]">
                    MTF: {result.timeframeHierarchy.biasTimeframe.toUpperCase()}
                    {result.timeframeHierarchy.setupTimeframe
                      ? ` → ${result.timeframeHierarchy.setupTimeframe.toUpperCase()}`
                      : ''}
                    {` → ${result.timeframeHierarchy.executionTimeframe.toUpperCase()}`}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-[#787B86] mr-1">
                  Expand any trade to inspect rule-by-rule execution log
                </span>
                <button
                  type="button"
                  onClick={() => setShowRawExecutionLog((v) => !v)}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-[#363A45] text-[11px] font-medium text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] inline-flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  {showRawExecutionLog ? 'Table View' : 'View .log File'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(formatBacktestExecutionLog(result));
                      setLogCopied(true);
                      setTimeout(() => setLogCopied(false), 1800);
                    } catch {
                      // ignore clipboard fallback
                    }
                  }}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-[#363A45] text-[11px] font-medium text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] inline-flex items-center gap-1"
                >
                  {logCopied ? <Check className="w-3 h-3 text-[#089981]" /> : <Copy className="w-3 h-3" />}
                  {logCopied ? 'Copied' : 'Copy Log'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadExecutionLogFile(
                      buildExecutionLogFilename('backtest-log', result.symbol, result.timeframe),
                      formatBacktestExecutionLog(result),
                    )
                  }
                  className="px-2.5 py-1 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white text-[11px] font-medium inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" />
                  Download .log
                </button>
              </div>
            </div>

            {showRawExecutionLog ? (
              <div className="p-3 bg-slate-50 dark:bg-[#131722]">
                <pre className="p-3 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-[11px] leading-relaxed font-mono text-slate-800 dark:text-[#D1D4DC] whitespace-pre overflow-x-auto max-h-[420px]">
                  {formatBacktestExecutionLog(result)}
                </pre>
              </div>
            ) : result.trades.length === 0 ? (
              <div className="p-5 space-y-3 text-xs text-slate-600 dark:text-[#B2B5BE]">
                <p>
                  {result.diagnostics?.summary ||
                    'No trades triggered under these parameters and session filters. Try relaxing session schedule enforcement or testing a 1H/15m timeframe.'}
                </p>
                {result.diagnostics && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                    <div className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#181C27] border border-slate-200 dark:border-[#2A2E39]">
                      <div className="text-slate-400 dark:text-[#787B86] text-[10px]">BARS</div>
                      <div className="text-slate-900 dark:text-white font-semibold">
                        {result.diagnostics.barsEvaluated}
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#181C27] border border-slate-200 dark:border-[#2A2E39]">
                      <div className="text-slate-400 dark:text-[#787B86] text-[10px]">ZONES</div>
                      <div className="text-slate-900 dark:text-white font-semibold">
                        {result.diagnostics.qualifiedZonesDetected}
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#181C27] border border-slate-200 dark:border-[#2A2E39]">
                      <div className="text-slate-400 dark:text-[#787B86] text-[10px]">HTF MISS</div>
                      <div className="text-slate-900 dark:text-white font-semibold">
                        {result.diagnostics.htfAlignmentFailures}
                      </div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#181C27] border border-slate-200 dark:border-[#2A2E39]">
                      <div className="text-slate-400 dark:text-[#787B86] text-[10px]">CONF MISS</div>
                      <div className="text-slate-900 dark:text-white font-semibold">
                        {result.diagnostics.confirmationFailures}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#181C27] text-slate-500 dark:text-[#787B86] font-mono uppercase text-[11px] border-b border-slate-200 dark:border-[#2A2E39]">
                    <tr>
                      <th className="px-3 py-2.5">#</th>
                      <th className="px-3 py-2.5">Side</th>
                      <th className="px-3 py-2.5">Entry Time (UTC)</th>
                      <th className="px-3 py-2.5 text-right">Entry</th>
                      <th className="px-3 py-2.5 text-right">Exit</th>
                      <th className="px-3 py-2.5">Session</th>
                      <th className="px-3 py-2.5">Exit Reason</th>
                      <th className="px-3 py-2.5 text-right">R-Mult</th>
                      <th className="px-3 py-2.5 text-right">PnL ($)</th>
                      <th className="px-3 py-2.5">Forex Factory News</th>
                      <th className="px-3 py-2.5">Rule Comprehension & Logic</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#2A2E39] font-mono tabular-nums">
                    {result.trades.map((t, idx) => {
                      const isExpanded = expandedTradeId === t.id;
                      const entryDt = new Date(t.entryTime * 1000).toISOString().slice(0, 16).replace('T', ' ');
                      const exitDt = new Date(t.exitTime * 1000).toISOString().slice(0, 16).replace('T', ' ');
                      return (
                        <Fragment key={t.id}>
                          <tr
                            title={t.comprehension?.summary || t.explanation || t.signalRule}
                            onClick={() => setExpandedTradeId(isExpanded ? null : t.id)}
                            className="hover:bg-slate-50 dark:hover:bg-[#262B38] cursor-pointer transition-colors"
                          >
                            <td className="px-3 py-2 text-slate-500 dark:text-[#787B86] whitespace-nowrap">
                              <span className="inline-flex items-center gap-1">
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                                {idx + 1}
                              </span>
                            </td>
                            <td
                              className={`px-3 py-2 font-semibold ${
                                t.side === 'LONG' ? 'text-[#089981]' : 'text-[#F23645]'
                              }`}
                            >
                              {t.side}
                            </td>
                            <td className="px-3 py-2 text-slate-700 dark:text-[#D1D4DC] whitespace-nowrap">
                              {entryDt}
                            </td>
                            <td className="px-3 py-2 text-right">{t.entryPrice}</td>
                            <td className="px-3 py-2 text-right">{t.exitPrice}</td>
                            <td className="px-3 py-2 uppercase text-slate-600 dark:text-[#B2B5BE]">
                              {t.session.replace('_', ' ')}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-[#B2B5BE]">
                              {t.exitReason}
                            </td>
                            <td
                              className={`px-3 py-2 text-right ${
                                t.rMultiple >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                              }`}
                            >
                              {t.rMultiple >= 0 ? `+${t.rMultiple}R` : `${t.rMultiple}R`}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-semibold ${
                                t.pnl >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                              }`}
                            >
                              {t.pnl >= 0 ? `+$${t.pnl}` : `-$${Math.abs(t.pnl)}`}
                            </td>
                            <td className="px-3 py-2 font-sans text-[11px] whitespace-nowrap">
                              {t.newsContext ? (
                                <span
                                  title={t.newsContext.reasoning}
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded font-medium ${
                                    t.newsContext.status === 'MACRO_TAILWIND'
                                      ? 'bg-[#089981]/15 text-[#089981]'
                                      : t.newsContext.status === 'MACRO_HEADWIND' || t.newsContext.status === 'MEDIUM_CAUTION'
                                        ? 'bg-[#F59E0B]/15 text-[#B45309] dark:text-[#FBBF24]'
                                        : 'bg-slate-100 dark:bg-[#2A2E39] text-slate-600 dark:text-[#B2B5BE]'
                                  }`}
                                >
                                  {t.newsContext.status === 'MACRO_TAILWIND'
                                    ? `Tailwind (${t.newsContext.relevantCurrencies.join('/')})`
                                    : t.newsContext.status === 'MACRO_HEADWIND'
                                      ? `Headwind (${t.newsContext.relevantCurrencies.join('/')})`
                                      : t.newsContext.status === 'MEDIUM_CAUTION'
                                        ? `Upcoming News`
                                        : `Clear (${t.newsContext.relevantCurrencies.join('/')})`}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-sans text-slate-600 dark:text-[#B2B5BE] max-w-sm truncate">
                              {t.comprehension?.summary || t.explanation || t.signalRule}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50 dark:bg-[#131722] font-sans">
                              <td colSpan={11} className="px-5 py-3 space-y-2 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="font-mono text-[11px] text-slate-600 dark:text-[#B2B5BE]">
                                    Entry: {t.entryPrice} ({entryDt} UTC) · Exit: {t.exitPrice} ({exitDt} UTC) · SL: {t.stopLoss} · TP: {t.takeProfit} · Qty: {t.quantity ?? '—'} · Risk: {t.riskAmount !== undefined ? `$${t.riskAmount.toFixed(2)}` : '—'} · Planned R:R: {t.plannedRr ? `1:${t.plannedRr}` : '—'} · HTF Bias: {(t.htfBiasAtEntry || '—').toUpperCase()}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onInspectTradeOnChart(result.symbol, result.timeframe, t.entryTime, result);
                                    }}
                                    className="px-2.5 py-1 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white text-[11px] font-medium"
                                  >
                                    Inspect Entry on Chart
                                  </button>
                                </div>
                                <div className="text-slate-800 dark:text-[#D1D4DC]">
                                  {t.comprehension?.summary || t.explanation || t.signalRule}
                                </div>
                                {t.comprehension?.ruleChecks && t.comprehension.ruleChecks.length > 0 && (
                                  <div className="space-y-1 pt-1 border-t border-slate-200 dark:border-[#2A2E39]">
                                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                                      Rule-by-Rule Execution Audit
                                    </div>
                                    {t.comprehension.ruleChecks.map((rc) => (
                                      <div key={rc.id} className="flex items-start gap-2 text-[11px]">
                                        <span
                                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold shrink-0 ${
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
                                          <strong className="text-slate-900 dark:text-white">{rc.rule}</strong>
                                          {rc.citation ? <span className="font-mono text-[10px] text-slate-400"> [{rc.citation}]</span> : null}: {rc.evidence}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {t.trailingUpdates && t.trailingUpdates.length > 0 && (
                                  <div className="text-[11px] font-mono text-[#2962FF] pt-1 border-t border-slate-200 dark:border-[#2A2E39]">
                                    Trailing SL History: {t.trailingUpdates.map((u) => `${u.previousSl}→${u.newSl} (${u.currentR}R)`).join(' · ')}
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dedicated Backtest History Archive */}
      <div className="border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#2A2E39] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Backtest History ({backtestHistory.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#787B86]">
              Every completed backtest and replay session is archived here. Overlays only appear on the live chart when explicitly reopened.
            </p>
          </div>
        </div>
        {backtestHistory.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-[#787B86]">
            No archived backtest sessions yet. Run a backtest above to record it in history.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#181C27] text-[10.5px] font-mono uppercase text-slate-500 dark:text-[#787B86] border-b border-slate-200 dark:border-[#2A2E39]">
                <tr>
                  <th className="px-3 py-2">Strategy (Ver)</th>
                  <th className="px-3 py-2">Symbol / TF</th>
                  <th className="px-3 py-2">Config</th>
                  <th className="px-3 py-2 text-right">Return</th>
                  <th className="px-3 py-2 text-right">Win Rate</th>
                  <th className="px-3 py-2 text-right">PF</th>
                  <th className="px-3 py-2 text-right">Trades</th>
                  <th className="px-3 py-2">Recorded</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#2A2E39] font-mono tabular-nums">
                {backtestHistory.map((run) => {
                  const isActiveReview = result?.id === run.id;
                  return (
                    <tr
                      key={run.id}
                      className={
                        isActiveReview
                          ? 'bg-[#2962FF]/8'
                          : 'hover:bg-slate-50 dark:hover:bg-[#131722]/60'
                      }
                    >
                      <td className="px-3 py-2 font-sans font-medium text-slate-900 dark:text-white">
                        {run.strategyName}{' '}
                        <span className="text-[10px] font-mono text-slate-500">
                          v{run.strategyVersion || 1}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-700 dark:text-[#D1D4DC]">
                        {run.symbol.split(':')[1] || run.symbol} · {run.timeframe.toUpperCase()}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-500 dark:text-[#787B86]">
                        ${run.initialCapital.toLocaleString()}
                        {run.configUsed?.riskPerTradePct ? ` · ${run.configUsed.riskPerTradePct}%` : ''}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-semibold ${
                          run.totalReturnPct >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                        }`}
                      >
                        {run.totalReturnPct >= 0 ? '+' : ''}
                        {run.totalReturnPct}%
                      </td>
                      <td className="px-3 py-2 text-right">{run.winRate}%</td>
                      <td className="px-3 py-2 text-right">{run.profitFactor}</td>
                      <td className="px-3 py-2 text-right">{run.totalTrades}</td>
                      <td className="px-3 py-2 text-[11px] text-slate-500">
                        {run.createdAt ? new Date(run.createdAt).toLocaleString() : '—'}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap space-x-1.5 font-sans">
                        <button
                          type="button"
                          onClick={() => {
                            setResult(run);
                            onSelectHistoricalBacktest?.(run, false);
                          }}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-[#363A45] text-[11px] text-slate-700 dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF]"
                        >
                          Review
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResult(run);
                            onSelectHistoricalBacktest?.(run, true);
                          }}
                          className="px-2 py-1 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white text-[11px]"
                        >
                          Reopen on Chart
                        </button>
                        {onDeleteHistoricalBacktest && (
                          <button
                            type="button"
                            onClick={() => onDeleteHistoricalBacktest(run.id)}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-[#363A45] text-[11px] text-slate-500 hover:border-[#F23645] hover:text-[#F23645]"
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
