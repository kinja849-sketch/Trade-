import { Check, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_DRAWING_VISIBILITY,
  DEFAULT_FIB_EXTENSION_LEVELS,
  DEFAULT_FIB_RETRACEMENT_LEVELS,
  DRAWING_TOOL_META,
  TRADINGVIEW_COLOR_PALETTE,
  colorWithAlpha,
  extractStyleDefaultsFromDrawing,
  getBuiltInToolDefaults,
  getEffectiveToolDefaults,
  resetToolDefaults,
  resolvePositionMetrics,
  saveToolDefaults,
} from '../lib/drawingEngine';
import type {
  ChartDrawing,
  DrawingAnchor,
  DrawingMarkerIcon,
  DrawingVisibilityConfig,
  FibLevelConfig,
} from '../types/trading';

interface DrawingSettingsModalProps {
  drawing: ChartDrawing | null;
  precision: number;
  minMove: number;
  barStepSec: number;
  darkMode: boolean;
  onClose: () => void;
  onSave: (updated: ChartDrawing) => void;
}

type ModalTab = 'style' | 'text' | 'coordinates' | 'visibility';

function toLocalDatetimeInput(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDatetimeInput(val: string, fallbackSec: number): number {
  if (!val) return fallbackSec;
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : fallbackSec;
}

const MARKER_ICONS: Array<{ id: DrawingMarkerIcon; label: string }> = [
  { id: 'arrow_up', label: 'Arrow Up' },
  { id: 'arrow_down', label: 'Arrow Down' },
  { id: 'dot', label: 'Target Dot' },
  { id: 'flag', label: 'Flag' },
  { id: 'star', label: 'Star' },
  { id: 'check', label: 'Check' },
  { id: 'cross', label: 'Cross' },
];

export function DrawingSettingsModal({
  drawing,
  precision,
  minMove,
  barStepSec,
  darkMode,
  onClose,
  onSave,
}: DrawingSettingsModalProps) {
  const [draft, setDraft] = useState<ChartDrawing | null>(drawing);
  const [tab, setTab] = useState<ModalTab>('style');
  const [openColorPicker, setOpenColorPicker] = useState<string | null>(null);
  const [defaultsMenuOpen, setDefaultsMenuOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const snapshotRef = useRef<ChartDrawing | null>(null);

  useEffect(() => {
    if (!drawing) {
      setDraft(null);
      return;
    }
    const defaults = getEffectiveToolDefaults(drawing.tool, darkMode);
    const hydrated: ChartDrawing = {
      ...defaults,
      ...drawing,
      fibLevels:
        drawing.tool === 'fib' || drawing.tool === 'fib_ext'
          ? (drawing.fibLevels ??
              (drawing.tool === 'fib_ext'
                ? DEFAULT_FIB_EXTENSION_LEVELS
                : DEFAULT_FIB_RETRACEMENT_LEVELS)
            ).map((l) => ({ ...l }))
          : drawing.fibLevels,
      visibility: { ...DEFAULT_DRAWING_VISIBILITY, ...(drawing.visibility ?? {}) },
    };
    snapshotRef.current = hydrated;
    setDraft(hydrated);
    setTab(drawing.tool === 'text' || drawing.tool === 'callout' ? 'text' : 'style');
    setOpenColorPicker(null);
    setDefaultsMenuOpen(false);
    setToastMsg(null);
  }, [drawing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!drawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!drawing || !draft) return null;

  const meta = DRAWING_TOOL_META[draft.tool];
  const isFib = draft.tool === 'fib' || draft.tool === 'fib_ext';
  const isPos = draft.tool === 'long_pos' || draft.tool === 'short_pos';
  const posMetrics = isPos ? resolvePositionMetrics(draft, barStepSec, minMove) : null;

  const commitLive = (next: ChartDrawing) => {
    setDraft(next);
    onSave(next);
  };

  const handleCancel = () => {
    if (snapshotRef.current) {
      onSave(snapshotRef.current);
    }
    onClose();
  };

  const handleSaveAsDefault = () => {
    saveToolDefaults(draft.tool, extractStyleDefaultsFromDrawing(draft));
    setDefaultsMenuOpen(false);
    setToastMsg(`Saved defaults for ${meta.label}`);
    window.setTimeout(() => setToastMsg(null), 2200);
  };

  const handleResetDefaults = () => {
    resetToolDefaults(draft.tool);
    const builtIn = getBuiltInToolDefaults(draft.tool, darkMode);
    const next: ChartDrawing = {
      ...draft,
      ...builtIn,
      id: draft.id,
      symbol: draft.symbol,
      tool: draft.tool,
      p1: draft.p1,
      p2: draft.p2,
      p3: draft.p3,
      points: draft.points,
      text: draft.text,
      color: builtIn.color ?? '#2962FF',
    };
    commitLive(next);
    setDefaultsMenuOpen(false);
    setToastMsg('Reset to factory defaults');
    window.setTimeout(() => setToastMsg(null), 2200);
  };

  const updateVisibility = (key: keyof DrawingVisibilityConfig, checked: boolean) => {
    commitLive({
      ...draft,
      visibility: {
        ...DEFAULT_DRAWING_VISIBILITY,
        ...(draft.visibility ?? {}),
        [key]: checked,
      },
    });
  };

  const updateFibLevel = (idx: number, patch: Partial<FibLevelConfig>) => {
    const list = [...(draft.fibLevels ?? DEFAULT_FIB_RETRACEMENT_LEVELS)];
    list[idx] = { ...list[idx], ...patch };
    commitLive({ ...draft, fibLevels: list });
  };

  const addFibLevel = () => {
    const list = [...(draft.fibLevels ?? DEFAULT_FIB_RETRACEMENT_LEVELS)];
    list.push({ level: 0.886, enabled: true, color: '#2962FF' });
    commitLive({ ...draft, fibLevels: list });
  };

  const removeFibLevel = (idx: number) => {
    const list = [...(draft.fibLevels ?? DEFAULT_FIB_RETRACEMENT_LEVELS)];
    if (list.length <= 2) return;
    list.splice(idx, 1);
    commitLive({ ...draft, fibLevels: list });
  };

  const renderCheckbox = (
    checked: boolean,
    onChange: (next: boolean) => void,
    label: string,
  ) => (
    <label className="flex items-center gap-2.5 cursor-pointer select-none">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-[17px] h-[17px] rounded-[4px] border flex items-center justify-center transition-colors shrink-0 ${
          checked
            ? 'bg-[#2962FF] border-[#2962FF] text-white'
            : 'bg-white dark:bg-[#131722] border-[#B2B5BE] dark:border-[#434651]'
        }`}
      >
        {checked && <Check className="w-3 h-3 stroke-[3]" />}
      </button>
      <span className="text-[13px] text-[#131722] dark:text-[#D1D4DC]">{label}</span>
    </label>
  );

  const renderColorButton = (
    pickerKey: string,
    colorValue: string,
    onSelect: (hex: string) => void,
    opacityPct?: number,
    onOpacityChange?: (pct: number) => void,
  ) => {
    const isOpen = openColorPicker === pickerKey;
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenColorPicker(isOpen ? null : pickerKey)}
          className="w-[32px] h-[28px] rounded-[5px] border border-[#D1D4DC] dark:border-[#434651] p-[3px] bg-white dark:bg-[#131722] hover:border-[#2962FF] transition-colors cursor-pointer"
          title="Pick color"
        >
          <span
            className="block w-full h-full rounded-[2px]"
            style={{
              backgroundColor:
                typeof opacityPct === 'number'
                  ? colorWithAlpha(colorValue, opacityPct)
                  : colorValue,
            }}
          />
        </button>
        {isOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-9 z-50 w-[236px] p-2.5 rounded-lg border border-[#E0E3EB] dark:border-[#363A45] bg-white dark:bg-[#1E222D] shadow-2xl space-y-2.5"
          >
            <div className="grid grid-cols-8 gap-1">
              {TRADINGVIEW_COLOR_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    onSelect(hex);
                    if (typeof onOpacityChange !== 'function') setOpenColorPicker(null);
                  }}
                  className={`w-6 h-6 rounded-[3px] border cursor-pointer transition-transform hover:scale-110 ${
                    colorValue.toLowerCase() === hex.toLowerCase()
                      ? 'ring-2 ring-[#2962FF] border-white'
                      : 'border-black/15 dark:border-white/15'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-[#EBEBEB] dark:border-[#2A2E39]">
              <input
                type="color"
                value={colorValue.startsWith('#') ? colorValue.slice(0, 7) : '#2962FF'}
                onChange={(e) => onSelect(e.target.value)}
                className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
              />
              <span className="text-[11px] font-mono text-[#787B86] uppercase">{colorValue}</span>
            </div>
            {typeof opacityPct === 'number' && onOpacityChange && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#787B86]">Opacity</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={opacityPct}
                  onChange={(e) => onOpacityChange(Number(e.target.value))}
                  className="flex-1 accent-[#2962FF]"
                />
                <span className="text-[11px] font-mono w-8 text-right">{opacityPct}%</span>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderAnchorEditor = (
    label: string,
    anchor: DrawingAnchor,
    onChange: (next: DrawingAnchor) => void,
    hideTime = false,
    hidePrice = false,
  ) => (
    <div className="grid grid-cols-12 items-center gap-2">
      <span className="col-span-3 text-[12.5px] text-[#787B86]">{label}</span>
      {!hidePrice && (
        <input
          type="number"
          step={minMove}
          value={Number(anchor.price.toFixed(precision))}
          onChange={(e) => {
            const val = Number.parseFloat(e.target.value);
            if (Number.isFinite(val)) {
              onChange({ ...anchor, price: Number(val.toFixed(precision)) });
            }
          }}
          className={`${hideTime ? 'col-span-9' : 'col-span-4'} px-2 py-1.5 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[12.5px] font-mono tabular-nums outline-none focus:border-[#2962FF]`}
        />
      )}
      {!hideTime && (
        <input
          type="datetime-local"
          value={toLocalDatetimeInput(anchor.time)}
          onChange={(e) => {
            const nextTime = fromLocalDatetimeInput(e.target.value, anchor.time);
            onChange({ ...anchor, time: nextTime });
          }}
          className={`${hidePrice ? 'col-span-9' : 'col-span-5'} px-2 py-1.5 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[11.5px] font-mono outline-none focus:border-[#2962FF]`}
        />
      )}
    </div>
  );

  const tabs: Array<{ id: ModalTab; label: string }> = [
    { id: 'style', label: isPos ? 'Inputs & Style' : 'Style' },
    ...(meta.supportsText ? [{ id: 'text' as ModalTab, label: 'Text' }] : []),
    { id: 'coordinates', label: 'Coordinates' },
    { id: 'visibility', label: 'Visibility' },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-4"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={handleCancel}
    >
      <div
        onClick={(e) => {
          e.stopPropagation();
          setOpenColorPicker(null);
          setDefaultsMenuOpen(false);
        }}
        className="w-full max-w-[440px] bg-white dark:bg-[#1E222D] text-[#131722] dark:text-[#D1D4DC] rounded-[12px] shadow-2xl border border-[#E0E3EB] dark:border-[#2A2E39] flex flex-col max-h-[84vh] overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
          <h2 className="text-[17px] font-semibold tracking-tight text-[#131722] dark:text-white truncate">
            {meta.label}
          </h2>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close drawing settings"
            className="p-1.5 rounded-md text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 border-b border-[#EBEBEB] dark:border-[#2A2E39] flex items-center gap-6 shrink-0">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setOpenColorPicker(null);
                }}
                className={`relative py-2.5 text-[13.5px] font-medium transition-colors cursor-pointer ${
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {tab === 'style' && (
            <>
              {/* Position Tool Inputs & Style (TradingView-Equivalent) */}
              {isPos && posMetrics ? (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11.5px] text-[#787B86]">Account Size ({draft.currency || 'USD'})</label>
                      <input
                        type="number"
                        min={1}
                        step={500}
                        value={draft.accountSize ?? 10000}
                        onChange={(e) => {
                          const v = Math.max(1, Number(e.target.value) || 10000);
                          commitLive({ ...draft, accountSize: v });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[13px] font-mono outline-none focus:border-[#2962FF]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11.5px] text-[#787B86]">Risk Mode</label>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={draft.riskMode || 'percent'}
                          onChange={(e) =>
                            commitLive({
                              ...draft,
                              riskMode: e.target.value as 'percent' | 'amount',
                              lotSize: undefined,
                            })
                          }
                          className="w-20 px-1.5 py-1.5 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[12px] outline-none focus:border-[#2962FF]"
                        >
                          <option value="percent">%</option>
                          <option value="amount">$</option>
                        </select>
                        {(draft.riskMode || 'percent') === 'percent' ? (
                          <input
                            type="number"
                            min={0.05}
                            max={100}
                            step={0.25}
                            value={draft.riskPct ?? 1}
                            onChange={(e) => {
                              const v = Math.max(0.05, Math.min(100, Number(e.target.value) || 1));
                              commitLive({ ...draft, riskMode: 'percent', riskPct: v, lotSize: undefined });
                            }}
                            className="flex-1 min-w-0 px-2 py-1.5 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[13px] font-mono outline-none focus:border-[#2962FF]"
                          />
                        ) : (
                          <input
                            type="number"
                            min={1}
                            step={25}
                            value={draft.riskAmountInput ?? Math.round(posMetrics.riskAmount)}
                            onChange={(e) => {
                              const v = Math.max(1, Number(e.target.value) || 100);
                              commitLive({ ...draft, riskMode: 'amount', riskAmountInput: v, lotSize: undefined });
                            }}
                            className="flex-1 min-w-0 px-2 py-1.5 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[13px] font-mono outline-none focus:border-[#2962FF]"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Direct Entry / Target / Stop Price Inputs + Lot Size */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#787B86]">Entry Price</label>
                      <input
                        type="number"
                        step={minMove}
                        value={Number(posMetrics.entryPrice.toFixed(precision))}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v > 0) {
                            commitLive({ ...draft, p1: { ...draft.p1, price: v } });
                          }
                        }}
                        className="w-full px-2 py-1 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[12px] font-mono outline-none focus:border-[#2962FF]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#089981]">Take Profit</label>
                      <input
                        type="number"
                        step={minMove}
                        value={Number(posMetrics.targetPrice.toFixed(precision))}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v > 0) {
                            commitLive({
                              ...draft,
                              targetPrice: v,
                              p2: { time: posMetrics.endTime, price: v },
                            });
                          }
                        }}
                        className="w-full px-2 py-1 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[12px] font-mono outline-none focus:border-[#089981]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#F23645]">Stop Loss</label>
                      <input
                        type="number"
                        step={minMove}
                        value={Number(posMetrics.stopPrice.toFixed(precision))}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v > 0) {
                            commitLive({
                              ...draft,
                              stopPrice: v,
                              p3: { time: draft.p1.time, price: v },
                            });
                          }
                        }}
                        className="w-full px-2 py-1 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[12px] font-mono outline-none focus:border-[#F23645]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#787B86]">Lot / Quantity Override (Optional)</label>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        placeholder={`Auto (${posMetrics.lotSize.toFixed(2)})`}
                        value={draft.lotSize ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          commitLive({
                            ...draft,
                            lotSize: raw === '' ? undefined : Math.max(0.0001, Number(raw) || 0.01),
                          });
                        }}
                        className="w-full px-2 py-1 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[12px] font-mono outline-none focus:border-[#2962FF]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#787B86]">Contract Size (Units / Lot)</label>
                      <input
                        type="number"
                        min={0.0001}
                        step={1}
                        value={draft.contractSize ?? 1}
                        onChange={(e) => {
                          const v = Math.max(0.0001, Number(e.target.value) || 1);
                          commitLive({ ...draft, contractSize: v });
                        }}
                        className="w-full px-2 py-1 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[12px] font-mono outline-none focus:border-[#2962FF]"
                      />
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#F8FAFD] dark:bg-[#131722] border border-[#E0E3EB] dark:border-[#2A2E39] grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                    <div>
                      <div className="text-[#787B86]">Risk / Reward</div>
                      <div className="font-semibold text-[#131722] dark:text-white">
                        1 : {posMetrics.rr.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#787B86]">Qty ({posMetrics.lotSize.toFixed(2)} lots)</div>
                      <div className="font-semibold text-[#131722] dark:text-white">
                        {posMetrics.quantity >= 100
                          ? Math.round(posMetrics.quantity).toLocaleString()
                          : posMetrics.quantity.toFixed(3)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#787B86]">Reward / Risk</div>
                      <div className="font-semibold text-[#089981]">
                        +${posMetrics.rewardAmount.toFixed(0)} / -${posMetrics.riskAmount.toFixed(0)}
                      </div>
                    </div>
                  </div>

                  {/* Independent Profit & Stop Colors + Opacity */}
                  <div className="flex items-center justify-between">
                    <span className="text-[13px]">Profit Zone Fill &amp; Opacity</span>
                    {renderColorButton(
                      'profitColor',
                      draft.profitColor ?? '#089981',
                      (hex) => commitLive({ ...draft, profitColor: hex }),
                      draft.profitOpacity ?? draft.fillOpacity ?? 20,
                      (op) => commitLive({ ...draft, profitOpacity: op }),
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[13px]">Stop Zone Fill &amp; Opacity</span>
                    {renderColorButton(
                      'stopColor',
                      draft.stopColor ?? '#F23645',
                      (hex) => commitLive({ ...draft, stopColor: hex }),
                      draft.stopOpacity ?? draft.fillOpacity ?? 20,
                      (op) => commitLive({ ...draft, stopOpacity: op }),
                    )}
                  </div>

                  {/* Entry Divider Line Style */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px]">Entry Line</span>
                    <div className="flex items-center gap-1.5">
                      {renderColorButton(
                        'entryLineColor',
                        draft.entryLineColor ?? '#D1D4DC',
                        (hex) => commitLive({ ...draft, entryLineColor: hex }),
                      )}
                      <select
                        value={draft.entryLineStyle || 'solid'}
                        onChange={(e) =>
                          commitLive({
                            ...draft,
                            entryLineStyle: e.target.value as 'solid' | 'dashed' | 'dotted',
                          })
                        }
                        className="px-2 py-1 rounded border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[11.5px]"
                      >
                        <option value="solid">Solid</option>
                        <option value="dashed">Dashed</option>
                        <option value="dotted">Dotted</option>
                      </select>
                      <select
                        value={draft.entryLineWidth ?? 1}
                        onChange={(e) =>
                          commitLive({
                            ...draft,
                            entryLineWidth: Number(e.target.value) as 1 | 2 | 3 | 4,
                          })
                        }
                        className="px-1.5 py-1 rounded border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[11.5px]"
                      >
                        <option value={1}>1px</option>
                        <option value={2}>2px</option>
                        <option value={3}>3px</option>
                        <option value={4}>4px</option>
                      </select>
                    </div>
                  </div>

                  {/* Label Text Color & Font Size */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px]">Label Text &amp; Size</span>
                    <div className="flex items-center gap-1.5">
                      {renderColorButton(
                        'labelTextColor',
                        draft.labelTextColor ?? '#FFFFFF',
                        (hex) => commitLive({ ...draft, labelTextColor: hex }),
                      )}
                      <select
                        value={draft.labelFontSize ?? 10}
                        onChange={(e) =>
                          commitLive({ ...draft, labelFontSize: Number(e.target.value) })
                        }
                        className="px-2 py-1 rounded border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[11.5px]"
                      >
                        {[9, 10, 11, 12, 13, 14].map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}px
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {renderCheckbox(
                      draft.showBorders !== false,
                      (checked) => commitLive({ ...draft, showBorders: checked }),
                      'Show zone borders',
                    )}
                    {renderCheckbox(
                      draft.showPriceLabel !== false,
                      (checked) => commitLive({ ...draft, showPriceLabel: checked }),
                      'Show price labels',
                    )}
                    {renderCheckbox(
                      Boolean(draft.alwaysShowStats),
                      (checked) => commitLive({ ...draft, alwaysShowStats: checked }),
                      'Always show stats',
                    )}
                    {renderCheckbox(
                      Boolean(draft.compactStats),
                      (checked) => commitLive({ ...draft, compactStats: checked }),
                      'Compact stats mode',
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Line / Stroke Row */}
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[13px] font-medium">
                      {isFib ? 'Trend Line' : draft.tool === 'marker' ? 'Icon Color' : 'Line'}
                    </span>
                    <div className="flex items-center gap-2">
                      {renderColorButton('stroke', draft.color, (hex) =>
                        commitLive({ ...draft, color: hex }),
                      )}

                      {draft.tool !== 'marker' && draft.tool !== 'price_label' && (
                        <>
                          <div className="flex items-center rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] overflow-hidden">
                            {([1, 2, 3, 4] as const).map((w) => (
                              <button
                                key={w}
                                type="button"
                                onClick={() => commitLive({ ...draft, lineWidth: w })}
                                className={`px-2 py-1 text-[11px] font-mono cursor-pointer ${
                                  (draft.lineWidth ?? 2) === w
                                    ? 'bg-[#2962FF] text-white'
                                    : 'hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                                }`}
                              >
                                {w}px
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] overflow-hidden">
                            {(
                              [
                                ['solid', '—'],
                                ['dashed', '--'],
                                ['dotted', '···'],
                              ] as const
                            ).map(([st, lbl]) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => commitLive({ ...draft, lineStyle: st })}
                                className={`px-2 py-1 text-[11px] font-mono cursor-pointer ${
                                  (draft.lineStyle ?? 'solid') === st
                                    ? 'bg-[#2962FF] text-white'
                                    : 'hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Marker Icon Picker */}
                  {draft.tool === 'marker' && (
                    <div className="space-y-2 pt-1">
                      <div className="text-[12px] text-[#787B86]">Marker Shape</div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {MARKER_ICONS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => commitLive({ ...draft, markerIcon: m.id })}
                            className={`px-2 py-1.5 rounded-[5px] border text-[12px] cursor-pointer transition-colors ${
                              (draft.markerIcon ?? 'arrow_up') === m.id
                                ? 'border-[#2962FF] bg-[#2962FF]/12 text-[#2962FF] font-medium'
                                : 'border-[#D1D4DC] dark:border-[#363A45] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Fill / Background Row (for Rect, Circle, Channel, Pattern, Ranges) */}
                  {meta.supportsFill && !isFib && (
                    <div className="flex items-center justify-between gap-3 pt-1">
                      {renderCheckbox(
                        draft.showFill !== false,
                        (checked) => commitLive({ ...draft, showFill: checked }),
                        'Background Fill',
                      )}
                      {renderColorButton(
                        'fill',
                        draft.fillColor ?? draft.color,
                        (hex) => commitLive({ ...draft, fillColor: hex }),
                        draft.fillOpacity ?? 16,
                        (op) => commitLive({ ...draft, fillOpacity: op }),
                      )}
                    </div>
                  )}

                  {/* Middle Line Toggle */}
                  {meta.supportsMiddleLine && (
                    <div className="pt-1">
                      {renderCheckbox(
                        draft.showMiddleLine !== false,
                        (checked) => commitLive({ ...draft, showMiddleLine: checked }),
                        'Show Middle Line (50%)',
                      )}
                    </div>
                  )}

                  {/* Extend Left / Right */}
                  {meta.supportsExtend && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {renderCheckbox(
                        Boolean(draft.extendLeft),
                        (checked) => commitLive({ ...draft, extendLeft: checked }),
                        'Extend left line',
                      )}
                      {renderCheckbox(
                        Boolean(draft.extendRight),
                        (checked) => commitLive({ ...draft, extendRight: checked }),
                        'Extend right line',
                      )}
                    </div>
                  )}

                  {/* Trendline / Info Line Stats Options */}
                  {meta.supportsStats && (
                    <div className="pt-2 border-t border-[#EBEBEB] dark:border-[#2A2E39] space-y-2">
                      <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#787B86]">
                        Stats Display
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {renderCheckbox(
                          Boolean(draft.showStats),
                          (checked) => commitLive({ ...draft, showStats: checked }),
                          'Price range & %',
                        )}
                        {renderCheckbox(
                          Boolean(draft.showBarsRange),
                          (checked) => commitLive({ ...draft, showBarsRange: checked }),
                          'Bars range',
                        )}
                        {renderCheckbox(
                          Boolean(draft.showDateTimeRange),
                          (checked) => commitLive({ ...draft, showDateTimeRange: checked }),
                          'Date/time range',
                        )}
                        {renderCheckbox(
                          Boolean(draft.showAngle),
                          (checked) => commitLive({ ...draft, showAngle: checked }),
                          'Angle (degrees)',
                        )}
                      </div>
                    </div>
                  )}

                  {/* Horizontal/Vertical Axis Price Label Toggle */}
                  {(draft.tool === 'horizontal' ||
                    draft.tool === 'horizontal_ray' ||
                    draft.tool === 'vertical' ||
                    draft.tool === 'cross_line') && (
                    <div className="pt-1">
                      {renderCheckbox(
                        draft.showPriceLabel !== false,
                        (checked) => commitLive({ ...draft, showPriceLabel: checked }),
                        'Show label on price / time axis',
                      )}
                    </div>
                  )}

                  {/* Fibonacci Retracement / Extension Levels Editor */}
                  {isFib && (
                    <div className="space-y-3 pt-2 border-t border-[#EBEBEB] dark:border-[#2A2E39]">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-semibold uppercase tracking-wider text-[#787B86]">
                          Fibonacci Levels
                        </span>
                        <button
                          type="button"
                          onClick={addFibLevel}
                          className="inline-flex items-center gap-1 text-[11.5px] text-[#2962FF] hover:underline cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add level
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 max-h-[195px] overflow-y-auto pr-1">
                        {(draft.fibLevels ?? DEFAULT_FIB_RETRACEMENT_LEVELS).map((lvl, idx) => (
                          <div
                            key={`${idx}-${lvl.level}`}
                            className="flex items-center gap-1.5"
                          >
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={lvl.enabled}
                              onClick={() => updateFibLevel(idx, { enabled: !lvl.enabled })}
                              className={`w-[16px] h-[16px] rounded-[3px] border flex items-center justify-center shrink-0 cursor-pointer ${
                                lvl.enabled
                                  ? 'bg-[#2962FF] border-[#2962FF] text-white'
                                  : 'bg-white dark:bg-[#131722] border-[#B2B5BE] dark:border-[#434651]'
                              }`}
                            >
                              {lvl.enabled && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </button>
                            <input
                              type="number"
                              step="0.001"
                              value={lvl.level}
                              onChange={(e) => {
                                const val = Number.parseFloat(e.target.value);
                                if (Number.isFinite(val)) updateFibLevel(idx, { level: val });
                              }}
                              className="w-[66px] px-1.5 py-0.5 rounded border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[12px] font-mono outline-none focus:border-[#2962FF]"
                            />
                            <input
                              type="color"
                              value={lvl.color.startsWith('#') ? lvl.color.slice(0, 7) : '#787B86'}
                              onChange={(e) => updateFibLevel(idx, { color: e.target.value })}
                              className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 shrink-0"
                            />
                            <button
                              type="button"
                              onClick={() => removeFibLevel(idx)}
                              title="Remove level"
                              className="p-0.5 text-[#787B86] hover:text-[#F23645] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2.5 pt-2 border-t border-[#EBEBEB] dark:border-[#2A2E39]">
                        <div className="grid grid-cols-2 gap-2">
                          {renderCheckbox(
                            Boolean(draft.fibReverse),
                            (checked) => commitLive({ ...draft, fibReverse: checked }),
                            'Reverse',
                          )}
                          {renderCheckbox(
                            draft.fibShowPrices !== false,
                            (checked) => commitLive({ ...draft, fibShowPrices: checked }),
                            'Prices',
                          )}
                          {renderCheckbox(
                            draft.fibShowLevels !== false,
                            (checked) => commitLive({ ...draft, fibShowLevels: checked }),
                            'Levels',
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] text-[#787B86]">Format</span>
                          <div className="flex items-center gap-1">
                            {(['values', 'percent'] as const).map((fmt) => (
                              <button
                                key={fmt}
                                type="button"
                                onClick={() => commitLive({ ...draft, fibLevelsFormat: fmt })}
                                className={`px-2.5 py-1 rounded text-[12px] capitalize cursor-pointer ${
                                  (draft.fibLevelsFormat ?? 'values') === fmt
                                    ? 'bg-[#2962FF] text-white'
                                    : 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#787B86]'
                                }`}
                              >
                                {fmt}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] text-[#787B86]">Labels alignment</span>
                          <div className="flex items-center gap-1">
                            {(['left', 'center', 'right'] as const).map((align) => (
                              <button
                                key={align}
                                type="button"
                                onClick={() => commitLive({ ...draft, fibLabelAlign: align })}
                                className={`px-2.5 py-1 rounded text-[12px] capitalize cursor-pointer ${
                                  (draft.fibLabelAlign ?? 'left') === align
                                    ? 'bg-[#2962FF] text-white'
                                    : 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#787B86]'
                                }`}
                              >
                                {align}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[12.5px] text-[#787B86]">Background opacity</span>
                          <input
                            type="range"
                            min={0}
                            max={60}
                            value={draft.fibBgOpacity ?? 12}
                            onChange={(e) =>
                              commitLive({ ...draft, fibBgOpacity: Number(e.target.value) })
                            }
                            className="flex-1 accent-[#2962FF]"
                          />
                          <span className="text-[11.5px] font-mono w-9 text-right">
                            {draft.fibBgOpacity ?? 12}%
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {tab === 'text' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {renderColorButton('textColor', draft.textColor ?? draft.color, (hex) =>
                    commitLive({ ...draft, textColor: hex }),
                  )}
                  <select
                    value={draft.fontSize ?? 13}
                    onChange={(e) => commitLive({ ...draft, fontSize: Number(e.target.value) })}
                    className="px-2 py-1 rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[12.5px] outline-none"
                  >
                    {[10, 11, 12, 13, 14, 16, 18, 20, 24, 28].map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}px
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => commitLive({ ...draft, bold: !draft.bold })}
                    className={`w-7 h-7 rounded border text-[13px] font-bold cursor-pointer ${
                      draft.bold
                        ? 'border-[#2962FF] bg-[#2962FF]/15 text-[#2962FF]'
                        : 'border-[#D1D4DC] dark:border-[#363A45]'
                    }`}
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={() => commitLive({ ...draft, italic: !draft.italic })}
                    className={`w-7 h-7 rounded border text-[13px] italic cursor-pointer ${
                      draft.italic
                        ? 'border-[#2962FF] bg-[#2962FF]/15 text-[#2962FF]'
                        : 'border-[#D1D4DC] dark:border-[#363A45]'
                    }`}
                  >
                    I
                  </button>
                </div>
              </div>

              <textarea
                rows={3}
                placeholder="Add text label..."
                value={draft.text ?? ''}
                onChange={(e) => commitLive({ ...draft, text: e.target.value })}
                className="w-full px-3 py-2 rounded-[6px] border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[13px] outline-none focus:border-[#2962FF] resize-none"
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="text-[11.5px] text-[#787B86]">Horizontal align</span>
                  <div className="flex rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] overflow-hidden">
                    {(['left', 'center', 'right'] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => commitLive({ ...draft, textAlign: al })}
                        className={`flex-1 py-1 text-[11.5px] capitalize cursor-pointer ${
                          (draft.textAlign ?? 'center') === al
                            ? 'bg-[#2962FF] text-white'
                            : 'hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                        }`}
                      >
                        {al}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-[11.5px] text-[#787B86]">Vertical align</span>
                  <div className="flex rounded-[5px] border border-[#D1D4DC] dark:border-[#363A45] overflow-hidden">
                    {(['top', 'middle', 'bottom'] as const).map((va) => (
                      <button
                        key={va}
                        type="button"
                        onClick={() => commitLive({ ...draft, textVAlign: va })}
                        className={`flex-1 py-1 text-[11.5px] capitalize cursor-pointer ${
                          (draft.textVAlign ?? 'top') === va
                            ? 'bg-[#2962FF] text-white'
                            : 'hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                        }`}
                      >
                        {va}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {(draft.tool === 'text' || draft.tool === 'callout') && (
                <div className="flex items-center justify-between pt-1">
                  {renderCheckbox(
                    Boolean(draft.showBackground),
                    (checked) => commitLive({ ...draft, showBackground: checked }),
                    'Background box',
                  )}
                  {renderColorButton(
                    'textBg',
                    draft.backgroundColor ?? (darkMode ? '#1E222D' : '#FFFFFF'),
                    (hex) => commitLive({ ...draft, backgroundColor: hex }),
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'coordinates' && (
            <div className="space-y-3">
              <div className="grid grid-cols-12 text-[11px] font-semibold uppercase tracking-wider text-[#787B86]">
                <span className="col-span-3">Anchor</span>
                {draft.tool !== 'vertical' && <span className="col-span-4">Price</span>}
                {draft.tool !== 'horizontal' && <span className="col-span-5">Date / Time</span>}
              </div>

              {isPos && posMetrics ? (
                <>
                  {renderAnchorEditor('Entry', draft.p1, (next) =>
                    commitLive({ ...draft, p1: next }),
                  )}
                  {renderAnchorEditor(
                    'Take Profit',
                    { time: posMetrics.endTime, price: posMetrics.targetPrice },
                    (next) =>
                      commitLive({
                        ...draft,
                        targetPrice: next.price,
                        p2: { time: Math.max(draft.p1.time + barStepSec * 2, next.time), price: next.price },
                      }),
                  )}
                  {renderAnchorEditor(
                    'Stop Loss',
                    { time: draft.p1.time, price: posMetrics.stopPrice },
                    (next) =>
                      commitLive({
                        ...draft,
                        stopPrice: next.price,
                        p3: { time: draft.p1.time, price: next.price },
                      }),
                    true,
                  )}
                </>
              ) : draft.tool === 'pattern' && draft.points && draft.points.length >= 2 ? (
                draft.points.map((pt, idx) => {
                  const labels = ['Point X', 'Point A', 'Point B', 'Point C', 'Point D'];
                  return (
                    <div key={idx}>
                      {renderAnchorEditor(labels[idx] ?? `Point ${idx + 1}`, pt, (next) => {
                        const pts = [...(draft.points ?? [])];
                        pts[idx] = next;
                        commitLive({
                          ...draft,
                          p1: pts[0],
                          p2: pts[pts.length - 1],
                          points: pts,
                        });
                      })}
                    </div>
                  );
                })
              ) : draft.tool === 'path' && draft.points && draft.points.length >= 2 ? (
                draft.points.map((pt, idx) => (
                  <div key={idx}>
                    {renderAnchorEditor(`Point ${idx + 1}`, pt, (next) => {
                      const pts = [...(draft.points ?? [])];
                      pts[idx] = next;
                      commitLive({
                        ...draft,
                        p1: pts[0],
                        p2: pts[pts.length - 1],
                        points: pts,
                      });
                    })}
                  </div>
                ))
              ) : (
                <>
                  {renderAnchorEditor(
                    '#1 (Price / Bar)',
                    draft.p1,
                    (next) => commitLive({ ...draft, p1: next }),
                    draft.tool === 'horizontal',
                    draft.tool === 'vertical',
                  )}
                  {draft.p2 &&
                    renderAnchorEditor('#2 (Price / Bar)', draft.p2, (next) =>
                      commitLive({ ...draft, p2: next }),
                    )}
                  {draft.p3 &&
                    renderAnchorEditor(
                      draft.tool === 'fib_ext' ? '#3 (Point C)' : '#3 (Width)',
                      draft.p3,
                      (next) => commitLive({ ...draft, p3: next }),
                    )}
                </>
              )}
            </div>
          )}

          {tab === 'visibility' && (
            <div className="space-y-3">
              <p className="text-[12px] text-[#787B86]">
                Choose which chart timeframes display this {meta.label.toLowerCase()}.
              </p>
              {(
                [
                  ['minutes', 'Minutes (1m – 45m)'],
                  ['hours', 'Hours (1h – 4h)'],
                  ['days', 'Days (1D)'],
                  ['weeks', 'Weeks (1W)'],
                  ['months', 'Months (1M – 12M)'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  {renderCheckbox(
                    draft.visibility?.[key] !== false,
                    (checked) => updateVisibility(key, checked),
                    label,
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer (TradingView Template/Defaults dropdown + Cancel / OK) */}
        <div className="px-5 py-3 border-t border-[#EBEBEB] dark:border-[#2A2E39] flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-[#1E222D]">
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDefaultsMenuOpen((v) => !v);
              }}
              className="px-3 py-1.5 rounded-[6px] border border-[#D1D4DC] dark:border-[#363A45] text-[12.5px] font-medium hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-1.5 cursor-pointer"
            >
              <span>Template</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#787B86]" />
            </button>
            {defaultsMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 bottom-10 z-50 w-48 rounded-md border border-[#E0E3EB] dark:border-[#363A45] bg-white dark:bg-[#1E222D] shadow-xl py-1 text-[12.5px]"
              >
                <button
                  type="button"
                  onClick={handleSaveAsDefault}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer"
                >
                  Apply as default
                </button>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer"
                >
                  Reset settings
                </button>
              </div>
            )}
          </div>

          {toastMsg && (
            <span className="text-[11px] text-[#089981] font-medium truncate">{toastMsg}</span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-1.5 rounded-[6px] border border-[#D1D4DC] dark:border-[#363A45] text-[13px] font-medium hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                // Persist position tool customization automatically on OK so colors, opacity,
                // labels, typography, borders, and visibility survive strategy switches, refreshes,
                // timeframe changes, backtesting sessions, and newly executed positions.
                if (draft.tool === 'long_pos' || draft.tool === 'short_pos') {
                  const styleDefaults = extractStyleDefaultsFromDrawing(draft);
                  saveToolDefaults('long_pos', styleDefaults);
                  saveToolDefaults('short_pos', styleDefaults);
                }
                onClose();
              }}
              className="px-4 py-1.5 rounded-[6px] bg-[#131722] dark:bg-[#2962FF] hover:opacity-90 text-white text-[13px] font-medium cursor-pointer"
            >
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
