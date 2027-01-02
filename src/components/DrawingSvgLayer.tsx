import React from 'react';
import {
  DEFAULT_FIB_EXTENSION_LEVELS,
  DEFAULT_FIB_RETRACEMENT_LEVELS,
  channelBaselinePriceAt,
  colorWithAlpha,
  computeRangeStats,
  extendLineSegment,
  getChannelPriceDelta,
  getStrokeDashArray,
} from '../lib/drawingEngine';
import {
  evaluatePositionDrawingTrigger,
  formatCompactQty,
  formatSignedCurrency,
} from '../lib/positionEngine';
import type { ChartDrawing, DrawingAnchor, DrawingToolType, OHLCVBar } from '../types/trading';

export type EditHandleMode =
  | 'move'
  | 'p1'
  | 'p2'
  | 'p3'
  | 'pos_tp'
  | 'pos_sl'
  | 'pos_width'
  | 'rect_tl'
  | 'rect_tr'
  | 'rect_bl'
  | 'rect_br'
  | `pt_${number}`;

export interface DrawingSvgLayerProps {
  drawings: ChartDrawing[];
  draftDrawing: ChartDrawing | null;
  pendingPoints: DrawingAnchor[];
  selectedDrawingId: string | null;
  hoveredDrawingId: string | null;
  activeTool: DrawingToolType;
  drawingsLocked: boolean;
  darkMode: boolean;
  precision: number;
  minMove: number;
  barStepSec: number;
  bars: OHLCVBar[];
  livePrice?: number;
  plotRight: number;
  plotBottom: number;
  magnetSnapPoint: { x: number; y: number } | null;
  timeToX: (time: number) => number | null;
  priceToY: (price: number) => number | null;
  onStartEdit: (e: React.PointerEvent<SVGElement>, d: ChartDrawing, mode: EditHandleMode) => void;
  onHoverDrawing: (id: string | null) => void;
  onDoubleClickDrawing: (e: React.MouseEvent<SVGElement>, d: ChartDrawing) => void;
  onContextMenuDrawing: (e: React.MouseEvent<SVGElement>, d: ChartDrawing) => void;
}

function fmtPrice(v: number, precision: number): string {
  return Number.isFinite(v) ? v.toFixed(precision) : '—';
}

