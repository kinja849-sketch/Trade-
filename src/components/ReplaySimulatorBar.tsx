import {
  BarChart3,
  Bot,
  Calendar,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  OHLCVBar,
  ReplayTrade,
  Timeframe,
  TrailingStopConfig,
  TrailingStopMode,
} from '../types/trading';

const REPLAY_TIMEFRAME_OPTIONS: Array<{ value: Timeframe; label: string }> = [
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '30m', label: '30m' },
  { value: '1h', label: '1H' },
  { value: '4h', label: '4H' },
  { value: '1d', label: '1D' },
  { value: '1w', label: '1W' },
];

const TRAILING_MODE_OPTIONS: Array<{ value: TrailingStopMode; label: string }> = [
  { value: 'structure_swing', label: 'Trail: Swing' },
  { value: 'breakeven_rr', label: 'Trail: BE @ 1R' },
  { value: 'atr_trail', label: 'Trail: ATR' },
  { value: 'off', label: 'Trail: Off' },
];

interface ReplaySimulatorBarProps {
  mode: 'idle' | 'selecting' | 'playing';
  isPlaying: boolean;
  speed: number;
  currentBar: OHLCVBar | null;
  currentIndex: number;
  totalBars: number;
  replayTrades: ReplayTrade[];
  replayEquity: number;
  startingCapital: number;
  timeframeLabel?: string;
  activeTimeframe?: Timeframe;
  activeStrategyName?: string | null;
  trailingStop?: TrailingStopConfig;
  autoTradeEnabled?: boolean;
  loadingPreset?: boolean;
  presetNotice?: string | null;
  onChangeStartingCapital: (amount: number) => void;
  onChangeTimeframe?: (tf: Timeframe) => void;
  onChangeTrailingStop?: (cfg: TrailingStopConfig) => void;
  onToggleAutoTrade?: () => void;
  onJumpPreset: (daysBack: number) => void | Promise<void>;
  onStartFromDateAndTimeframe?: (opts: {
    startDate: string;
    timeframe: Timeframe;
    runWithAi: boolean;
    trailingStop: TrailingStopConfig;
  }) => void | Promise<void>;
  onRunDeepDive?: () => void | Promise<void>;
  onScrubIndex?: (index: number) => void;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onChangeSpeed: (speed: number) => void;
  onCloseOpenReplayTrade: () => void;
  onResetReplay: () => void;
  onFinishReplay: () => void;
  onExitReplay: () => void;
  onOpenTradePanel: () => void;
  aiStatusText?: string | null;
  newsAlertBanner?: {
    severity: 'danger' | 'warning' | 'info';
    headline: string;
  } | null;
  aiFocusedControl?: 'period_selector' | 'step_btn' | null;
  onStopAiReplay?: () => void;
}

const QUICK_BALANCES = [50, 100, 200, 500, 1000, 10000];

const AI_PERIOD_PRESETS: Array<{ id: string; label: string; days: number }> = [
  { id: '1W', label: '1W', days: 7 },
  { id: '1M', label: '1M', days: 30 },
  { id: '3M', label: '3M', days: 90 },
  { id: '6M', label: '6M', days: 180 },
  { id: '1Y', label: '1Y', days: 365 },
];

function computeIsoDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function defaultReplayStartDate(): string {
  return computeIsoDaysAgo(30);
}

