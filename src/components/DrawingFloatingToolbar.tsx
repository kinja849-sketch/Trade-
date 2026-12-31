import {
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  EyeOff,
  GripVertical,
  Lock,
  PaintBucket,
  Play,
  Settings,
  Trash2,
  Unlock,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  DRAWING_TOOL_META,
  TRADINGVIEW_COLOR_PALETTE,
  colorWithAlpha,
} from '../lib/drawingEngine';
import type { ChartDrawing } from '../types/trading';

interface DrawingFloatingToolbarProps {
  drawing: ChartDrawing;
  darkMode: boolean;
  onUpdate: (updated: ChartDrawing) => void;
  onClone: (drawing: ChartDrawing) => void;
  onDelete: (id: string) => void;
  onOpenSettings: (drawing: ChartDrawing) => void;
  onCreateOrderFromPosition?: (drawing: ChartDrawing) => void;
}

const TOOLBAR_POS_KEY = 'stratview_drawing_toolbar_pos_v1';

export const DrawingFloatingToolbar: React.FC<DrawingFloatingToolbarProps> = ({
  drawing,
  onUpdate,
  onClone,
  onDelete,
  onOpenSettings,
  onCreateOrderFromPosition,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    try {
      const raw = localStorage.getItem(TOOLBAR_POS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return { x: 180, y: 12 };
  });

  const [openMenu, setOpenMenu] = useState<'stroke' | 'fill' | 'width' | 'style' | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpenMenu(null);
    const parent = barRef.current?.parentElement;
    if (!parent || !barRef.current) return;
    const maxW = Math.max(8, parent.clientWidth - barRef.current.offsetWidth - 8);
    const maxH = Math.max(8, parent.clientHeight - 48);
    setPos((curr) => {
      const clampedX = Math.max(8, Math.min(maxW, curr.x));
      const clampedY = Math.max(8, Math.min(maxH, curr.y));
      return clampedX === curr.x && clampedY === curr.y ? curr : { x: clampedX, y: clampedY };
    });
  }, [drawing.id]);

  useEffect(() => {
    if (!openMenu) return;
    const onOutside = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, [openMenu]);

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    const parent = barRef.current?.parentElement;
    const maxW = (parent?.clientWidth ?? 900) - (barRef.current?.offsetWidth ?? 320) - 8;
    const maxH = (parent?.clientHeight ?? 500) - 48;
    const nextX = Math.max(8, Math.min(Math.max(8, maxW), dragRef.current.origX + (e.clientX - dragRef.current.startX)));
    const nextY = Math.max(8, Math.min(Math.max(8, maxH), dragRef.current.origY + (e.clientY - dragRef.current.startY)));
    setPos({ x: nextX, y: nextY });
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    dragRef.current = null;
    try {
      localStorage.setItem(TOOLBAR_POS_KEY, JSON.stringify(pos));
    } catch {
      // ignore
    }
  };

  const meta = DRAWING_TOOL_META[drawing.tool];
  const isPos = drawing.tool === 'long_pos' || drawing.tool === 'short_pos';
  const showStrokeControls = !isPos && drawing.tool !== 'text' && drawing.tool !== 'marker';
  const showFillControl = meta.supportsFill && drawing.tool !== 'fib' && drawing.tool !== 'fib_ext' && !isPos;
  const activeWidth = drawing.lineWidth ?? 2;
  const activeStyle = drawing.lineStyle ?? 'solid';

  return (
    <div
      ref={barRef}
      style={{ left: pos.x, top: pos.y }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="absolute z-40 flex items-center gap-0.5 rounded-[7px] border border-[#E0E3EB] dark:border-[#2A2E39] bg-white/98 dark:bg-[#1E222D]/98 px-1 py-1 shadow-[0_4px_16px_rgba(19,23,34,0.18)] text-[#131722] dark:text-[#D1D4DC] select-none"
    >
      {/* Draggable Grip */}
      <div
        onPointerDown={startDrag}
        onPointerMove={onDragMove}
        onPointerUp={endDrag}
        title="Drag floating toolbar"
        className="px-0.5 py-1 text-[#9598A1] hover:text-[#131722] dark:hover:text-white cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </div>

      {/* Quick Profit & Stop Color Swatches for Long/Short Position Tools */}
      {isPos && (
        <div className="flex items-center gap-1 px-1">
          <label
            title="Profit Zone Color"
            className="w-5 h-5 rounded border border-[#D1D4DC] dark:border-[#363A45] overflow-hidden cursor-pointer flex items-center justify-center"
            style={{ backgroundColor: drawing.profitColor ?? '#089981' }}
          >
            <input
              type="color"
              value={drawing.profitColor ?? '#089981'}
              onChange={(e) => onUpdate({ ...drawing, profitColor: e.target.value })}
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </label>
          <label
            title="Stop Zone Color"
            className="w-5 h-5 rounded border border-[#D1D4DC] dark:border-[#363A45] overflow-hidden cursor-pointer flex items-center justify-center"
            style={{ backgroundColor: drawing.stopColor ?? '#F23645' }}
          >
            <input
              type="color"
              value={drawing.stopColor ?? '#F23645'}
              onChange={(e) => onUpdate({ ...drawing, stopColor: e.target.value })}
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </label>
        </div>
      )}

      {/* Stroke / Primary Color Swatch */}
      {!isPos && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'stroke' ? null : 'stroke')}
            title="Line / Color"
            className="h-7 w-7 rounded flex flex-col items-center justify-center hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer"
          >
            <span className="w-4 h-4 rounded-[3px] border border-black/15 dark:border-white/20" style={{ backgroundColor: drawing.color }} />
          </button>
          {openMenu === 'stroke' && (
            <div className="absolute left-0 top-9 z-50 w-[228px] p-2.5 rounded-lg border border-[#E0E3EB] dark:border-[#363A45] bg-white dark:bg-[#1E222D] shadow-2xl space-y-2">
              <div className="grid grid-cols-8 gap-1">
                {TRADINGVIEW_COLOR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      onUpdate({
                        ...drawing,
                        color: hex,
                        ...(drawing.tool === 'text' ? { textColor: hex } : {}),
                      });
                      setOpenMenu(null);
                    }}
                    className={`w-5 h-5 rounded-[3px] border cursor-pointer transition-transform hover:scale-110 ${
                      drawing.color.toLowerCase() === hex.toLowerCase()
                        ? 'ring-2 ring-[#2962FF] border-white'
                        : 'border-black/15 dark:border-white/15'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1.5 border-t border-[#EBEBEB] dark:border-[#2A2E39]">
                <input
                  type="color"
                  value={drawing.color.startsWith('#') ? drawing.color.slice(0, 7) : '#2962FF'}
                  onChange={(e) => onUpdate({ ...drawing, color: e.target.value })}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                />
                <span className="text-[11px] font-mono text-[#787B86] uppercase">{drawing.color}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Fill Color & Opacity Swatch */}
      {showFillControl && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'fill' ? null : 'fill')}
            title="Fill color & opacity"
            className="h-7 px-1.5 rounded flex items-center gap-1 hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer"
          >
            <PaintBucket className="w-3.5 h-3.5 text-[#787B86]" />
            <span
              className="w-3 h-3 rounded-[2px] border border-black/20"
              style={{
                backgroundColor: colorWithAlpha(
                  drawing.fillColor ?? drawing.color,
                  drawing.showFill === false ? 0 : drawing.fillOpacity ?? 18,
                ),
              }}
            />
          </button>
          {openMenu === 'fill' && (
            <div className="absolute left-0 top-9 z-50 w-[228px] p-2.5 rounded-lg border border-[#E0E3EB] dark:border-[#363A45] bg-white dark:bg-[#1E222D] shadow-2xl space-y-2">
              <div className="grid grid-cols-8 gap-1">
                {TRADINGVIEW_COLOR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() =>
                      onUpdate({ ...drawing, showFill: true, fillColor: hex })
                    }
                    className={`w-5 h-5 rounded-[3px] border cursor-pointer transition-transform hover:scale-110 ${
                      (drawing.fillColor ?? drawing.color).toLowerCase() === hex.toLowerCase()
                        ? 'ring-2 ring-[#2962FF] border-white'
                        : 'border-black/15 dark:border-white/15'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1.5 border-t border-[#EBEBEB] dark:border-[#2A2E39]">
                <span className="text-[11px] text-[#787B86]">Opacity</span>
                <input
                  type="range"
                  min={0}
                  max={80}
                  value={drawing.showFill === false ? 0 : drawing.fillOpacity ?? 16}
                  onChange={(e) => {
                    const op = Number(e.target.value);
                    onUpdate({ ...drawing, showFill: op > 0, fillOpacity: op });
                  }}
                  className="flex-1 accent-[#2962FF]"
                />
                <span className="text-[11px] font-mono w-7 text-right">
                  {drawing.showFill === false ? 0 : drawing.fillOpacity ?? 16}%
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Line Width Selector */}
      {showStrokeControls && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'width' ? null : 'width')}
            title="Line thickness"
            className="h-7 px-1.5 rounded flex items-center gap-1 hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] text-[11px] font-mono cursor-pointer"
          >
            <span className="w-4 bg-current rounded-full" style={{ height: Math.max(1, activeWidth) }} />
            <span>{activeWidth}px</span>
          </button>
          {openMenu === 'width' && (
            <div className="absolute left-0 top-9 z-50 w-28 rounded-md border border-[#E0E3EB] dark:border-[#363A45] bg-white dark:bg-[#1E222D] shadow-xl py-1">
              {([1, 2, 3, 4] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => {
                    onUpdate({ ...drawing, lineWidth: w });
                    setOpenMenu(null);
                  }}
                  className={`w-full px-3 py-1.5 flex items-center justify-between text-[12px] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer ${
                    activeWidth === w ? 'text-[#2962FF] font-semibold' : ''
                  }`}
                >
                  <span className="w-10 bg-current rounded-full" style={{ height: w }} />
                  <span className="font-mono text-[11px]">{w}px</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Line Style Selector */}
      {showStrokeControls && drawing.tool !== 'brush' && drawing.tool !== 'highlighter' && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'style' ? null : 'style')}
            title="Line style"
            className="h-7 px-1.5 rounded flex items-center justify-center hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer"
          >
            <svg width="20" height="12" viewBox="0 0 20 12">
              <line
                x1="1"
                y1="6"
                x2="19"
                y2="6"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray={
                  activeStyle === 'dashed' ? '5 3' : activeStyle === 'dotted' ? '2 2.5' : undefined
                }
              />
            </svg>
          </button>
          {openMenu === 'style' && (
            <div className="absolute left-0 top-9 z-50 w-32 rounded-md border border-[#E0E3EB] dark:border-[#363A45] bg-white dark:bg-[#1E222D] shadow-xl py-1">
              {(
                [
                  ['solid', 'Solid', undefined],
                  ['dashed', 'Dashed', '5 3'],
                  ['dotted', 'Dotted', '2 2.5'],
                ] as const
              ).map(([st, label, dash]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    onUpdate({ ...drawing, lineStyle: st });
                    setOpenMenu(null);
                  }}
                  className={`w-full px-3 py-1.5 flex items-center justify-between text-[12px] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer ${
                    activeStyle === st ? 'text-[#2962FF] font-semibold' : ''
                  }`}
                >
                  <span>{label}</span>
                  <svg width="24" height="10" viewBox="0 0 24 10">
                    <line
                      x1="1"
                      y1="5"
                      x2="23"
                      y2="5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeDasharray={dash}
                    />
                  </svg>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <span className="h-4 w-px bg-[#E0E3EB] dark:bg-[#2A2E39] mx-0.5" />

      {/* Create Order from Long/Short Position Tool (TradingView parity) */}
      {isPos && onCreateOrderFromPosition && (
        <button
          type="button"
          onClick={() => onCreateOrderFromPosition(drawing)}
          title="Create limit/stop/market order with this position's Entry, SL and TP"
          className={`h-7 px-2 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
            drawing.tool === 'long_pos'
              ? 'bg-[#089981]/12 text-[#089981] hover:bg-[#089981] hover:text-white'
              : 'bg-[#F23645]/12 text-[#F23645] hover:bg-[#F23645] hover:text-white'
          }`}
        >
          <Play className="w-3 h-3" />
          <span>Create Order</span>
        </button>
      )}

      {/* Settings Gear */}
      <button
        type="button"
        onClick={() => onOpenSettings(drawing)}
        title="Drawing settings (Double-click drawing)"
        className="h-7 w-7 rounded flex items-center justify-center text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer"
      >
        <Settings className="w-3.5 h-3.5" />
      </button>

      {/* Clone */}
      <button
        type="button"
        onClick={() => onClone(drawing)}
        title="Clone drawing"
        className="h-7 w-7 rounded flex items-center justify-center text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer"
      >
        <Copy className="w-3.5 h-3.5" />
      </button>

      {/* Per-Drawing Lock / Unlock */}
      <button
        type="button"
        onClick={() => onUpdate({ ...drawing, locked: !drawing.locked })}
        title={drawing.locked ? 'Unlock this drawing' : 'Lock this drawing'}
        className={`h-7 w-7 rounded flex items-center justify-center hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer ${
          drawing.locked ? 'text-[#2962FF]' : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white'
        }`}
      >
        {drawing.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
      </button>

      {/* Hide this drawing */}
      <button
        type="button"
        onClick={() => onUpdate({ ...drawing, hidden: true })}
        title="Hide this drawing (restore in Object Tree)"
        className="h-7 w-7 rounded flex items-center justify-center text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] cursor-pointer"
      >
        <EyeOff className="w-3.5 h-3.5" />
      </button>

      {/* Delete */}
      <button
        type="button"
        onClick={() => onDelete(drawing.id)}
        title="Remove drawing (Del)"
        className="h-7 w-7 rounded flex items-center justify-center text-[#787B86] hover:text-[#F23645] hover:bg-[#F23645]/10 cursor-pointer"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

interface DrawingContextMenuProps {
  x: number;
  y: number;
  drawing: ChartDrawing;
  onOpenSettings: (drawing: ChartDrawing) => void;
  onCreateOrderFromPosition?: (drawing: ChartDrawing) => void;
  onClone: (drawing: ChartDrawing) => void;
  onToggleLock: (drawing: ChartDrawing) => void;
  onHide: (drawing: ChartDrawing) => void;
  onBringToFront: (drawing: ChartDrawing) => void;
  onSendToBack: (drawing: ChartDrawing) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export const DrawingContextMenu: React.FC<DrawingContextMenuProps> = ({
  x,
  y,
  drawing,
  onOpenSettings,
  onCreateOrderFromPosition,
  onClone,
  onToggleLock,
  onHide,
  onBringToFront,
  onSendToBack,
  onDelete,
  onClose,
}) => {
  const meta = DRAWING_TOOL_META[drawing.tool];
  const isPos = drawing.tool === 'long_pos' || drawing.tool === 'short_pos';
  return (
    <div
      style={{ left: x, top: y }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="absolute z-50 w-56 rounded-md border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] shadow-2xl py-1.5 text-xs text-[#131722] dark:text-[#D1D4DC]"
    >
      <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#787B86] border-b border-[#EBEBEB] dark:border-[#2A2E39] mb-1">
        {meta.label}
      </div>
      {isPos && onCreateOrderFromPosition && (
        <>
          <button
            type="button"
            onClick={() => {
              onCreateOrderFromPosition(drawing);
              onClose();
            }}
            className={`w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 font-medium cursor-pointer ${
              drawing.tool === 'long_pos' ? 'text-[#089981]' : 'text-[#F23645]'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>Create limit/market order...</span>
          </button>
          <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
        </>
      )}
      <button
        type="button"
        onClick={() => {
          onOpenSettings(drawing);
          onClose();
        }}
        className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 cursor-pointer"
      >
        <Settings className="w-3.5 h-3.5 text-[#787B86]" />
        <span>Settings...</span>
      </button>
      <button
        type="button"
        onClick={() => {
          onClone(drawing);
          onClose();
        }}
        className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 cursor-pointer"
      >
        <Copy className="w-3.5 h-3.5 text-[#787B86]" />
        <span>Clone</span>
      </button>
      <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
      <button
        type="button"
        onClick={() => {
          onBringToFront(drawing);
          onClose();
        }}
        className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 cursor-pointer"
      >
        <ArrowUpToLine className="w-3.5 h-3.5 text-[#787B86]" />
        <span>Bring to front</span>
      </button>
      <button
        type="button"
        onClick={() => {
          onSendToBack(drawing);
          onClose();
        }}
        className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 cursor-pointer"
      >
        <ArrowDownToLine className="w-3.5 h-3.5 text-[#787B86]" />
        <span>Send to back</span>
      </button>
      <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
      <button
        type="button"
        onClick={() => {
          onToggleLock(drawing);
          onClose();
        }}
        className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 cursor-pointer"
      >
        {drawing.locked ? (
          <Unlock className="w-3.5 h-3.5 text-[#2962FF]" />
        ) : (
          <Lock className="w-3.5 h-3.5 text-[#787B86]" />
        )}
        <span>{drawing.locked ? 'Unlock' : 'Lock'}</span>
      </button>
      <button
        type="button"
        onClick={() => {
          onHide(drawing);
          onClose();
        }}
        className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 cursor-pointer"
      >
        <EyeOff className="w-3.5 h-3.5 text-[#787B86]" />
        <span>Hide</span>
      </button>
      <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
      <button
        type="button"
        onClick={() => {
          onDelete(drawing.id);
          onClose();
        }}
        className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] text-[#F23645] flex items-center gap-2 cursor-pointer"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>Remove</span>
      </button>
    </div>
  );
};