export const DrawingSvgLayer: React.FC<DrawingSvgLayerProps> = ({
  drawings,
  draftDrawing,
  pendingPoints,
  selectedDrawingId,
  hoveredDrawingId,
  activeTool,
  drawingsLocked,
  darkMode,
  precision,
  minMove,
  barStepSec,
  bars,
  livePrice,
  plotRight,
  plotBottom,
  magnetSnapPoint,
  timeToX,
  priceToY,
  onStartEdit,
  onHoverDrawing,
  onDoubleClickDrawing,
  onContextMenuDrawing,
}) => {
  const stopNativeMouse = (e: React.MouseEvent<SVGElement>) => {
    // Prevent Lightweight Charts' native mousedown listener from starting a chart pan while grabbing a drawing
    e.stopPropagation();
  };

  const renderShape = (d: ChartDrawing, isDraft: boolean) => {
    const isSelected = !isDraft && selectedDrawingId === d.id;
    const isHovered = !isDraft && hoveredDrawingId === d.id;
    const isLocked = Boolean(drawingsLocked || d.locked);
    const canInteract = !isDraft && (activeTool === 'cursor' || isSelected);
    const canDrag = canInteract && !isLocked;

    const lineWidth = d.lineWidth ?? 2;
    const dash = getStrokeDashArray(d.lineStyle, isDraft);
    const showHandles = isSelected || isHovered || isDraft;

    const x1 = timeToX(d.p1.time);
    const y1 = priceToY(d.p1.price);
    const x2 = d.p2 ? timeToX(d.p2.time) : null;
    const y2 = d.p2 ? priceToY(d.p2.price) : null;

    const bodyEvents = canInteract
      ? {
          onMouseDown: stopNativeMouse,
          onPointerDown: (ev: React.PointerEvent<SVGElement>) => onStartEdit(ev, d, 'move'),
          onPointerEnter: () => onHoverDrawing(d.id),
          onPointerLeave: () => onHoverDrawing(null),
          onDoubleClick: (ev: React.MouseEvent<SVGElement>) => {
            ev.stopPropagation();
            onDoubleClickDrawing(ev, d);
          },
          onContextMenu: (ev: React.MouseEvent<SVGElement>) => {
            ev.preventDefault();
            ev.stopPropagation();
            onContextMenuDrawing(ev, d);
          },
        }
      : {};

    const bodyCursor = canDrag ? 'pointer-events-auto cursor-move' : canInteract ? 'pointer-events-auto cursor-pointer' : undefined;

    const renderHandle = (
      cx: number,
      cy: number,
      mode: EditHandleMode,
      cursor = 'cursor-grab active:cursor-grabbing',
      strokeOverride?: string,
    ) => {
      if (!showHandles) return null;
      const strokeCol = strokeOverride ?? (isSelected ? '#2962FF' : d.color);
      if (isDraft || isLocked) {
        return (
          <circle
            cx={cx}
            cy={cy}
            r={3.5}
            fill={darkMode ? '#131722' : '#FFFFFF'}
            stroke={strokeCol}
            strokeWidth={1.6}
          />
        );
      }
      return (
        <g
          onMouseDown={stopNativeMouse}
          onPointerDown={(ev) => onStartEdit(ev, d, mode)}
          onPointerEnter={() => onHoverDrawing(d.id)}
          className={`pointer-events-auto ${cursor}`}
        >
          <circle cx={cx} cy={cy} r={10} fill="transparent" />
          <circle
            cx={cx}
            cy={cy}
            r={isSelected ? 5 : 4}
            fill={darkMode ? '#131722' : '#FFFFFF'}
            stroke={strokeCol}
            strokeWidth={isSelected ? 2 : 1.6}
          />
        </g>
      );
    };

    const renderAttachedText = (
      tx: number,
      ty: number,
      anchor: 'start' | 'middle' | 'end' = 'middle',
      angleDeg = 0,
    ) => {
      if (!d.text) return null;
      const lines = d.text.split('\n');
      const fz = d.fontSize ?? 12;
      const col = d.textColor ?? d.color;
      return (
        <text
          x={tx}
          y={ty}
          textAnchor={anchor}
          fill={col}
          fontSize={fz}
          fontWeight={d.bold ? '700' : '500'}
          fontStyle={d.italic ? 'italic' : 'normal'}
          transform={angleDeg !== 0 ? `rotate(${angleDeg} ${tx} ${ty})` : undefined}
          fontFamily="-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, sans-serif"
        >
          {lines.map((line, i) => (
            <tspan key={i} x={tx} dy={i === 0 ? 0 : fz + 3}>
              {line}
            </tspan>
          ))}
        </text>
      );
    };

    // 1. HORIZONTAL LINE
    if (d.tool === 'horizontal' && y1 != null) {
      const align = d.textAlign ?? 'right';
      const tx = align === 'left' ? 14 : align === 'center' ? plotRight / 2 : plotRight - 14;
      const anchor = align === 'left' ? 'start' : align === 'center' ? 'middle' : 'end';
      const ty = d.textVAlign === 'bottom' ? y1 + 14 : d.textVAlign === 'middle' ? y1 + 4 : y1 - 6;
      return (
        <g key={d.id} {...bodyEvents} className={canDrag ? 'pointer-events-auto cursor-ns-resize' : bodyCursor}>
          <line x1={0} y1={y1} x2={plotRight} y2={y1} stroke="transparent" strokeWidth={14} />
          <line
            x1={0}
            y1={y1}
            x2={plotRight}
            y2={y1}
            stroke={d.color}
            strokeWidth={isSelected ? lineWidth + 0.6 : lineWidth}
            strokeDasharray={dash}
          />
          {renderAttachedText(tx, ty, anchor)}
          {showHandles && renderHandle(Math.min(plotRight - 40, Math.max(40, x1 ?? plotRight / 2)), y1, 'p1', 'cursor-ns-resize')}
        </g>
      );
    }

    // 2. HORIZONTAL RAY
    if (d.tool === 'horizontal_ray' && x1 != null && y1 != null) {
      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <line x1={x1} y1={y1} x2={plotRight} y2={y1} stroke="transparent" strokeWidth={14} />
          <line
            x1={x1}
            y1={y1}
            x2={plotRight}
            y2={y1}
            stroke={d.color}
            strokeWidth={isSelected ? lineWidth + 0.6 : lineWidth}
            strokeDasharray={dash}
          />
          {renderAttachedText(Math.min(plotRight - 14, x1 + 60), y1 - 6, 'start')}
          {renderHandle(x1, y1, 'p1')}
        </g>
      );
    }

    // 3. VERTICAL LINE
    if (d.tool === 'vertical' && x1 != null) {
      return (
        <g key={d.id} {...bodyEvents} className={canDrag ? 'pointer-events-auto cursor-ew-resize' : bodyCursor}>
          <line x1={x1} y1={0} x2={x1} y2={plotBottom} stroke="transparent" strokeWidth={14} />
          <line
            x1={x1}
            y1={0}
            x2={x1}
            y2={plotBottom}
            stroke={d.color}
            strokeWidth={isSelected ? lineWidth + 0.6 : lineWidth}
            strokeDasharray={dash}
          />
          {renderAttachedText(x1 + 6, 36, 'start')}
          {showHandles && renderHandle(x1, Math.min(plotBottom - 30, Math.max(30, y1 ?? plotBottom / 2)), 'p1', 'cursor-ew-resize')}
        </g>
      );
    }

    // 4. CROSS LINE
    if (d.tool === 'cross_line' && x1 != null && y1 != null) {
      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <line x1={0} y1={y1} x2={plotRight} y2={y1} stroke="transparent" strokeWidth={14} />
          <line x1={x1} y1={0} x2={x1} y2={plotBottom} stroke="transparent" strokeWidth={14} />
          <line x1={0} y1={y1} x2={plotRight} y2={y1} stroke={d.color} strokeWidth={lineWidth} strokeDasharray={dash} />
          <line x1={x1} y1={0} x2={x1} y2={plotBottom} stroke={d.color} strokeWidth={lineWidth} strokeDasharray={dash} />
          {renderAttachedText(x1 + 8, y1 - 8, 'start')}
          {renderHandle(x1, y1, 'p1')}
        </g>
      );
    }

    // 5. TREND LINE / RAY / EXTENDED LINE / INFO LINE / ARROW
    if (
      (d.tool === 'trendline' ||
        d.tool === 'ray' ||
        d.tool === 'extended' ||
        d.tool === 'info_line' ||
        d.tool === 'arrow') &&
      x1 != null &&
      y1 != null &&
      x2 != null &&
      y2 != null
    ) {
      const extLeft = d.tool === 'extended' ? d.extendLeft !== false : Boolean(d.extendLeft);
      const extRight =
        d.tool === 'ray' || d.tool === 'extended' ? d.extendRight !== false : Boolean(d.extendRight);
      const { sx1, sy1, sx2, sy2 } = extendLineSegment(
        x1,
        y1,
        x2,
        y2,
        extLeft,
        extRight,
        plotRight,
        plotBottom,
      );

      const dx = x2 - x1;
      const dy = y2 - y1;
      const angleRad = Math.atan2(dy, dx);
      const arrowLen = 11 + lineWidth;
      const ax1 = x2 - arrowLen * Math.cos(angleRad - Math.PI / 6);
      const ay1 = y2 - arrowLen * Math.sin(angleRad - Math.PI / 6);
      const ax2 = x2 - arrowLen * Math.cos(angleRad + Math.PI / 6);
      const ay2 = y2 - arrowLen * Math.sin(angleRad + Math.PI / 6);

      const showAnyStats =
        d.tool === 'info_line' ||
        Boolean(d.showStats || d.showAngle || d.showBarsRange || d.showDateTimeRange);
      const stats =
        showAnyStats && d.p2
          ? computeRangeStats(d.p1, d.p2, bars, barStepSec, minMove, dx, dy)
          : null;

      const statParts: string[] = [];
      if (stats) {
        if (d.tool === 'info_line' || d.showStats) {
          const sign = stats.priceDiff >= 0 ? '+' : '';
          statParts.push(
            `${sign}${fmtPrice(stats.priceDiff, precision)} (${sign}${stats.pricePct.toFixed(2)}%)`,
          );
        }
        if (d.tool === 'info_line' || d.showBarsRange) {
          statParts.push(`${stats.barCount} bars`);
        }
        if (d.tool === 'info_line' || d.showDateTimeRange) {
          statParts.push(stats.durationLabel);
        }
        if (d.tool === 'info_line' || d.showAngle) {
          statParts.push(`${stats.angleDeg}°`);
        }
      }

      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      let textAngle = (angleRad * 180) / Math.PI;
      if (textAngle > 90) textAngle -= 180;
      if (textAngle < -90) textAngle += 180;

      const statsText = statParts.join('  ·  ');
      const statsBoxW = Math.max(118, statsText.length * 6.2 + 18);

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <line x1={sx1} y1={sy1} x2={sx2} y2={sy2} stroke="transparent" strokeWidth={15} />
          <line
            x1={sx1}
            y1={sy1}
            x2={sx2}
            y2={sy2}
            stroke={d.color}
            strokeWidth={isSelected ? lineWidth + 0.6 : lineWidth}
            strokeDasharray={dash}
          />
          {d.tool === 'arrow' && (
            <polyline
              points={`${ax1},${ay1} ${x2},${y2} ${ax2},${ay2}`}
              fill="none"
              stroke={d.color}
              strokeWidth={isSelected ? lineWidth + 0.6 : lineWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {statsText && (
            <g>
              <rect
                x={midX - statsBoxW / 2}
                y={midY + 10}
                width={statsBoxW}
                height={20}
                rx={4}
                fill={darkMode ? 'rgba(30, 34, 45, 0.94)' : 'rgba(255, 255, 255, 0.95)'}
                stroke={d.color}
                strokeWidth={0.9}
              />
              <text
                x={midX}
                y={midY + 23.5}
                textAnchor="middle"
                fill={darkMode ? '#D1D4DC' : '#131722'}
                fontSize="10"
                fontFamily="monospace"
              >
                {statsText}
              </text>
            </g>
          )}
          {renderAttachedText(midX, midY - 8, 'middle', textAngle)}
          {renderHandle(x1, y1, 'p1')}
          {renderHandle(x2, y2, 'p2')}
        </g>
      );
    }

    // 6. PARALLEL CHANNEL (True 3-Point Price-Anchored Channel)
    if (d.tool === 'channel' && x1 != null && y1 != null && x2 != null && y2 != null) {
      const defaultPriceOffset = Math.max(Math.abs(d.p2 ? d.p2.price - d.p1.price : 0) * 0.25, minMove * 30);
      const deltaPrice = getChannelPriceDelta(d, defaultPriceOffset);
      const y1b = priceToY(d.p1.price + deltaPrice);
      const y2b = d.p2 ? priceToY(d.p2.price + deltaPrice) : null;
      if (y1b == null || y2b == null) return null;

      const extL = Boolean(d.extendLeft);
      const extR = Boolean(d.extendRight);
      const topLine = extendLineSegment(x1, y1, x2, y2, extL, extR, plotRight, plotBottom);
      const botLine = extendLineSegment(x1, y1b, x2, y2b, extL, extR, plotRight, plotBottom);
      const midLine = extendLineSegment(
        x1,
        (y1 + y1b) / 2,
        x2,
        (y2 + y2b) / 2,
        extL,
        extR,
        plotRight,
        plotBottom,
      );

      // P3 drag handle sits at the center of the parallel line (or actual p3 location)
      const p3X = d.p3 ? (timeToX(d.p3.time) ?? (x1 + x2) / 2) : (x1 + x2) / 2;
      const p3BasePrice = d.p2 && d.p3 ? channelBaselinePriceAt(d.p1, d.p2, d.p3.time) : (d.p1.price + (d.p2?.price ?? d.p1.price)) / 2;
      const p3Y = priceToY(p3BasePrice + deltaPrice) ?? (y1b + y2b) / 2;

      const fillCol =
        d.showFill === false
          ? 'transparent'
          : colorWithAlpha(d.fillColor ?? d.color, d.fillOpacity ?? 15);

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <polygon
            points={`${topLine.sx1},${topLine.sy1} ${topLine.sx2},${topLine.sy2} ${botLine.sx2},${botLine.sy2} ${botLine.sx1},${botLine.sy1}`}
            fill={fillCol}
          />
          <line x1={topLine.sx1} y1={topLine.sy1} x2={topLine.sx2} y2={topLine.sy2} stroke="transparent" strokeWidth={14} />
          <line x1={botLine.sx1} y1={botLine.sy1} x2={botLine.sx2} y2={botLine.sy2} stroke="transparent" strokeWidth={14} />
          <line x1={topLine.sx1} y1={topLine.sy1} x2={topLine.sx2} y2={topLine.sy2} stroke={d.color} strokeWidth={lineWidth} strokeDasharray={dash} />
          <line x1={botLine.sx1} y1={botLine.sy1} x2={botLine.sx2} y2={botLine.sy2} stroke={d.color} strokeWidth={lineWidth} strokeDasharray={dash} />
          {d.showMiddleLine !== false && (
            <line
              x1={midLine.sx1}
              y1={midLine.sy1}
              x2={midLine.sx2}
              y2={midLine.sy2}
              stroke={d.color}
              strokeWidth={1}
              strokeDasharray="4 4"
              strokeOpacity={0.75}
            />
          )}
          {renderHandle(x1, y1, 'p1')}
          {renderHandle(x2, y2, 'p2')}
          {renderHandle(p3X, p3Y, 'p3', 'cursor-ns-resize')}
        </g>
      );
    }

    // 7. FIBONACCI RETRACEMENT (Exact TradingView Math: P1=1.000, P2=0.000 + customizable levels & fills)
    if (d.tool === 'fib' && x1 != null && y1 != null && x2 != null && y2 != null && d.p2) {
      const levels = (d.fibLevels ?? DEFAULT_FIB_RETRACEMENT_LEVELS)
        .filter((l) => l.enabled)
        .sort((a, b) => a.level - b.level);
      const rawLeft = Math.min(x1, x2);
      const rawRight = Math.max(x1, x2);
      const left = d.extendLeft ? 0 : rawLeft;
      const right = d.extendRight ? plotRight : Math.max(rawRight, rawLeft + 60);

      const pStart = d.fibReverse ? d.p2.price : d.p1.price; // 1.000 level
      const pEnd = d.fibReverse ? d.p1.price : d.p2.price; // 0.000 level
      const bgAlpha = d.fibBgOpacity ?? 12;

      const computed = levels
        .map((cfg) => {
          const price = pEnd + (pStart - pEnd) * cfg.level;
          const y = priceToY(price);
          return y != null ? { ...cfg, price, y } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      const labelAlign = d.fibLabelAlign ?? 'left';
      const labelX =
        labelAlign === 'left'
          ? left + 5
          : labelAlign === 'center'
            ? (left + right) / 2
            : right - 5;
      const textAnchor =
        labelAlign === 'left' ? 'start' : labelAlign === 'center' ? 'middle' : 'end';

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          {/* Shaded color bands between adjacent enabled levels */}
          {bgAlpha > 0 &&
            computed.slice(0, -1).map((curr, idx) => {
              const next = computed[idx + 1];
              const bandTop = Math.min(curr.y, next.y);
              const bandH = Math.abs(next.y - curr.y);
              return (
                <rect
                  key={`band-${idx}`}
                  x={left}
                  y={bandTop}
                  width={Math.max(1, right - left)}
                  height={bandH}
                  fill={colorWithAlpha(next.color, bgAlpha)}
                />
              );
            })}

          {/* Diagonal trend connector between P1 and P2 */}
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={d.color}
            strokeWidth={1}
            strokeDasharray="4 4"
            strokeOpacity={0.75}
          />

          {/* Horizontal Fib lines + labels */}
          {computed.map((lvl) => {
            const lvlStr =
              d.fibLevelsFormat === 'percent'
                ? `${(lvl.level * 100).toFixed(1)}%`
                : `${lvl.level}`;
            const parts: string[] = [];
            if (d.fibShowLevels !== false) parts.push(lvlStr);
            if (d.fibShowPrices !== false) parts.push(`(${fmtPrice(lvl.price, precision)})`);
            return (
              <g key={`lvl-${lvl.level}`}>
                <line x1={left} y1={lvl.y} x2={right} y2={lvl.y} stroke="transparent" strokeWidth={8} />
                <line
                  x1={left}
                  y1={lvl.y}
                  x2={right}
                  y2={lvl.y}
                  stroke={lvl.color}
                  strokeWidth={isSelected ? Math.max(1.25, lineWidth) : lineWidth}
                  strokeDasharray={dash}
                />
                {parts.length > 0 && (
                  <text
                    x={labelX}
                    y={lvl.y - 3}
                    textAnchor={textAnchor}
                    fill={lvl.color}
                    fontSize="10"
                    fontWeight="500"
                    fontFamily="monospace"
                  >
                    {parts.join(' ')}
                  </text>
                )}
              </g>
            );
          })}

          {renderHandle(x1, y1, 'p1')}
          {renderHandle(x2, y2, 'p2')}
        </g>
      );
    }

    // 8. TREND-BASED FIB EXTENSION (True 3-Point A -> B -> C)
    if (d.tool === 'fib_ext' && x1 != null && y1 != null && x2 != null && y2 != null && d.p2) {
      const p3 = d.p3 ?? d.p2;
      const x3 = timeToX(p3.time);
      const y3 = priceToY(p3.price);
      if (x3 == null || y3 == null) return null;

      const levels = (d.fibLevels ?? DEFAULT_FIB_EXTENSION_LEVELS)
        .filter((l) => l.enabled)
        .sort((a, b) => a.level - b.level);

      const impulse = (d.fibReverse ? -1 : 1) * (d.p2.price - d.p1.price);
      const rawLeft = x3;
      const rawRight = Math.max(x3 + 120, Math.max(x1, x2, x3) + 60);
      const left = d.extendLeft ? 0 : rawLeft;
      const right = d.extendRight ? plotRight : rawRight;
      const bgAlpha = d.fibBgOpacity ?? 12;

      const computed = levels
        .map((cfg) => {
          const price = p3.price + impulse * cfg.level;
          const y = priceToY(price);
          return y != null ? { ...cfg, price, y } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          {/* A -> B -> C impulse & retracement legs */}
          <polyline
            points={`${x1},${y1} ${x2},${y2} ${x3},${y3}`}
            fill="none"
            stroke={d.color}
            strokeWidth={1.2}
            strokeDasharray="4 4"
            strokeOpacity={0.85}
          />
          {bgAlpha > 0 &&
            computed.slice(0, -1).map((curr, idx) => {
              const next = computed[idx + 1];
              return (
                <rect
                  key={`ext-band-${idx}`}
                  x={left}
                  y={Math.min(curr.y, next.y)}
                  width={Math.max(1, right - left)}
                  height={Math.abs(next.y - curr.y)}
                  fill={colorWithAlpha(next.color, bgAlpha)}
                />
              );
            })}
          {computed.map((lvl) => {
            const lvlStr =
              d.fibLevelsFormat === 'percent'
                ? `${(lvl.level * 100).toFixed(1)}%`
                : `${lvl.level}`;
            const label = [
              d.fibShowLevels !== false ? lvlStr : '',
              d.fibShowPrices !== false ? `(${fmtPrice(lvl.price, precision)})` : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <g key={`ext-${lvl.level}`}>
                <line x1={left} y1={lvl.y} x2={right} y2={lvl.y} stroke="transparent" strokeWidth={8} />
                <line x1={left} y1={lvl.y} x2={right} y2={lvl.y} stroke={lvl.color} strokeWidth={lineWidth} strokeDasharray={dash} />
                {label && (
                  <text x={left + 5} y={lvl.y - 3} fill={lvl.color} fontSize="10" fontFamily="monospace">
                    {label}
                  </text>
                )}
              </g>
            );
          })}
          {renderHandle(x1, y1, 'p1')}
          {renderHandle(x2, y2, 'p2')}
          {d.p3 && renderHandle(x3, y3, 'p3')}
        </g>
      );
    }

    // 9. XABCD HARMONIC PATTERN (True 5-Point Interactive Pattern + Live Fib Ratios)
    if (d.tool === 'pattern') {
      const anchors = d.points && d.points.length >= 2 ? d.points : d.p2 ? [d.p1, d.p2] : [d.p1];
      const screenPts = anchors
        .map((a, idx) => {
          const px = timeToX(a.time);
          const py = priceToY(a.price);
          return px != null && py != null ? { x: px, y: py, anchor: a, idx } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);
      if (screenPts.length < 2) return null;

      const labels = ['X', 'A', 'B', 'C', 'D'];
      const fillCol =
        d.showFill === false
          ? 'transparent'
          : colorWithAlpha(d.fillColor ?? d.color, d.fillOpacity ?? 18);

      const ratios: Array<{ x1: number; y1: number; x2: number; y2: number; ratio: string }> = [];
      if (screenPts.length >= 3) {
        const xa = Math.abs(screenPts[1].anchor.price - screenPts[0].anchor.price);
        const ab = Math.abs(screenPts[2].anchor.price - screenPts[1].anchor.price);
        if (xa > 1e-9) {
          ratios.push({
            x1: screenPts[0].x,
            y1: screenPts[0].y,
            x2: screenPts[2].x,
            y2: screenPts[2].y,
            ratio: (ab / xa).toFixed(3),
          });
        }
      }
      if (screenPts.length >= 4) {
        const ab = Math.abs(screenPts[2].anchor.price - screenPts[1].anchor.price);
        const bc = Math.abs(screenPts[3].anchor.price - screenPts[2].anchor.price);
        if (ab > 1e-9) {
          ratios.push({
            x1: screenPts[1].x,
            y1: screenPts[1].y,
            x2: screenPts[3].x,
            y2: screenPts[3].y,
            ratio: (bc / ab).toFixed(3),
          });
        }
      }
      if (screenPts.length >= 5) {
        const bc = Math.abs(screenPts[3].anchor.price - screenPts[2].anchor.price);
        const cd = Math.abs(screenPts[4].anchor.price - screenPts[3].anchor.price);
        const xa = Math.abs(screenPts[1].anchor.price - screenPts[0].anchor.price);
        const ad = Math.abs(screenPts[4].anchor.price - screenPts[1].anchor.price);
        if (bc > 1e-9) {
          ratios.push({
            x1: screenPts[2].x,
            y1: screenPts[2].y,
            x2: screenPts[4].x,
            y2: screenPts[4].y,
            ratio: (cd / bc).toFixed(3),
          });
        }
        if (xa > 1e-9) {
          ratios.push({
            x1: screenPts[0].x,
            y1: screenPts[0].y,
            x2: screenPts[4].x,
            y2: screenPts[4].y,
            ratio: (ad / xa).toFixed(3),
          });
        }
      }

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          {/* Shaded harmonic triangles XAB & BCD */}
          {screenPts.length >= 3 && (
            <polygon
              points={`${screenPts[0].x},${screenPts[0].y} ${screenPts[1].x},${screenPts[1].y} ${screenPts[2].x},${screenPts[2].y}`}
              fill={fillCol}
            />
          )}
          {screenPts.length >= 5 && (
            <polygon
              points={`${screenPts[2].x},${screenPts[2].y} ${screenPts[3].x},${screenPts[3].y} ${screenPts[4].x},${screenPts[4].y}`}
              fill={fillCol}
            />
          )}

          {/* Dotted diagonal ratio connectors */}
          {ratios.map((r, i) => (
            <g key={`hr-${i}`}>
              <line
                x1={r.x1}
                y1={r.y1}
                x2={r.x2}
                y2={r.y2}
                stroke={d.color}
                strokeWidth={1}
                strokeDasharray="3 3"
                strokeOpacity={0.8}
              />
              <rect
                x={(r.x1 + r.x2) / 2 - 20}
                y={(r.y1 + r.y2) / 2 - 8}
                width={40}
                height={15}
                rx={3}
                fill={darkMode ? '#1E222D' : '#FFFFFF'}
                stroke={d.color}
                strokeWidth={0.75}
              />
              <text
                x={(r.x1 + r.x2) / 2}
                y={(r.y1 + r.y2) / 2 + 3}
                textAnchor="middle"
                fill={d.color}
                fontSize="9.5"
                fontWeight="600"
                fontFamily="monospace"
              >
                {r.ratio}
              </text>
            </g>
          ))}

          {/* Main harmonic legs */}
          <polyline
            points={screenPts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={d.color}
            strokeWidth={lineWidth}
            strokeDasharray={dash}
          />

          {/* Vertex badges X, A, B, C, D + draggable handles */}
          {screenPts.map((p) => (
            <g key={`xabcd-pt-${p.idx}`}>
              <rect
                x={p.x - 9}
                y={p.y - 23}
                width={18}
                height={15}
                rx={3}
                fill={d.color}
              />
              <text
                x={p.x}
                y={p.y - 12}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="10"
                fontWeight="700"
              >
                {labels[p.idx] ?? p.idx}
              </text>
              {renderHandle(p.x, p.y, `pt_${p.idx}`)}
            </g>
          ))}
        </g>
      );
    }

    // 10. LONG POSITION & SHORT POSITION (4 Independent Handles + Clean TradingView Rendering)
    if ((d.tool === 'long_pos' || d.tool === 'short_pos') && x1 != null && y1 != null) {
      const sim = evaluatePositionDrawingTrigger(d, bars, barStepSec, minMove, livePrice);
      const m = sim.metrics;
      const tpY = priceToY(m.targetPrice);
      const slY = priceToY(m.stopPrice);
      const endX = timeToX(m.endTime);
      if (tpY == null || slY == null) return null;

      // Anchor accurately to entry & exit/duration timestamps; never stretch across the full chart
      const rawRightX = endX != null ? Math.max(x1 + 24, endX) : x1 + 88;
      // Clip rendered rectangle cleanly to visible plot bounds while preserving exact handle anchors
      const visibleLeft = Math.max(-24, x1);
      const visibleRight = Math.min(plotRight + 24, rawRightX);
      if (visibleRight < 0 || visibleLeft > plotRight) return null;
      const rightX = rawRightX;
      const boxW = Math.max(12, visibleRight - visibleLeft);

      const profitColor = d.profitColor ?? '#089981';
      const stopColor = d.stopColor ?? '#F23645';
      const profitOp = d.profitOpacity ?? d.fillOpacity ?? 20;
      const stopOp = d.stopOpacity ?? d.fillOpacity ?? 20;
      const showBorders = d.showBorders !== false;
      const entryLineColor = d.entryLineColor || (darkMode ? '#D1D4DC' : '#434651');
      const entryLineWidth = d.entryLineWidth ?? 1.25;
      const entryDash =
        d.entryLineStyle === 'dashed'
          ? '6 4'
          : d.entryLineStyle === 'dotted'
            ? '2 3'
            : undefined;
      const labelTextColor = d.labelTextColor || '#FFFFFF';
      const labelFontSize = Math.max(8, Math.min(15, d.labelFontSize ?? 10));
      const bannerH = Math.max(16, Math.round(labelFontSize * 1.75));
      const showPriceLabels = d.showPriceLabel !== false;

      const tpTop = Math.min(y1, tpY);
      const tpHeight = Math.max(3, Math.abs(tpY - y1));
      const slTop = Math.min(y1, slY);
      const slHeight = Math.max(3, Math.abs(slY - y1));

      // Detect Break-Even SL (SL moved to entry or into profit)
      const isBreakEven =
        (m.isLong && m.stopPrice >= m.entryPrice - minMove * 2) ||
        (!m.isLong && m.stopPrice <= m.entryPrice + minMove * 2);

      // TradingView behavior: detailed stats banners appear ONLY on hover, selection, or explicit alwaysShowStats!
      // Prevents overlapping execution banners from covering candlesticks across historical & active positions.
      const showBanners =
        d.alwaysShowStats === true
          ? showPriceLabels
          : (isSelected || isHovered) && showPriceLabels;

      // Active P&L highlight when candles have triggered the entry inside the position box
      const trigXRaw = sim.triggerTime != null ? timeToX(sim.triggerTime) : null;
      const activeEndXRaw = timeToX(sim.activeEndTime);
      const curY = priceToY(sim.currentPrice);
      const trigX = trigXRaw != null ? Math.max(visibleLeft, Math.min(visibleRight, trigXRaw)) : visibleLeft;
      const activeEndX =
        activeEndXRaw != null
          ? Math.max(trigX + 3, Math.min(visibleRight, activeEndXRaw))
          : visibleRight;
      const activeFillColor = sim.isProfit ? profitColor : stopColor;

      const rSign = sim.rMultiple >= 0 ? '+' : '';
      const qtyTxt = formatCompactQty(m.quantity);
      const targetBannerText = d.compactStats
        ? `TP ${fmtPrice(m.targetPrice, precision)} (+${m.targetPct.toFixed(2)}%)`
        : `Target: ${fmtPrice(m.targetPrice, precision)} (+${m.targetPct.toFixed(2)}%) · +$${m.rewardAmount.toFixed(2)}`;
      const stopBannerText = d.compactStats
        ? `${isBreakEven ? 'BE' : 'SL'} ${fmtPrice(m.stopPrice, precision)} (-${m.stopPct.toFixed(2)}%)`
        : `${isBreakEven ? 'Break-Even' : 'Stop'}: ${fmtPrice(m.stopPrice, precision)} (${isBreakEven ? '0.00%' : `-${m.stopPct.toFixed(2)}%`}) · ${isBreakEven ? '$0.00' : `-$${m.riskAmount.toFixed(2)}`}`;

      const midBannerText = d.compactStats
        ? sim.state === 'CLOSED_PROFIT' || sim.state === 'CLOSED_LOSS'
          ? `${formatSignedCurrency(sim.pnl)} (${rSign}${sim.rMultiple.toFixed(2)}R)`
          : sim.state === 'OPEN'
            ? `${formatSignedCurrency(sim.pnl)} · R:R ${m.rr.toFixed(2)}`
            : `${fmtPrice(m.entryPrice, precision)} · R:R ${m.rr.toFixed(2)}`
        : sim.state === 'CLOSED_PROFIT'
          ? `Closed P&L: ${formatSignedCurrency(sim.pnl)} (${rSign}${sim.rMultiple.toFixed(2)}R) · Target Hit · Qty ${qtyTxt}`
          : sim.state === 'CLOSED_LOSS'
            ? `Closed P&L: ${formatSignedCurrency(sim.pnl)} (${rSign}${sim.rMultiple.toFixed(2)}R) · ${isBreakEven ? 'Break-Even' : 'Stop Hit'} · Qty ${qtyTxt}`
            : sim.state === 'OPEN'
              ? `Open P&L: ${formatSignedCurrency(sim.pnl)} (${rSign}${sim.rMultiple.toFixed(2)}R) · Qty ${qtyTxt} · R:R ${m.rr.toFixed(2)}`
              : `Entry: ${fmtPrice(m.entryPrice, precision)} · R:R ${m.rr.toFixed(2)} · Qty ${qtyTxt}`;

      const midBannerBg =
        sim.state === 'WAITING'
          ? darkMode
            ? '#2A2E39'
            : '#434651'
          : sim.isProfit
            ? profitColor
            : stopColor;

      // Size banners strictly to their text content (NEVER stretch across full chart width!)
      const maxAllowedBannerW = Math.max(120, Math.min(340, plotRight - 16));
      const calcBannerW = (txt: string) =>
        Math.min(maxAllowedBannerW, Math.max(84, txt.length * (labelFontSize * 0.6) + 14));
      const targetBannerW = calcBannerW(targetBannerText);
      const midBannerW = calcBannerW(midBannerText);
      const stopBannerW = calcBannerW(stopBannerText);
      const clampBannerX = (w: number) =>
        Math.max(6, Math.min(plotRight - w - 6, Math.max(visibleLeft + 2, x1 + 4)));

      const tooltipSummary = [
        `${m.isLong ? 'LONG' : 'SHORT'} @ ${fmtPrice(m.entryPrice, precision)} | SL ${fmtPrice(m.stopPrice, precision)}${isBreakEven ? ' (BE)' : ''} | TP ${fmtPrice(m.targetPrice, precision)} | R:R 1:${m.rr.toFixed(2)}`,
        d.note ? d.note : '',
      ]
        .filter(Boolean)
        .join('\n');

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <title>{tooltipSummary}</title>
          {/* Base Profit zone */}
          <rect
            x={visibleLeft}
            y={tpTop}
            width={boxW}
            height={tpHeight}
            fill={colorWithAlpha(profitColor, sim.triggered ? Math.max(8, profitOp * 0.72) : profitOp)}
            stroke={showBorders ? profitColor : 'none'}
            strokeWidth={showBorders ? (isSelected ? 1.4 : 0.9) : 0}
          />
          {/* Base Stop loss zone */}
          <rect
            x={visibleLeft}
            y={slTop}
            width={boxW}
            height={slHeight}
            fill={colorWithAlpha(stopColor, sim.triggered ? Math.max(8, stopOp * 0.72) : stopOp)}
            stroke={showBorders ? stopColor : 'none'}
            strokeWidth={showBorders ? (isSelected ? 1.4 : 0.9) : 0}
          />

          {/* Triggered Active / Realized P&L Fill Region (TradingView live/historical reflection) */}
          {sim.triggered && curY != null && (
            <>
              <rect
                x={trigX}
                y={Math.min(y1, curY)}
                width={Math.max(3, activeEndX - trigX)}
                height={Math.max(2, Math.abs(curY - y1))}
                fill={colorWithAlpha(activeFillColor, Math.min(48, (sim.isProfit ? profitOp : stopOp) + 14))}
              />
              {/* Horizontal live/exit price line inside the triggered span */}
              <line
                x1={trigX}
                y1={curY}
                x2={activeEndX}
                y2={curY}
                stroke={activeFillColor}
                strokeWidth={1.2}
                strokeDasharray={sim.state === 'OPEN' ? '4 3' : undefined}
              />
              {/* Diagonal execution trace from entry trigger candle to current/exit candle */}
              <line
                x1={trigX}
                y1={y1}
                x2={activeEndX}
                y2={curY}
                stroke={activeFillColor}
                strokeWidth={1.1}
                strokeDasharray="3 3"
                strokeOpacity={0.8}
              />
              {/* Entry Trigger Dot */}
              <circle
                cx={trigX}
                cy={y1}
                r={3}
                fill={m.isLong ? '#2962FF' : '#F23645'}
                stroke="#FFFFFF"
                strokeWidth={1}
              />
              {/* Current / Exit Marker Dot */}
              <circle
                cx={activeEndX}
                cy={curY}
                r={3.2}
                fill={activeFillColor}
                stroke="#FFFFFF"
                strokeWidth={1}
              />
              {/* Closed TP / SL Hit Compact Tag — shown cleanly on hover/selection so historical trades never clutter candles */}
              {(isSelected || isHovered) &&
                (sim.state === 'CLOSED_PROFIT' || sim.state === 'CLOSED_LOSS') &&
                activeEndX >= 0 &&
                activeEndX <= plotRight - 10 && (
                  <g>
                    <rect
                      x={Math.min(plotRight - 56, activeEndX + 5)}
                      y={curY - 8.5}
                      width={48}
                      height={16}
                      rx={3}
                      fill={activeFillColor}
                    />
                    <text
                      x={Math.min(plotRight - 56, activeEndX + 5) + 24}
                      y={curY + 3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      {sim.state === 'CLOSED_PROFIT' ? 'TP HIT' : isBreakEven ? 'BE HIT' : 'SL HIT'}
                    </text>
                  </g>
                )}
            </>
          )}

          {/* Entry horizontal divider */}
          <line
            x1={visibleLeft}
            y1={y1}
            x2={visibleRight}
            y2={y1}
            stroke={isBreakEven ? '#089981' : entryLineColor}
            strokeWidth={entryLineWidth}
            strokeDasharray={entryDash}
          />

          {/* Compact non-obstructive BE pill when SL has been moved to Break-Even */}
          {isBreakEven && !showBanners && boxW >= 26 && (
            <g>
              <rect
                x={Math.max(4, Math.min(plotRight - 30, visibleLeft + 3))}
                y={y1 - 8}
                width={22}
                height={14}
                rx={2.5}
                fill="#089981"
                fillOpacity={0.9}
              />
              <text
                x={Math.max(4, Math.min(plotRight - 30, visibleLeft + 3)) + 11}
                y={y1 + 2}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="monospace"
              >
                BE
              </text>
            </g>
          )}

          {/* TradingView Target / Entry (Open or Closed P&L) / Stop Banners — shown on hover, selection, or alwaysShowStats */}
          {showBanners && (
            <>
              {/* Target Banner */}
              <g>
                <rect
                  x={clampBannerX(targetBannerW)}
                  y={Math.max(4, Math.min(plotBottom - bannerH - 4, m.isLong ? tpTop - (bannerH + 3) : tpTop + tpHeight + 3))}
                  width={targetBannerW}
                  height={bannerH}
                  rx={3}
                  fill={profitColor}
                />
                <text
                  x={clampBannerX(targetBannerW) + 7}
                  y={Math.max(4, Math.min(plotBottom - bannerH - 4, m.isLong ? tpTop - (bannerH + 3) : tpTop + tpHeight + 3)) + bannerH * 0.7}
                  fill={labelTextColor}
                  fontSize={labelFontSize}
                  fontWeight="600"
                  fontFamily="monospace"
                >
                  {targetBannerText}
                </text>
              </g>

              {/* Middle Entry / Live Open P&L / Closed P&L Pill */}
              <g>
                <rect
                  x={clampBannerX(midBannerW)}
                  y={Math.max(4, Math.min(plotBottom - bannerH - 4, y1 - bannerH / 2))}
                  width={midBannerW}
                  height={bannerH}
                  rx={3}
                  fill={midBannerBg}
                />
                <text
                  x={clampBannerX(midBannerW) + 7}
                  y={Math.max(4, Math.min(plotBottom - bannerH - 4, y1 - bannerH / 2)) + bannerH * 0.7}
                  fill={labelTextColor}
                  fontSize={labelFontSize}
                  fontWeight="600"
                  fontFamily="monospace"
                >
                  {midBannerText}
                </text>
              </g>

              {/* Stop Banner */}
              <g>
                <rect
                  x={clampBannerX(stopBannerW)}
                  y={Math.max(4, Math.min(plotBottom - bannerH - 4, m.isLong ? slTop + slHeight + 3 : slTop - (bannerH + 3)))}
                  width={stopBannerW}
                  height={bannerH}
                  rx={3}
                  fill={isBreakEven ? '#089981' : stopColor}
                />
                <text
                  x={clampBannerX(stopBannerW) + 7}
                  y={Math.max(4, Math.min(plotBottom - bannerH - 4, m.isLong ? slTop + slHeight + 3 : slTop - (bannerH + 3))) + bannerH * 0.7}
                  fill={labelTextColor}
                  fontSize={labelFontSize}
                  fontWeight="600"
                  fontFamily="monospace"
                >
                  {stopBannerText}
                </text>
              </g>
            </>
          )}

          {/* 4 Independent Draggable TradingView Handles */}
          {renderHandle(x1, y1, 'p1', 'cursor-move', '#2962FF')}
          {renderHandle(x1, tpY, 'pos_tp', 'cursor-ns-resize', profitColor)}
          {renderHandle(x1, slY, 'pos_sl', 'cursor-ns-resize', stopColor)}
          {renderHandle(rightX, y1, 'pos_width', 'cursor-ew-resize', '#787B86')}
        </g>
      );
    }

    // 11. RECTANGLE (4 corner resize handles + extend left/right + middle line + inner text)
    if (d.tool === 'rect' && x1 != null && y1 != null && x2 != null && y2 != null) {
      const rawLeft = Math.min(x1, x2);
      const rawRight = Math.max(x1, x2);
      const left = d.extendLeft ? 0 : rawLeft;
      const right = d.extendRight ? plotRight : rawRight;
      const top = Math.min(y1, y2);
      const bottom = Math.max(y1, y2);
      const width = Math.max(4, right - left);
      const height = Math.max(4, bottom - top);
      const fillCol =
        d.showFill === false
          ? 'transparent'
          : colorWithAlpha(d.fillColor ?? d.color, d.fillOpacity ?? 16);

      const hAlign = d.textAlign ?? 'center';
      const vAlign = d.textVAlign ?? 'middle';
      const tx = hAlign === 'left' ? left + 8 : hAlign === 'right' ? right - 8 : left + width / 2;
      const ty = vAlign === 'top' ? top + 16 : vAlign === 'bottom' ? bottom - 8 : top + height / 2 + 4;
      const anchor = hAlign === 'left' ? 'start' : hAlign === 'right' ? 'end' : 'middle';

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <rect
            x={left}
            y={top}
            width={width}
            height={height}
            fill={fillCol}
            stroke={d.color}
            strokeWidth={isSelected ? lineWidth + 0.5 : lineWidth}
            strokeDasharray={dash}
          />
          {d.showMiddleLine && (
            <line
              x1={left}
              y1={(top + bottom) / 2}
              x2={right}
              y2={(top + bottom) / 2}
              stroke={d.color}
              strokeWidth={1}
              strokeDasharray="4 4"
              strokeOpacity={0.75}
            />
          )}
          {renderAttachedText(tx, ty, anchor)}
          {/* 4 Corner Resize Handles */}
          {renderHandle(rawLeft, top, 'rect_tl', 'cursor-nwse-resize')}
          {renderHandle(rawRight, top, 'rect_tr', 'cursor-nesw-resize')}
          {renderHandle(rawLeft, bottom, 'rect_bl', 'cursor-nesw-resize')}
          {renderHandle(rawRight, bottom, 'rect_br', 'cursor-nwse-resize')}
        </g>
      );
    }

    // 12. CIRCLE (True Center P1 + Radius Point P2)
    if (d.tool === 'circle' && x1 != null && y1 != null && x2 != null && y2 != null) {
      const r = Math.max(6, Math.hypot(x2 - x1, y2 - y1));
      const fillCol =
        d.showFill === false
          ? 'transparent'
          : colorWithAlpha(d.fillColor ?? d.color, d.fillOpacity ?? 16);
      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <circle
            cx={x1}
            cy={y1}
            r={r}
            fill={fillCol}
            stroke={d.color}
            strokeWidth={isSelected ? lineWidth + 0.5 : lineWidth}
            strokeDasharray={dash}
          />
          {showHandles && (
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={d.color} strokeWidth={1} strokeDasharray="3 3" strokeOpacity={0.5} />
          )}
          {renderAttachedText(x1, y1 + 4, 'middle')}
          {renderHandle(x1, y1, 'p1', 'cursor-move')}
          {renderHandle(x2, y2, 'p2', 'cursor-grab')}
        </g>
      );
    }

    // 13. DATE RANGE / PRICE RANGE / DATE & PRICE RANGE / MEASURE (RULER)
    if (
      (d.tool === 'date_range' ||
        d.tool === 'price_range' ||
        d.tool === 'date_price_range' ||
        d.tool === 'ruler') &&
      x1 != null &&
      y1 != null &&
      x2 != null &&
      y2 != null &&
      d.p2
    ) {
      const stats = computeRangeStats(d.p1, d.p2, bars, barStepSec, minMove);
      const isUp = stats.priceDiff >= 0;
      const accent =
        d.tool === 'ruler'
          ? isUp
            ? '#2962FF'
            : '#F23645'
          : d.color;
      const left = Math.min(x1, x2);
      const top = Math.min(y1, y2);
      const width = Math.max(4, Math.abs(x2 - x1));
      const height = Math.max(4, Math.abs(y2 - y1));
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      const fillCol =
        d.showFill === false
          ? 'transparent'
          : colorWithAlpha(d.tool === 'ruler' ? accent : d.fillColor ?? accent, d.fillOpacity ?? 18);

      const sign = stats.priceDiff >= 0 ? '+' : '';
      const line1 =
        d.tool === 'date_range'
          ? `${stats.barCount} bars, ${stats.durationLabel}`
          : `${sign}${fmtPrice(stats.priceDiff, precision)} (${sign}${stats.pricePct.toFixed(2)}%) ${stats.ticks >= 0 ? '+' : ''}${stats.ticks} ticks`;
      const line2 =
        d.tool === 'price_range'
          ? ''
          : d.tool === 'date_range'
            ? stats.volumeSum > 0
              ? `Vol ${stats.volumeLabel}`
              : ''
            : `${stats.barCount} bars, ${stats.durationLabel}${stats.volumeSum > 0 ? ` · Vol ${stats.volumeLabel}` : ''}`;

      const badgeW = Math.max(line1.length, line2.length) * 6.3 + 18;
      const badgeH = line2 ? 34 : 20;
      const badgeY = isUp ? Math.max(6, top - badgeH - 6) : Math.min(plotBottom - badgeH - 6, top + height + 6);
      const badgeX = Math.max(6, Math.min(plotRight - badgeW - 6, left + width / 2 - badgeW / 2));

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <rect
            x={left}
            y={top}
            width={width}
            height={height}
            fill={fillCol}
            stroke={accent}
            strokeWidth={1.2}
            strokeDasharray={d.tool === 'ruler' ? undefined : dash}
          />
          {/* Horizontal directional arrow */}
          {d.tool !== 'price_range' && (
            <>
              <line x1={x1} y1={midY} x2={x2} y2={midY} stroke={accent} strokeWidth={1.25} />
              <polyline
                points={
                  x2 >= x1
                    ? `${x2 - 6},${midY - 4} ${x2},${midY} ${x2 - 6},${midY + 4}`
                    : `${x2 + 6},${midY - 4} ${x2},${midY} ${x2 + 6},${midY + 4}`
                }
                fill="none"
                stroke={accent}
                strokeWidth={1.25}
              />
            </>
          )}
          {/* Vertical directional arrow */}
          {d.tool !== 'date_range' && (
            <>
              <line x1={midX} y1={y1} x2={midX} y2={y2} stroke={accent} strokeWidth={1.25} />
              <polyline
                points={
                  y2 <= y1
                    ? `${midX - 4},${y2 + 6} ${midX},${y2} ${midX + 4},${y2 + 6}`
                    : `${midX - 4},${y2 - 6} ${midX},${y2} ${midX + 4},${y2 - 6}`
                }
                fill="none"
                stroke={accent}
                strokeWidth={1.25}
              />
            </>
          )}

          {/* TradingView Info Badge */}
          <rect x={badgeX} y={badgeY} width={badgeW} height={badgeH} rx={4} fill={accent} />
          <text
            x={badgeX + badgeW / 2}
            y={badgeY + 13}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="10"
            fontWeight="600"
            fontFamily="monospace"
          >
            {line1}
          </text>
          {line2 && (
            <text
              x={badgeX + badgeW / 2}
              y={badgeY + 27}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="9.5"
              fontFamily="monospace"
              opacity={0.95}
            >
              {line2}
            </text>
          )}
          {!isDraft && d.tool !== 'ruler' && renderHandle(x1, y1, 'p1')}
          {!isDraft && d.tool !== 'ruler' && renderHandle(x2, y2, 'p2')}
        </g>
      );
    }

    // 14. PATH (True Multi-Point Polyline with Arrowhead + Draggable Vertices)
    if (d.tool === 'path') {
      const anchors = d.points && d.points.length >= 2 ? d.points : d.p2 ? [d.p1, d.p2] : [d.p1];
      const screenPts = anchors
        .map((a, idx) => {
          const px = timeToX(a.time);
          const py = priceToY(a.price);
          return px != null && py != null ? { x: px, y: py, idx } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);
      if (screenPts.length < 2) return null;

      const prev = screenPts[screenPts.length - 2];
      const last = screenPts[screenPts.length - 1];
      const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
      const aLen = 10 + lineWidth;
      const ax1 = last.x - aLen * Math.cos(ang - Math.PI / 6);
      const ay1 = last.y - aLen * Math.sin(ang - Math.PI / 6);
      const ax2 = last.x - aLen * Math.cos(ang + Math.PI / 6);
      const ay2 = last.y - aLen * Math.sin(ang + Math.PI / 6);

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <polyline
            points={screenPts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="transparent"
            strokeWidth={14}
          />
          <polyline
            points={screenPts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={d.color}
            strokeWidth={isSelected ? lineWidth + 0.6 : lineWidth}
            strokeDasharray={dash}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={`${ax1},${ay1} ${last.x},${last.y} ${ax2},${ay2}`}
            fill="none"
            stroke={d.color}
            strokeWidth={isSelected ? lineWidth + 0.6 : lineWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {screenPts.map((p) => (
            <React.Fragment key={`path-pt-${p.idx}`}>
              {renderHandle(p.x, p.y, `pt_${p.idx}`)}
            </React.Fragment>
          ))}
        </g>
      );
    }

    // 15. BRUSH & HIGHLIGHTER
    if ((d.tool === 'brush' || d.tool === 'highlighter') && d.points && d.points.length >= 2) {
      const screenPts = d.points
        .map((pt) => {
          const px = timeToX(pt.time);
          const py = priceToY(pt.price);
          return px != null && py != null ? ([px, py] as const) : null;
        })
        .filter((v): v is readonly [number, number] => v !== null);
      if (screenPts.length < 2) return null;
      const isHl = d.tool === 'highlighter';
      const strokeW = isHl ? Math.max(12, lineWidth * 4) : isSelected ? lineWidth + 0.8 : lineWidth;
      const op = isHl ? (d.fillOpacity ?? 32) / 100 : 1;

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <polyline
            points={screenPts.map(([px, py]) => `${px},${py}`).join(' ')}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(16, strokeW + 6)}
          />
          <polyline
            points={screenPts.map(([px, py]) => `${px},${py}`).join(' ')}
            fill="none"
            stroke={d.color}
            strokeOpacity={op}
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    }

    // 16. TEXT ANNOTATION
    if (d.tool === 'text' && x1 != null && y1 != null) {
      const txt = d.text || 'Text';
      const lines = txt.split('\n');
      const fz = d.fontSize ?? 14;
      const maxLen = Math.max(...lines.map((l) => l.length), 4);
      const boxW = maxLen * (fz * 0.62) + 16;
      const boxH = lines.length * (fz + 4) + 10;
      const col = d.textColor ?? d.color;
      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          {(d.showBackground || isSelected) && (
            <rect
              x={x1 - 6}
              y={y1 - fz - 2}
              width={boxW}
              height={boxH}
              rx={4}
              fill={d.showBackground ? d.backgroundColor ?? (darkMode ? '#1E222D' : '#FFFFFF') : 'transparent'}
              stroke={isSelected ? '#2962FF' : d.showBorder ? d.color : 'transparent'}
              strokeWidth={1}
              strokeDasharray={isSelected && !d.showBorder ? '3 3' : undefined}
            />
          )}
          <text
            x={x1}
            y={y1}
            fill={col}
            fontSize={fz}
            fontWeight={d.bold ? '700' : '500'}
            fontStyle={d.italic ? 'italic' : 'normal'}
            fontFamily="-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, sans-serif"
          >
            {lines.map((line, i) => (
              <tspan key={i} x={x1} dy={i === 0 ? 0 : fz + 4}>
                {line}
              </tspan>
            ))}
          </text>
          {showHandles && renderHandle(x1 - 6, y1 - fz / 2, 'p1')}
        </g>
      );
    }

    // 17. CALLOUT (True 2-Point Callout: P1 pointer anchor, P2 draggable label box)
    if (d.tool === 'callout' && x1 != null && y1 != null) {
      const bx = x2 ?? x1 + 48;
      const by = y2 ?? y1 - 44;
      const txt = d.text || 'Callout';
      const lines = txt.split('\n');
      const fz = d.fontSize ?? 12;
      const maxLen = Math.max(...lines.map((l) => l.length), 6);
      const boxW = Math.max(76, maxLen * (fz * 0.62) + 18);
      const boxH = lines.length * (fz + 4) + 12;
      const bg = d.backgroundColor ?? d.color;
      const txtCol = d.textColor ?? '#FFFFFF';

      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <line x1={x1} y1={y1} x2={bx} y2={by} stroke={d.color} strokeWidth={1.5} />
          <circle cx={x1} cy={y1} r={3} fill={d.color} />
          <rect
            x={bx - boxW / 2}
            y={by - boxH / 2}
            width={boxW}
            height={boxH}
            rx={5}
            fill={bg}
            stroke={isSelected ? '#FFFFFF' : d.color}
            strokeWidth={isSelected ? 1.5 : 1}
          />
          <text
            x={bx}
            y={by - boxH / 2 + fz + 4}
            textAnchor="middle"
            fill={txtCol}
            fontSize={fz}
            fontWeight={d.bold ? '700' : '500'}
            fontStyle={d.italic ? 'italic' : 'normal'}
          >
            {lines.map((line, i) => (
              <tspan key={i} x={bx} dy={i === 0 ? 0 : fz + 4}>
                {line}
              </tspan>
            ))}
          </text>
          {renderHandle(x1, y1, 'p1')}
          {renderHandle(bx, by, 'p2')}
        </g>
      );
    }

    // 18. PRICE LABEL (Dynamic Live Price Pointer Tag)
    if (d.tool === 'price_label' && x1 != null && y1 != null) {
      const pTxt = fmtPrice(d.p1.price, precision);
      const tagW = Math.max(66, pTxt.length * 7 + 20);
      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <polygon
            points={`${x1},${y1} ${x1 + 9},${y1 - 11} ${x1 + tagW},${y1 - 11} ${x1 + tagW},${y1 + 11} ${x1 + 9},${y1 + 11}`}
            fill={d.color}
            stroke={isSelected ? '#FFFFFF' : 'none'}
            strokeWidth={1.2}
          />
          <text
            x={x1 + 14}
            y={y1 + 3.5}
            fill={d.textColor ?? '#FFFFFF'}
            fontSize={d.fontSize ?? 11}
            fontWeight="600"
            fontFamily="monospace"
          >
            {pTxt}
          </text>
          {renderHandle(x1, y1, 'p1')}
        </g>
      );
    }

    // 19. MARKER / ICON
    if (d.tool === 'marker' && x1 != null && y1 != null) {
      const icon = d.markerIcon ?? 'arrow_up';
      return (
        <g key={d.id} {...bodyEvents} className={bodyCursor}>
          <circle cx={x1} cy={y1} r={13} fill="transparent" />
          {icon === 'arrow_up' && (
            <path
              d={`M ${x1} ${y1 - 10} L ${x1 + 8} ${y1 + 2} L ${x1 + 3} ${y1 + 2} L ${x1 + 3} ${y1 + 10} L ${x1 - 3} ${y1 + 10} L ${x1 - 3} ${y1 + 2} L ${x1 - 8} ${y1 + 2} Z`}
              fill={d.color}
              stroke={isSelected ? '#FFFFFF' : 'none'}
              strokeWidth={1.2}
            />
          )}
          {icon === 'arrow_down' && (
            <path
              d={`M ${x1} ${y1 + 10} L ${x1 + 8} ${y1 - 2} L ${x1 + 3} ${y1 - 2} L ${x1 + 3} ${y1 - 10} L ${x1 - 3} ${y1 - 10} L ${x1 - 3} ${y1 - 2} L ${x1 - 8} ${y1 - 2} Z`}
              fill={d.color}
              stroke={isSelected ? '#FFFFFF' : 'none'}
              strokeWidth={1.2}
            />
          )}
          {icon === 'dot' && (
            <>
              <circle cx={x1} cy={y1} r={9} fill={colorWithAlpha(d.color, 22)} stroke={d.color} strokeWidth={1.8} />
              <circle cx={x1} cy={y1} r={3} fill={d.color} />
            </>
          )}
          {icon === 'flag' && (
            <g>
              <line x1={x1 - 5} y1={y1 - 10} x2={x1 - 5} y2={y1 + 11} stroke={d.color} strokeWidth={2} />
              <path d={`M ${x1 - 5} ${y1 - 10} L ${x1 + 9} ${y1 - 5} L ${x1 - 5} ${y1} Z`} fill={d.color} />
            </g>
          )}
          {icon === 'star' && (
            <polygon
              points={`${x1},${y1 - 10} ${x1 + 3},${y1 - 3} ${x1 + 10},${y1 - 3} ${x1 + 4.5},${y1 + 1.5} ${x1 + 6.5},${y1 + 9} ${x1},${y1 + 4.5} ${x1 - 6.5},${y1 + 9} ${x1 - 4.5},${y1 + 1.5} ${x1 - 10},${y1 - 3} ${x1 - 3},${y1 - 3}`}
              fill={d.color}
            />
          )}
          {icon === 'check' && (
            <polyline
              points={`${x1 - 7},${y1} ${x1 - 2},${y1 + 6} ${x1 + 8},${y1 - 6}`}
              fill="none"
              stroke={d.color}
              strokeWidth={2.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {icon === 'cross' && (
            <g stroke={d.color} strokeWidth={2.6} strokeLinecap="round">
              <line x1={x1 - 6} y1={y1 - 6} x2={x1 + 6} y2={y1 + 6} />
              <line x1={x1 + 6} y1={y1 - 6} x2={x1 - 6} y2={y1 + 6} />
            </g>
          )}
        </g>
      );
    }

    return null;
  };

  // Sort by zIndex so Bring to Front / Send to Back works properly
  const sortedDrawings = [...drawings].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

  return (
    <>
      {sortedDrawings.map((d) => renderShape(d, false))}
      {draftDrawing && renderShape(draftDrawing, true)}

      {/* Pending multi-point anchors during creation */}
      {pendingPoints.map((pt, idx) => {
        const px = timeToX(pt.time);
        const py = priceToY(pt.price);
        if (px == null || py == null) return null;
        return (
          <circle
            key={`pending-pt-${idx}`}
            cx={px}
            cy={py}
            r={4.5}
            fill="#2962FF"
            stroke="#FFFFFF"
            strokeWidth={1.6}
          />
        );
      })}

      {/* TradingView Magnet OHLC Snap Indicator Ring */}
      {magnetSnapPoint && (
        <g>
          <circle
            cx={magnetSnapPoint.x}
            cy={magnetSnapPoint.y}
            r={7}
            fill="rgba(41, 98, 255, 0.16)"
            stroke="#2962FF"
            strokeWidth={1.6}
          />
          <circle cx={magnetSnapPoint.x} cy={magnetSnapPoint.y} r={2.2} fill="#2962FF" />
        </g>
      )}
    </>
  );
};
