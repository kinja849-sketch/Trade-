import { Check, ChevronDown, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_VISIBILITY_CONFIG,
  buildIndicatorLabel,
  getDefaultStyleConfig,
  getIndicatorDefinition,
} from '../lib/indicatorsLibrary';
import type {
  ChartIndicatorInstance,
  ChartIndicatorSource,
  IndicatorStyleEntry,
  IndicatorVisibilityConfig,
} from '../types/trading';

interface IndicatorSettingsModalProps {
  indicator: ChartIndicatorInstance | null;
  onClose: () => void;
  onSave: (id: string, patch: Partial<ChartIndicatorInstance>) => void;
}

type SettingsTab = 'inputs' | 'style' | 'visibility';

const SOURCE_OPTIONS: Array<{ value: ChartIndicatorSource; label: string }> = [
  { value: 'close', label: 'Close' },
  { value: 'open', label: 'Open' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
  { value: 'hl2', label: 'HL2' },
  { value: 'hlc3', label: 'HLC3' },
  { value: 'ohlc4', label: 'OHLC4' },
];

const QUICK_PALETTE = [
  '#6482AD',
  '#4B9B8E',
  '#8B95A5',
  '#2962FF',
  '#089981',
  '#F23645',
  '#F59E0B',
  '#7E57C2',
  '#06B6D4',
  '#EC4899',
  '#787B86',
  '#131722',
];

function hexToRgba(hex: string, opacityPct: number): string {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  const a = Math.max(0, Math.min(1, opacityPct / 100));
  if (!Number.isFinite(num)) return `rgba(100, 130, 173, ${a.toFixed(2)})`;
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${a.toFixed(2)})`;
}

function getParamVal(ind: ChartIndicatorInstance, key: string, fallback: number): number {
  if (key === 'period') return ind.period ?? fallback;
  if (key === 'stdDev') return ind.stdDev ?? fallback;
  if (key === 'multiplier') return ind.multiplier ?? fallback;
  if (key === 'fastPeriod') return ind.fastPeriod ?? fallback;
  if (key === 'slowPeriod') return ind.slowPeriod ?? fallback;
  if (key === 'signalPeriod') return ind.signalPeriod ?? fallback;
  return ind.params?.[key] ?? fallback;
}

function applyParamVal(ind: ChartIndicatorInstance, key: string, val: number): ChartIndicatorInstance {
  let next: ChartIndicatorInstance;
  if (key === 'period') next = { ...ind, period: val };
  else if (key === 'stdDev') next = { ...ind, stdDev: val };
  else if (key === 'multiplier') next = { ...ind, multiplier: val };
  else if (key === 'fastPeriod') next = { ...ind, fastPeriod: val };
  else if (key === 'slowPeriod') next = { ...ind, slowPeriod: val };
  else if (key === 'signalPeriod') next = { ...ind, signalPeriod: val };
  else next = { ...ind, params: { ...(ind.params ?? {}), [key]: val } };
  return { ...next, label: buildIndicatorLabel(next) };
}

export function IndicatorSettingsModal({
  indicator,
  onClose,
  onSave,
}: IndicatorSettingsModalProps) {
  const [draft, setDraft] = useState<ChartIndicatorInstance | null>(indicator);
  const [tab, setTab] = useState<SettingsTab>('style');
  const [openColorKey, setOpenColorKey] = useState<string | null>(null);
  const [defaultsMenuOpen, setDefaultsMenuOpen] = useState(false);
  const snapshotRef = useRef<ChartIndicatorInstance | null>(null);

  useEffect(() => {
    if (!indicator) {
      setDraft(null);
      return;
    }
    const def = getIndicatorDefinition(indicator.type);
    const defaultStyles = getDefaultStyleConfig(indicator.type);
    const hydrated: ChartIndicatorInstance = {
      ...indicator,
      params: { ...(def.defaultParams ?? {}), ...(indicator.params ?? {}) },
      styleConfig: defaultStyles
        ? { ...defaultStyles, ...(indicator.styleConfig ?? {}) }
        : indicator.styleConfig,
      visibility: { ...DEFAULT_VISIBILITY_CONFIG, ...(indicator.visibility ?? {}) },
    };
    snapshotRef.current = hydrated;
    setDraft(hydrated);
    setTab(def.styleDefs && def.styleDefs.length > 0 ? 'style' : 'inputs');
    setOpenColorKey(null);
    setDefaultsMenuOpen(false);
  }, [indicator?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!indicator || !draft) return null;

  const def = getIndicatorDefinition(draft.type);

  const commitLive = (next: ChartIndicatorInstance) => {
    setDraft(next);
    onSave(next.id, {
      period: next.period,
      color: next.color,
      source: next.source,
      stdDev: next.stdDev,
      multiplier: next.multiplier,
      fastPeriod: next.fastPeriod,
      slowPeriod: next.slowPeriod,
      signalPeriod: next.signalPeriod,
      params: next.params,
      styleConfig: next.styleConfig,
      visibility: next.visibility,
      label: buildIndicatorLabel(next),
    });
  };

  const handleCancel = () => {
    if (snapshotRef.current) {
      onSave(snapshotRef.current.id, {
        period: snapshotRef.current.period,
        color: snapshotRef.current.color,
        source: snapshotRef.current.source,
        stdDev: snapshotRef.current.stdDev,
        multiplier: snapshotRef.current.multiplier,
        fastPeriod: snapshotRef.current.fastPeriod,
        slowPeriod: snapshotRef.current.slowPeriod,
        signalPeriod: snapshotRef.current.signalPeriod,
        params: snapshotRef.current.params,
        styleConfig: snapshotRef.current.styleConfig,
        visibility: snapshotRef.current.visibility,
        label: snapshotRef.current.label,
      });
    }
    onClose();
  };

  const handleResetDefaults = () => {
    const reset: ChartIndicatorInstance = {
      ...draft,
      period: def.defaultPeriod,
      color: def.defaultColor,
      source: def.defaultSource,
      stdDev: def.defaultStdDev,
      multiplier: def.defaultMultiplier,
      fastPeriod: def.defaultFast,
      slowPeriod: def.defaultSlow,
      signalPeriod: def.defaultSignal,
      params: def.defaultParams ? { ...def.defaultParams } : undefined,
      styleConfig: getDefaultStyleConfig(draft.type),
      visibility: { ...DEFAULT_VISIBILITY_CONFIG },
    };
    reset.label = buildIndicatorLabel(reset);
    commitLive(reset);
    setDefaultsMenuOpen(false);
  };

  const updateStyleEntry = (key: string, patch: Partial<IndicatorStyleEntry>) => {
    const current = draft.styleConfig?.[key] ?? {
      enabled: true,
      color: draft.color,
      opacity: 20,
    };
    commitLive({
      ...draft,
      styleConfig: {
        ...(draft.styleConfig ?? {}),
        [key]: { ...current, ...patch },
      },
    });
  };

  const updateVisibility = (key: keyof IndicatorVisibilityConfig, checked: boolean) => {
    commitLive({
      ...draft,
      visibility: {
        ...DEFAULT_VISIBILITY_CONFIG,
        ...(draft.visibility ?? {}),
        [key]: checked,
      },
    });
  };

  const checkerboardBg =
    'repeating-conic-gradient(#D1D5DB 0% 25%, #FFFFFF 0% 50%) 50% / 10px 10px';

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/45 flex items-center justify-center p-4"
      onClick={handleCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] bg-white dark:bg-[#1E222D] text-[#131722] dark:text-[#D1D4DC] rounded-[12px] shadow-2xl border border-[#E0E3EB] dark:border-[#2A2E39] flex flex-col max-h-[82vh] overflow-hidden"
      >
        {/* TradingView Header */}
        <div className="px-5 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
          <h2 className="text-[18px] font-semibold tracking-tight text-[#131722] dark:text-white truncate">
            {def.shortCode === 'Asian Session Range' ? 'Asian Session Range' : def.name}
          </h2>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close settings"
            className="p-1.5 rounded-md text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* TradingView Exact Underline Tabs: Inputs | Style | Visibility */}
        <div className="px-5 border-b border-[#EBEBEB] dark:border-[#2A2E39] flex items-center gap-6 shrink-0">
          {(
            [
              { id: 'inputs' as SettingsTab, label: 'Inputs' },
              { id: 'style' as SettingsTab, label: 'Style' },
              { id: 'visibility' as SettingsTab, label: 'Visibility' },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setOpenColorKey(null);
                }}
                className={`relative py-2.5 text-[14px] font-medium transition-colors ${
                  active
                    ? 'text-[#131722] dark:text-white'
                    : 'text-[#787B86] hover:text-[#131722] dark:hover:text-[#D1D4DC]'
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-full bg-[#131722] dark:bg-white" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {tab === 'style' && (
            <>
              {def.styleDefs && def.styleDefs.length > 0 ? (
                <div className="space-y-5">
                  {def.styleDefs.map((sd) => {
                    const entry = draft.styleConfig?.[sd.key] ?? {
                      enabled: sd.defaultEnabled,
                      color: sd.defaultColor,
                      opacity: sd.defaultOpacity,
                    };
                    const isPickerOpen = openColorKey === sd.key;
                    return (
                      <div key={sd.key} className="space-y-2.5">
                        {/* Exact TradingView Checkbox Row */}
                        <label className="flex items-center gap-3 cursor-pointer select-none">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={entry.enabled}
                            onClick={() => updateStyleEntry(sd.key, { enabled: !entry.enabled })}
                            className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center transition-colors shrink-0 ${
                              entry.enabled
                                ? 'bg-[#131722] dark:bg-[#2962FF] border-[#131722] dark:border-[#2962FF] text-white'
                                : 'bg-white dark:bg-[#131722] border-[#B2B5BE] dark:border-[#434651]'
                            }`}
                          >
                            {entry.enabled && <Check className="w-3.5 h-3.5 stroke-[2.8]" />}
                          </button>
                          <span className="text-[14px] text-[#131722] dark:text-[#D1D4DC]">
                            {sd.label}
                          </span>
                        </label>

                        {/* Indented Color 0 + Checkerboard Swatch */}
                        <div className="pl-7 flex items-center gap-5">
                          <span className="text-[13.5px] text-[#131722] dark:text-[#B2B5BE] min-w-[54px]">
                            Color 0
                          </span>
                          <button
                            type="button"
                            onClick={() => setOpenColorKey(isPickerOpen ? null : sd.key)}
                            title="Change color & opacity"
                            className="w-[34px] h-[34px] rounded-[6px] border border-[#D1D4DC] dark:border-[#434651] p-[3px] bg-white dark:bg-[#131722] hover:border-[#2962FF] transition-colors"
                          >
                            <span
                              className="block w-full h-full rounded-[3px] overflow-hidden relative"
                              style={{ background: checkerboardBg }}
                            >
                              <span
                                className="absolute inset-0"
                                style={{
                                  backgroundColor: hexToRgba(entry.color, entry.opacity),
                                }}
                              />
                            </span>
                          </button>
                        </div>

                        {/* Inline Alpha Color Picker Popover */}
                        {isPickerOpen && (
                          <div className="ml-7 p-3 rounded-lg border border-[#E0E3EB] dark:border-[#363A45] bg-[#F8FAFC] dark:bg-[#131722] space-y-2.5">
                            <div className="grid grid-cols-6 gap-1.5">
                              {QUICK_PALETTE.map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => updateStyleEntry(sd.key, { color: hex })}
                                  className={`w-7 h-7 rounded border ${
                                    entry.color.toLowerCase() === hex.toLowerCase()
                                      ? 'border-[#2962FF] ring-2 ring-[#2962FF]/40'
                                      : 'border-black/15'
                                  }`}
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="color"
                                value={entry.color}
                                onChange={(e) =>
                                  updateStyleEntry(sd.key, { color: e.target.value })
                                }
                                className="w-7 h-7 rounded border border-[#D1D4DC] dark:border-[#434651] cursor-pointer bg-transparent"
                              />
                              <div className="flex-1 flex items-center gap-2">
                                <span className="text-[11px] text-[#787B86]">Opacity</span>
                                <input
                                  type="range"
                                  min={5}
                                  max={100}
                                  step={1}
                                  value={entry.opacity}
                                  onChange={(e) =>
                                    updateStyleEntry(sd.key, { opacity: Number(e.target.value) })
                                  }
                                  className="flex-1 accent-[#2962FF]"
                                />
                                <span className="text-[11px] font-mono tabular-nums w-8 text-right">
                                  {entry.opacity}%
                                </span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] text-[#131722] dark:text-[#D1D4DC]">
                      Plot Color
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.color}
                        onChange={(e) => commitLive({ ...draft, color: e.target.value })}
                        className="w-8 h-8 rounded border border-[#D1D4DC] dark:border-[#434651] bg-transparent cursor-pointer"
                      />
                      <span className="text-xs font-mono text-[#787B86] uppercase">
                        {draft.color}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-6 gap-2">
                    {QUICK_PALETTE.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => commitLive({ ...draft, color: hex })}
                        className={`h-7 rounded border ${
                          draft.color.toLowerCase() === hex.toLowerCase()
                            ? 'border-[#2962FF] ring-2 ring-[#2962FF]/40'
                            : 'border-black/15'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'inputs' && (
            <div className="space-y-3.5">
              {def.paramDefs.length === 0 && !def.supportsSource ? (
                <div className="py-6 text-center text-xs text-[#787B86]">
                  This indicator uses fixed formula inputs. Customize its colors in the Style tab.
                </div>
              ) : (
                <>
                  {def.paramDefs.map((pDef) => (
                    <div
                      key={pDef.key}
                      className="flex items-center justify-between gap-4"
                    >
                      <label className="text-[13.5px] text-[#131722] dark:text-[#D1D4DC]">
                        {pDef.label}
                      </label>
                      <input
                        type="number"
                        min={pDef.min}
                        max={pDef.max}
                        step={pDef.step ?? 1}
                        value={getParamVal(draft, pDef.key, pDef.defaultValue)}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          if (!Number.isFinite(raw)) return;
                          const clamped = Math.max(pDef.min, Math.min(pDef.max, raw));
                          commitLive(applyParamVal(draft, pDef.key, clamped));
                        }}
                        className="w-24 h-8 px-2.5 rounded-[6px] border border-[#D1D4DC] dark:border-[#434651] bg-white dark:bg-[#131722] text-[13px] font-mono tabular-nums text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                      />
                    </div>
                  ))}

                  {def.supportsSource && (
                    <div className="flex items-center justify-between gap-4">
                      <label className="text-[13.5px] text-[#131722] dark:text-[#D1D4DC]">
                        Source
                      </label>
                      <select
                        value={draft.source ?? def.defaultSource ?? 'close'}
                        onChange={(e) =>
                          commitLive({
                            ...draft,
                            source: e.target.value as ChartIndicatorSource,
                          })
                        }
                        className="w-28 h-8 px-2 rounded-[6px] border border-[#D1D4DC] dark:border-[#434651] bg-white dark:bg-[#131722] text-[13px] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
                      >
                        {SOURCE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'visibility' && (
            <div className="space-y-3.5">
              {(
                [
                  { key: 'minutes' as const, label: 'Minutes' },
                  { key: 'hours' as const, label: 'Hours' },
                  { key: 'days' as const, label: 'Days' },
                  { key: 'weeks' as const, label: 'Weeks' },
                  { key: 'months' as const, label: 'Months' },
                ] as const
              ).map((row) => {
                const checked = draft.visibility?.[row.key] !== false;
                return (
                  <label
                    key={row.key}
                    className="flex items-center gap-3 cursor-pointer select-none"
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => updateVisibility(row.key, !checked)}
                      className={`w-[18px] h-[18px] rounded-[4px] border flex items-center justify-center transition-colors ${
                        checked
                          ? 'bg-[#131722] dark:bg-[#2962FF] border-[#131722] dark:border-[#2962FF] text-white'
                          : 'bg-white dark:bg-[#131722] border-[#B2B5BE] dark:border-[#434651]'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5 stroke-[2.8]" />}
                    </button>
                    <span className="text-[14px] text-[#131722] dark:text-[#D1D4DC]">
                      {row.label}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* TradingView Exact Footer: Defaults v | Cancel | Ok */}
        <div className="px-5 py-3.5 border-t border-[#EBEBEB] dark:border-[#2A2E39] flex items-center justify-between gap-2 shrink-0 relative">
          <div className="relative">
            <button
              type="button"
              onClick={() => setDefaultsMenuOpen((v) => !v)}
              className="h-9 px-3.5 rounded-[8px] border border-[#D1D4DC] dark:border-[#434651] text-[13.5px] font-medium text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 transition-colors"
            >
              <span>Defaults</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-75" />
            </button>
            {defaultsMenuOpen && (
              <div className="absolute left-0 bottom-11 z-20 w-44 rounded-lg border border-[#E0E3EB] dark:border-[#363A45] bg-white dark:bg-[#1E222D] shadow-xl py-1">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="w-full px-3 py-2 text-left text-xs text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]"
                >
                  Reset settings
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="h-9 px-4 rounded-[8px] border border-[#131722] dark:border-[#434651] text-[13.5px] font-medium text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-5 rounded-[8px] bg-[#131722] dark:bg-[#2962FF] hover:opacity-90 text-white text-[13.5px] font-medium transition-opacity"
            >
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