export function ReplaySimulatorBar({
  mode,
  isPlaying,
  speed,
  currentBar,
  currentIndex,
  totalBars,
  replayTrades,
  replayEquity,
  startingCapital,
  timeframeLabel,
  activeTimeframe = '4h',
  activeStrategyName = null,
  trailingStop = { enabled: true, mode: 'structure_swing', triggerRr: 1.0, lockRr: 0.1, trailAtrMult: 1.25, swingLookback: 5 },
  autoTradeEnabled = false,
  loadingPreset = false,
  presetNotice = null,
  onChangeStartingCapital,
  onChangeTimeframe,
  onChangeTrailingStop,
  onToggleAutoTrade,
  onJumpPreset,
  onStartFromDateAndTimeframe,
  onRunDeepDive,
  onScrubIndex,
  onTogglePlay,
  onStepForward,
  onChangeSpeed,
  onCloseOpenReplayTrade,
  onResetReplay,
  onFinishReplay,
  onExitReplay,
  onOpenTradePanel,
  aiStatusText = null,
  newsAlertBanner = null,
  aiFocusedControl = null,
  onStopAiReplay,
}: ReplaySimulatorBarProps) {
  const [selectedPeriodPreset, setSelectedPeriodPreset] = useState<string>('1M');
  const [selectedStartDate, setSelectedStartDate] = useState<string>(defaultReplayStartDate);
  const [selectedTf, setSelectedTf] = useState<Timeframe>(activeTimeframe);

  useEffect(() => {
    setSelectedTf(activeTimeframe);
  }, [activeTimeframe]);

  if (mode === 'idle') return null;

  const openTrade = replayTrades.find((t) => t.status === 'OPEN') ?? null;
  const closedTrades = replayTrades.filter((t) => t.status === 'CLOSED');
  const unrealizedPnl =
    openTrade && currentBar
      ? Number(
          (
            (openTrade.side === 'LONG'
              ? currentBar.close - openTrade.entryPrice
              : openTrade.entryPrice - currentBar.close) * openTrade.quantity
          ).toFixed(2),
        )
      : 0;

  const handleTrailingModeChange = (nextMode: TrailingStopMode) => {
    onChangeTrailingStop?.({
      ...trailingStop,
      enabled: nextMode !== 'off',
      mode: nextMode,
    });
  };

  if (mode === 'selecting') {
    return (
      <div className="pointer-events-auto absolute top-11 left-1/2 -translate-x-1/2 z-40 w-[96%] sm:w-auto max-w-[96%] bg-white/95 dark:bg-[#1E222D]/95 backdrop-blur border border-[#E0E3EB] dark:border-[#2A2E39] shadow-lg rounded-lg px-3 py-2.5 flex flex-col gap-2 text-xs">
        {newsAlertBanner && (
        <div
          className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded border text-[11px] font-semibold ${
            newsAlertBanner.severity === 'danger'
              ? 'bg-[#F23645]/15 border-[#F23645]/45 text-[#F23645]'
              : newsAlertBanner.severity === 'warning'
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#B45309] dark:text-[#FBBF24]'
                : 'bg-[#089981]/12 border-[#089981]/40 text-[#089981]'
          }`}
        >
          <span className="truncate">{newsAlertBanner.headline}</span>
        </div>
      )}
      {aiStatusText && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#2962FF]/10 border border-[#2962FF]/30 text-[11px] font-medium text-[#2962FF]">
            <span>{aiStatusText}</span>
            {onStopAiReplay && (
              <button
                type="button"
                onClick={onStopAiReplay}
                className="text-[10.5px] font-semibold underline hover:text-[#1E53E5] whitespace-nowrap"
              >
                Stop AI
              </button>
            )}
          </div>
        )}

        {/* Row 1: Quick Period (1W/1M/3M/6M/1Y) + Exact Date + Timeframe + Trailing + AI Replay Backtest launch */}
        <div
          className={`flex flex-wrap items-center gap-2 rounded transition-all ${
            aiFocusedControl === 'period_selector' ? 'ring-2 ring-[#2962FF] bg-[#2962FF]/10 px-1.5 py-1' : ''
          }`}
        >
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-medium text-[#787B86] whitespace-nowrap">Range:</span>
            {AI_PERIOD_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedPeriodPreset(p.id);
                  setSelectedStartDate(computeIsoDaysAgo(p.days));
                }}
                className={`h-7 px-2 rounded font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                  selectedPeriodPreset === p.id
                    ? 'bg-[#2962FF] text-white'
                    : 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#131722] dark:text-[#D1D4DC] hover:border-[#2962FF]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
            <input
              type="date"
              aria-label="Replay start date"
              value={selectedStartDate}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => {
                setSelectedPeriodPreset('CUSTOM');
                setSelectedStartDate(e.target.value);
              }}
              className="h-7 px-1.5 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] font-mono text-[11px] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
            />
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[11px] text-[#787B86] whitespace-nowrap">TF:</span>
            <select
              aria-label="Replay timeframe"
              value={selectedTf}
              onChange={(e) => setSelectedTf(e.target.value as Timeframe)}
              className="h-7 px-1.5 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] font-mono text-[11px] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
            >
              {REPLAY_TIMEFRAME_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {onChangeTrailingStop && (
            <div className="flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-[#089981] shrink-0" />
              <select
                aria-label="Trailing stop mode"
                value={trailingStop.enabled ? trailingStop.mode : 'off'}
                onChange={(e) => handleTrailingModeChange(e.target.value as TrailingStopMode)}
                className="h-7 px-1.5 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-[11px] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
              >
                {TRAILING_MODE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {onStartFromDateAndTimeframe && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={loadingPreset || !selectedStartDate}
                onClick={() =>
                  void onStartFromDateAndTimeframe({
                    startDate: selectedStartDate,
                    timeframe: selectedTf,
                    runWithAi: true,
                    trailingStop,
                  })
                }
                title={
                  activeStrategyName
                    ? `Replay how AI chooses trades for "${activeStrategyName}" from ${selectedStartDate} (${selectedTf.toUpperCase()})`
                    : `Replay how AI chooses trades from ${selectedStartDate} (${selectedTf.toUpperCase()})`
                }
                className="h-7 px-2.5 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-55 transition-colors cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5" />
                AI Replay Backtest
              </button>
              <button
                type="button"
                disabled={loadingPreset || !selectedStartDate}
                onClick={() =>
                  void onStartFromDateAndTimeframe({
                    startDate: selectedStartDate,
                    timeframe: selectedTf,
                    runWithAi: false,
                    trailingStop,
                  })
                }
                className="h-7 px-2 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#131722] dark:text-white hover:border-[#2962FF] text-[11px] font-medium whitespace-nowrap disabled:opacity-55 transition-colors cursor-pointer"
              >
                Manual Start
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onExitReplay}
            title="Exit Replay"
            className="ml-auto p-1 rounded text-[#787B86] hover:text-[#F23645]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Row 2: Quick lookback presets OR click any candle */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E0E3EB] dark:border-[#2A2E39] pt-1.5">
          <span className="text-[11px] text-[#787B86] whitespace-nowrap">
            Or click any candle / quick jump:
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['1W', 7],
                ['1M', 30],
                ['2M', 60],
                ['6M', 180],
                ['1Y', 365],
                ['2Y', 730],
                ['3Y', 1095],
              ] as const
            ).map(([label, daysBack]) => (
              <button
                key={label}
                type="button"
                disabled={loadingPreset}
                onClick={() => void onJumpPreset(daysBack)}
                className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#131722] dark:text-white hover:bg-[#2962FF] hover:text-white disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
              >
                {label}
              </button>
            ))}
            {loadingPreset && (
              <span className="inline-flex items-center gap-1 text-[10.5px] text-[#2962FF] ml-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Loading history...
              </span>
            )}
          </div>
        </div>

        {presetNotice && (
          <div className="px-2 py-1 rounded bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[10.5px] text-[#B45309] dark:text-[#FBBF24]">
            {presetNotice}
          </div>
        )}

        {/* Row 3: Starting Fictional Practice Balance Picker */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E0E3EB] dark:border-[#2A2E39] pt-1.5">
          <span className="text-[11px] text-[#787B86] whitespace-nowrap">Starting Balance:</span>
          {QUICK_BALANCES.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => onChangeStartingCapital(amt)}
              className={`px-2 py-0.5 rounded font-mono text-[11px] transition-colors ${
                startingCapital === amt
                  ? 'bg-[#2962FF] text-white font-semibold'
                  : 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#131722] dark:text-[#D1D4DC] hover:bg-[#E0E3EB] dark:hover:bg-[#363A45]'
              }`}
            >
              ${amt >= 1000 ? `${amt / 1000}k` : amt}
            </button>
          ))}
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-[#787B86] font-mono">$</span>
            <input
              type="number"
              min={10}
              step="10"
              aria-label="Custom fictional starting balance"
              value={startingCapital}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 10) onChangeStartingCapital(v);
              }}
              className="w-20 h-6 px-1.5 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] font-mono tabular-nums text-[11px] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
            />
          </div>
          {activeStrategyName && (
            <span className="ml-auto text-[10.5px] text-[#787B86] truncate max-w-[220px]">
              Strategy: <strong className="text-[#131722] dark:text-[#D1D4DC]">{activeStrategyName}</strong>
            </span>
          )}
        </div>
      </div>
    );
  }

  const netLiveEquity = replayEquity + unrealizedPnl;
  const totalNetPnl = netLiveEquity - startingCapital;
  const barDateLabel = currentBar
    ? new Date(currentBar.time * 1000).toISOString().slice(0, 16).replace('T', ' ')
    : '';

  return (
    <div className="pointer-events-auto absolute bottom-10 left-1/2 -translate-x-1/2 z-40 w-[96%] sm:w-auto max-w-[96%] bg-white/95 dark:bg-[#1E222D]/95 backdrop-blur border border-[#E0E3EB] dark:border-[#2A2E39] shadow-xl rounded-lg px-2.5 py-2 flex flex-col gap-1.5 text-xs">
      {newsAlertBanner && (
        <div
          className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded border text-[11px] font-semibold ${
            newsAlertBanner.severity === 'danger'
              ? 'bg-[#F23645]/15 border-[#F23645]/45 text-[#F23645]'
              : newsAlertBanner.severity === 'warning'
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#B45309] dark:text-[#FBBF24]'
                : 'bg-[#089981]/12 border-[#089981]/40 text-[#089981]'
          }`}
        >
          <span className="truncate">{newsAlertBanner.headline}</span>
        </div>
      )}
      {aiStatusText && (
        <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#2962FF]/10 border border-[#2962FF]/30 text-[11px] font-medium text-[#2962FF]">
          <span className="truncate">{aiStatusText}</span>
          {onStopAiReplay && (
            <button
              type="button"
              onClick={onStopAiReplay}
              className="text-[10.5px] font-semibold underline hover:text-[#1E53E5] shrink-0"
            >
              Stop AI
            </button>
          )}
        </div>
      )}
      {presetNotice && (
        <div className="px-2 py-1 rounded bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[10.5px] text-[#B45309] dark:text-[#FBBF24]">
          {presetNotice}
        </div>
      )}
      {/* Timeline Scrubber synced to active timeframe */}
      {onScrubIndex && totalBars > 2 && (
        <div className="flex items-center gap-2 px-0.5">
          <input
            type="range"
            min={Math.min(10, totalBars - 1)}
            max={Math.max(10, totalBars - 1)}
            value={Math.max(0, Math.min(totalBars - 1, currentIndex))}
            onChange={(e) => onScrubIndex(Number(e.target.value))}
            aria-label="Replay timeline scrubber"
            className="h-1 flex-1 accent-[#2962FF] cursor-pointer"
          />
          <span className="font-mono tabular-nums text-[10px] text-[#787B86] whitespace-nowrap">
            {timeframeLabel ? `${timeframeLabel.toUpperCase()} · ` : ''}
            {barDateLabel} · {currentIndex + 1}/{totalBars}
          </span>
        </div>
      )}

      {/* Playback Controls, Trailing, Auto-Trade, Deep Dive, Balance/P&L, Finish */}
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause' : 'Play'}
            className="w-7 h-7 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white flex items-center justify-center shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onStepForward}
            disabled={currentIndex >= totalBars - 1}
            title="Step forward 1 candle"
            className={`w-7 h-7 rounded border flex items-center justify-center shrink-0 transition-all disabled:opacity-40 ${
              aiFocusedControl === 'step_btn'
                ? 'border-[#2962FF] bg-[#2962FF] text-white ring-2 ring-[#2962FF]/40'
                : 'border-[#E0E3EB] dark:border-[#2A2E39] text-[#131722] dark:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
            }`}
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetReplay}
            title="Choose new start date & timeframe"
            className="w-7 h-7 rounded border border-[#E0E3EB] dark:border-[#2A2E39] text-[#787B86] hover:text-[#131722] dark:hover:text-white flex items-center justify-center shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <select
          aria-label="Replay pace"
          value={speed}
          onChange={(e) => onChangeSpeed(Number(e.target.value))}
          className="h-7 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] px-1.5 font-mono text-[11px] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
        >
          {[
            { value: 0.25, label: '0.25x · 4.8s' },
            { value: 0.5, label: '0.5x · 2.4s' },
            { value: 1, label: '1x · 1.2s' },
            { value: 2, label: '2x · 0.6s' },
            { value: 4, label: '4x · 0.3s' },
            { value: 8, label: '8x · 0.15s' },
          ].map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {onChangeTimeframe && (
          <div className="flex items-center gap-0.5 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] p-0.5" title="Navigate timeframes up/down during Replay">
            {(['15m', '1h', '4h', '1d'] as Timeframe[]).map((tfOpt) => (
              <button
                key={tfOpt}
                type="button"
                onClick={() => onChangeTimeframe(tfOpt)}
                className={`h-6 px-1.5 rounded font-mono text-[10.5px] font-medium transition-colors cursor-pointer ${
                  activeTimeframe === tfOpt
                    ? 'bg-[#2962FF] text-white'
                    : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white'
                }`}
              >
                {tfOpt.toUpperCase()}
              </button>
            ))}
          </div>
        )}

        {onChangeTrailingStop && (
          <select
            aria-label="Active trailing stop mode"
            value={trailingStop.enabled ? trailingStop.mode : 'off'}
            onChange={(e) => handleTrailingModeChange(e.target.value as TrailingStopMode)}
            className="h-7 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] px-1.5 text-[11px] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
          >
            {TRAILING_MODE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {onToggleAutoTrade && (
          <button
            type="button"
            onClick={onToggleAutoTrade}
            title="Let AI Agent auto-take qualifying setups during Replay"
            className={`h-7 px-2 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
              autoTradeEnabled || Boolean(aiStatusText)
                ? 'bg-[#089981]/15 text-[#089981] border border-[#089981]/40'
                : 'border border-[#E0E3EB] dark:border-[#2A2E39] text-[#787B86] hover:text-[#131722] dark:hover:text-white'
            }`}
          >
            {aiStatusText ? 'AI Active' : autoTradeEnabled ? 'AI Auto: ON' : 'AI Auto: OFF'}
          </button>
        )}

        {onRunDeepDive && (
          <button
            type="button"
            onClick={() => void onRunDeepDive()}
            title="Perform Deep Dive at current Replay candle"
            className="h-7 px-2 rounded border border-[#2962FF]/40 bg-[#2962FF]/10 text-[#2962FF] hover:bg-[#2962FF] hover:text-white text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors"
          >
            <Sparkles className="w-3 h-3" />
            Deep Dive
          </button>
        )}

        {openTrade ? (
          <button
            type="button"
            onClick={onCloseOpenReplayTrade}
            className="h-7 px-2.5 rounded bg-[#131722] dark:bg-white text-white dark:text-[#131722] font-mono text-[11px] font-medium whitespace-nowrap"
          >
            Close {openTrade.side} ({unrealizedPnl >= 0 ? '+' : ''}${unrealizedPnl.toFixed(2)})
            {openTrade.trailingActive ? ' · BE/Trail' : ''}
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenTradePanel}
            className="h-7 px-2.5 rounded border border-[#E0E3EB] dark:border-[#2A2E39] text-[#131722] dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF] text-[11px] font-medium whitespace-nowrap transition-colors"
          >
            Trade panel →
          </button>
        )}

        <div className="flex items-center gap-2 border-l border-[#E0E3EB] dark:border-[#2A2E39] pl-2 font-mono tabular-nums text-[11px]">
          <span className="hidden sm:inline text-[#787B86]">
            ${netLiveEquity.toFixed(0)}
          </span>
          <span className={totalNetPnl >= 0 ? 'text-[#089981] font-semibold' : 'text-[#F23645] font-semibold'}>
            {totalNetPnl >= 0 ? '+' : ''}${totalNetPnl.toFixed(2)}
          </span>
          <span className="hidden md:inline text-[#787B86]">{closedTrades.length}T</span>
          <button
            type="button"
            onClick={onFinishReplay}
            className="h-7 px-2 rounded bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#2962FF] hover:bg-[#2962FF] hover:text-white font-sans font-medium flex items-center gap-1 whitespace-nowrap transition-colors"
            title="Finish session and view full results"
          >
            {closedTrades.length > 0 ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <BarChart3 className="w-3.5 h-3.5" />
            )}
            Finish
          </button>
          <button
            type="button"
            onClick={onExitReplay}
            title="Exit Replay"
            className="p-0.5 text-[#787B86] hover:text-[#F23645]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
