import { ArrowUpDown, GripHorizontal, X } from 'lucide-react';
import React, { useRef, useState } from 'react';
import {
  formatCompactQty,
  formatSignedCurrency,
  inferOrderTypeFromPrice,
  type ActivePositionOverlayItem,
} from '../lib/positionEngine';
import type { PendingOrder } from '../types/trading';

interface PositionOverlayLayerProps {
  positions: ActivePositionOverlayItem[];
  pendingOrders: PendingOrder[];
  currentPrice: number;
  precision: number;
  minMove: number;
  darkMode: boolean;
  plotRight: number;
  plotBottom: number;
  priceToY: (price: number) => number | null;
  yToPrice: (y: number) => number | null;
  timeToX: (time: number) => number | null;
  onClosePosition?: (pos: ActivePositionOverlayItem) => void;
  onReversePosition?: (pos: ActivePositionOverlayItem) => void;
  onModifyPositionBracket?: (
    pos: ActivePositionOverlayItem,
    patch: { stopLoss?: number; takeProfit?: number },
  ) => void;
  onModifyPendingOrder?: (
    orderId: string,
    patch: {
      entryPrice?: number;
      stopLoss?: number;
      takeProfit?: number;
      orderType?: 'LIMIT' | 'STOP';
    },
  ) => void;
  onCancelPendingOrder?: (orderId: string) => void;
}

type DragTarget =
  | {
      kind: 'pos_tp' | 'pos_sl';
      pos: ActivePositionOverlayItem;
      startY: number;
      moved: boolean;
      previewPrice: number;
    }
  | {
      kind: 'order_entry' | 'order_tp' | 'order_sl';
      order: PendingOrder;
      startY: number;
      moved: boolean;
      previewPrice: number;
    };

function fmtPrice(v: number, precision: number): string {
  return Number.isFinite(v) ? v.toFixed(precision) : '—';
}

export const PositionOverlayLayer: React.FC<PositionOverlayLayerProps> = ({
  positions,
  pendingOrders,
  currentPrice,
  precision,
  minMove,
  darkMode,
  plotRight,
  plotBottom,
  priceToY,
  yToPrice,
  timeToX,
  onClosePosition,
  onReversePosition,
  onModifyPositionBracket,
  onModifyPendingOrder,
  onCancelPendingOrder,
}) => {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<DragTarget | null>(null);

  if (
    (positions.length === 0 && pendingOrders.length === 0) ||
    plotRight <= 60 ||
    plotBottom <= 40
  ) {
    return null;
  }

  const clampY = (y: number) => Math.max(14, Math.min(plotBottom - 14, y));

  const getLocalY = (clientY: number): number => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return Math.max(4, Math.min(plotBottom - 4, clientY - rect.top));
  };

  const clampBracketPrice = (
    side: 'LONG' | 'SHORT',
    entryPrice: number,
    kind: 'tp' | 'sl',
    rawPrice: number,
  ): number => {
    const gap = Math.max(minMove * 2, entryPrice * 0.0001);
    if (kind === 'tp') {
      const clamped =
        side === 'LONG' ? Math.max(entryPrice + gap, rawPrice) : Math.min(entryPrice - gap, rawPrice);
      return Number(clamped.toFixed(precision));
    }
    const clamped =
      side === 'LONG' ? Math.min(entryPrice - gap, rawPrice) : Math.max(entryPrice + gap, rawPrice);
    return Number(clamped.toFixed(precision));
  };

  const startPosBracketDrag = (
    e: React.PointerEvent<HTMLElement>,
    pos: ActivePositionOverlayItem,
    kind: 'pos_tp' | 'pos_sl',
  ) => {
    if (e.button !== 0 || !onModifyPositionBracket) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const localY = getLocalY(e.clientY);
    const initialRaw =
      kind === 'pos_tp'
        ? pos.takeProfit > 0
          ? pos.takeProfit
          : yToPrice(localY) ?? pos.entryPrice
        : pos.stopLoss > 0
          ? pos.stopLoss
          : yToPrice(localY) ?? pos.entryPrice;
    setDrag({
      kind,
      pos,
      startY: localY,
      moved: false,
      previewPrice: clampBracketPrice(
        pos.side,
        pos.entryPrice,
        kind === 'pos_tp' ? 'tp' : 'sl',
        initialRaw,
      ),
    });
  };

  const startOrderDrag = (
    e: React.PointerEvent<HTMLElement>,
    order: PendingOrder,
    kind: 'order_entry' | 'order_tp' | 'order_sl',
  ) => {
    if (e.button !== 0 || !onModifyPendingOrder) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const localY = getLocalY(e.clientY);
    const initialPrice =
      kind === 'order_entry'
        ? order.entryPrice
        : kind === 'order_tp'
          ? order.takeProfit
          : order.stopLoss;
    setDrag({
      kind,
      order,
      startY: localY,
      moved: false,
      previewPrice: initialPrice,
    });
  };

  const handleDragMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!drag) return;
    e.stopPropagation();
    const localY = getLocalY(e.clientY);
    const rawPrice = yToPrice(localY);
    if (rawPrice == null || !Number.isFinite(rawPrice) || rawPrice <= 0) return;

    const moved = drag.moved || Math.abs(localY - drag.startY) > 3;

    if (drag.kind === 'pos_tp' || drag.kind === 'pos_sl') {
      const nextPrice = clampBracketPrice(
        drag.pos.side,
        drag.pos.entryPrice,
        drag.kind === 'pos_tp' ? 'tp' : 'sl',
        rawPrice,
      );
      setDrag({ ...drag, moved, previewPrice: nextPrice });
    } else if (drag.kind === 'order_entry') {
      setDrag({ ...drag, moved, previewPrice: Number(rawPrice.toFixed(precision)) });
    } else {
      const nextPrice = clampBracketPrice(
        drag.order.side,
        drag.order.entryPrice,
        drag.kind === 'order_tp' ? 'tp' : 'sl',
        rawPrice,
      );
      setDrag({ ...drag, moved, previewPrice: nextPrice });
    }
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLElement>) => {
    if (!drag) return;
    e.stopPropagation();
    const current = drag;
    setDrag(null);

    if (current.kind === 'pos_tp' || current.kind === 'pos_sl') {
      if (!onModifyPositionBracket) return;
      if (!current.moved) {
        // Click without drag on TP / SL chip when missing -> create smart default bracket
        if (current.kind === 'pos_tp' && current.pos.takeProfit <= 0) {
          const span =
            current.pos.stopLoss > 0
              ? Math.abs(current.pos.entryPrice - current.pos.stopLoss) * 2
              : Math.max(current.pos.entryPrice * 0.005, minMove * 30);
          const defTp = Number(
            (current.pos.side === 'LONG'
              ? current.pos.entryPrice + span
              : current.pos.entryPrice - span
            ).toFixed(precision),
          );
          onModifyPositionBracket(current.pos, { takeProfit: defTp });
        } else if (current.kind === 'pos_sl' && current.pos.stopLoss <= 0) {
          const span =
            current.pos.takeProfit > 0
              ? Math.abs(current.pos.takeProfit - current.pos.entryPrice) * 0.5
              : Math.max(current.pos.entryPrice * 0.0025, minMove * 15);
          const defSl = Number(
            (current.pos.side === 'LONG'
              ? current.pos.entryPrice - span
              : current.pos.entryPrice + span
            ).toFixed(precision),
          );
          onModifyPositionBracket(current.pos, { stopLoss: defSl });
        }
        return;
      }
      onModifyPositionBracket(
        current.pos,
        current.kind === 'pos_tp'
          ? { takeProfit: current.previewPrice }
          : { stopLoss: current.previewPrice },
      );
      return;
    }

    if (!onModifyPendingOrder || !current.moved) return;
    if (current.kind === 'order_entry') {
      const nextEntry = current.previewPrice;
      const delta = nextEntry - current.order.entryPrice;
      const inferred = inferOrderTypeFromPrice(current.order.side, nextEntry, currentPrice, minMove);
      const nextOrderType: 'LIMIT' | 'STOP' =
        inferred === 'MARKET' ? current.order.orderType : inferred;
      onModifyPendingOrder(current.order.id, {
        entryPrice: nextEntry,
        stopLoss:
          current.order.stopLoss > 0
            ? Number((current.order.stopLoss + delta).toFixed(precision))
            : current.order.stopLoss,
        takeProfit:
          current.order.takeProfit > 0
            ? Number((current.order.takeProfit + delta).toFixed(precision))
            : current.order.takeProfit,
        orderType: nextOrderType,
      });
    } else if (current.kind === 'order_tp') {
      onModifyPendingOrder(current.order.id, { takeProfit: current.previewPrice });
    } else {
      onModifyPendingOrder(current.order.id, { stopLoss: current.previewPrice });
    }
  };

  const stopMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
  };

  const pillSurface = darkMode
    ? 'bg-[#1E222D]/95 border-[#363A45] text-[#D1D4DC]'
    : 'bg-white/95 border-[#D1D4DC] text-[#131722]';

  const curPriceY = currentPrice > 0 ? priceToY(currentPrice) : null;

  return (
    <div
      ref={layerRef}
      style={{ width: plotRight, height: plotBottom }}
      className="pointer-events-none absolute top-0 left-0 z-20 overflow-hidden select-none"
    >
      {/* 1. ACTIVE OPEN POSITIONS (TradingView Paper Trading / Broker Style) */}
      {positions.map((pos) => {
        const yEntry = priceToY(pos.entryPrice);
        if (yEntry == null) return null;

        const activeTp =
          drag && drag.kind === 'pos_tp' && drag.pos.id === pos.id
            ? drag.previewPrice
            : pos.takeProfit;
        const activeSl =
          drag && drag.kind === 'pos_sl' && drag.pos.id === pos.id
            ? drag.previewPrice
            : pos.stopLoss;

        const yTp = activeTp > 0 ? priceToY(activeTp) : null;
        const ySl = activeSl > 0 ? priceToY(activeSl) : null;
        const xEntry = timeToX(pos.entryTime);

        const tpPnl =
          activeTp > 0
            ? Number(
                (
                  (pos.side === 'LONG' ? activeTp - pos.entryPrice : pos.entryPrice - activeTp) *
                  pos.quantity
                ).toFixed(2),
              )
            : null;
        const slPnl =
          activeSl > 0
            ? Number(
                (
                  (pos.side === 'LONG' ? activeSl - pos.entryPrice : pos.entryPrice - activeSl) *
                  pos.quantity
                ).toFixed(2),
              )
            : null;

        const sideColor = pos.side === 'LONG' ? '#2962FF' : '#F23645';
        const isProfit = pos.unrealizedPnl >= 0;
        const pnlColor = isProfit ? '#089981' : '#F23645';
        const qtyPrefix = pos.side === 'LONG' ? '+' : '-';

        // Shaded live P&L band between entry and current mark price
        const shadeLeft = xEntry != null ? Math.max(0, Math.min(plotRight - 24, xEntry)) : 0;
        const shadeTop = curPriceY != null ? Math.min(yEntry, curPriceY) : null;
        const shadeHeight = curPriceY != null ? Math.abs(curPriceY - yEntry) : 0;

        return (
          <React.Fragment key={`pos-overlay-${pos.id}`}>
            {/* Subtle Live Unrealized P&L Shaded Zone between Entry & Current Price */}
            {shadeTop != null && shadeHeight >= 2 && (
              <div
                style={{
                  left: shadeLeft,
                  top: shadeTop,
                  width: Math.max(12, plotRight - shadeLeft),
                  height: shadeHeight,
                  backgroundColor: isProfit
                    ? 'rgba(8, 153, 129, 0.08)'
                    : 'rgba(242, 54, 69, 0.08)',
                }}
                className="pointer-events-none absolute"
              />
            )}

            {/* Take Profit Bracket Line & Draggable Pill */}
            {yTp != null && yTp >= -12 && yTp <= plotBottom + 12 && (
              <>
                <div
                  style={{ top: yTp }}
                  className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[#089981]"
                />
                <div
                  style={{ top: clampY(yTp) - 11, right: 10 }}
                  onMouseDown={stopMouseDown}
                  onPointerDown={(e) => startPosBracketDrag(e, pos, 'pos_tp')}
                  onPointerMove={handleDragMove}
                  onPointerUp={handleDragEnd}
                  onPointerCancel={handleDragEnd}
                  title="Drag vertically to adjust Take Profit"
                  className={`pointer-events-auto absolute h-[22px] inline-flex items-center rounded-[4px] border text-[11px] font-mono tabular-nums shadow-sm overflow-hidden cursor-ns-resize ${
                    drag?.kind === 'pos_tp' && drag.pos.id === pos.id
                      ? 'ring-2 ring-[#089981]/50 border-[#089981]'
                      : 'border-[#089981]'
                  } ${darkMode ? 'bg-[#1E222D]/95' : 'bg-white/95'}`}
                >
                  <span className="px-1.5 h-full flex items-center gap-0.5 bg-[#089981] text-white font-semibold">
                    <GripHorizontal className="w-2.5 h-2.5 opacity-80" />
                    TP
                  </span>
                  <span className="px-1.5 font-semibold text-[#089981]">
                    {tpPnl !== null ? formatSignedCurrency(tpPnl) : fmtPrice(activeTp, precision)}
                  </span>
                  <span className="hidden sm:inline pr-1.5 text-[10px] text-[#787B86]">
                    {fmtPrice(activeTp, precision)}
                  </span>
                  {onModifyPositionBracket && (
                    <button
                      type="button"
                      onMouseDown={stopMouseDown}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onModifyPositionBracket(pos, { takeProfit: 0 });
                      }}
                      title="Remove Take Profit"
                      className="px-1 h-full border-l border-[#089981]/30 text-[#787B86] hover:bg-[#089981]/15 hover:text-[#089981] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </>
            )}

            {/* Stop Loss Bracket Line & Draggable Pill */}
            {ySl != null && ySl >= -12 && ySl <= plotBottom + 12 && (
              <>
                <div
                  style={{ top: ySl }}
                  className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[#F23645]"
                />
                <div
                  style={{ top: clampY(ySl) - 11, right: 10 }}
                  onMouseDown={stopMouseDown}
                  onPointerDown={(e) => startPosBracketDrag(e, pos, 'pos_sl')}
                  onPointerMove={handleDragMove}
                  onPointerUp={handleDragEnd}
                  onPointerCancel={handleDragEnd}
                  title="Drag vertically to adjust Stop Loss"
                  className={`pointer-events-auto absolute h-[22px] inline-flex items-center rounded-[4px] border text-[11px] font-mono tabular-nums shadow-sm overflow-hidden cursor-ns-resize ${
                    drag?.kind === 'pos_sl' && drag.pos.id === pos.id
                      ? 'ring-2 ring-[#F23645]/50 border-[#F23645]'
                      : 'border-[#F23645]'
                  } ${darkMode ? 'bg-[#1E222D]/95' : 'bg-white/95'}`}
                >
                  <span className="px-1.5 h-full flex items-center gap-0.5 bg-[#F23645] text-white font-semibold">
                    <GripHorizontal className="w-2.5 h-2.5 opacity-80" />
                    SL
                  </span>
                  <span className="px-1.5 font-semibold text-[#F23645]">
                    {slPnl !== null ? formatSignedCurrency(slPnl) : fmtPrice(activeSl, precision)}
                  </span>
                  <span className="hidden sm:inline pr-1.5 text-[10px] text-[#787B86]">
                    {fmtPrice(activeSl, precision)}
                  </span>
                  {onModifyPositionBracket && (
                    <button
                      type="button"
                      onMouseDown={stopMouseDown}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onModifyPositionBracket(pos, { stopLoss: 0 });
                      }}
                      title="Remove Stop Loss"
                      className="px-1 h-full border-l border-[#F23645]/30 text-[#787B86] hover:bg-[#F23645]/15 hover:text-[#F23645] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </>
            )}

            {/* Main Position Entry Line */}
            {yEntry >= -12 && yEntry <= plotBottom + 12 && (
              <>
                <div
                  style={{ top: yEntry, borderColor: sideColor }}
                  className="pointer-events-none absolute left-0 right-0 border-t-[1.5px]"
                />
                {/* Execution Anchor Dot on Entry Candle */}
                {xEntry != null && xEntry >= 0 && xEntry <= plotRight && (
                  <div
                    style={{
                      left: xEntry - 4,
                      top: yEntry - 4,
                      backgroundColor: sideColor,
                    }}
                    className="pointer-events-none absolute w-2 h-2 rounded-full ring-2 ring-white dark:ring-[#131722]"
                  />
                )}

                {/* TradingView Segmented Position Control Pill */}
                <div
                  style={{ top: clampY(yEntry) - 12, right: 10 }}
                  onMouseDown={stopMouseDown}
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`pointer-events-auto absolute h-[24px] inline-flex items-center rounded-[4px] border text-[11px] font-mono tabular-nums shadow-md overflow-hidden ${pillSurface}`}
                >
                  {/* Drag-to-set TP handle */}
                  {onModifyPositionBracket && (
                    <button
                      type="button"
                      onMouseDown={stopMouseDown}
                      onPointerDown={(e) => startPosBracketDrag(e, pos, 'pos_tp')}
                      onPointerMove={handleDragMove}
                      onPointerUp={handleDragEnd}
                      onPointerCancel={handleDragEnd}
                      title="Drag vertically (or click) to set Take Profit"
                      className="px-1.5 h-full font-semibold text-[#089981] hover:bg-[#089981] hover:text-white border-r border-[#E0E3EB] dark:border-[#363A45] transition-colors cursor-ns-resize"
                    >
                      TP
                    </button>
                  )}

                  {/* Drag-to-set SL handle */}
                  {onModifyPositionBracket && (
                    <button
                      type="button"
                      onMouseDown={stopMouseDown}
                      onPointerDown={(e) => startPosBracketDrag(e, pos, 'pos_sl')}
                      onPointerMove={handleDragMove}
                      onPointerUp={handleDragEnd}
                      onPointerCancel={handleDragEnd}
                      title="Drag vertically (or click) to set Stop Loss"
                      className="px-1.5 h-full font-semibold text-[#F23645] hover:bg-[#F23645] hover:text-white border-r border-[#E0E3EB] dark:border-[#363A45] transition-colors cursor-ns-resize"
                    >
                      SL
                    </button>
                  )}

                  {/* Side & Quantity Pill */}
                  <span
                    style={{ backgroundColor: sideColor }}
                    className="px-2 h-full flex items-center text-white font-semibold tracking-tight"
                    title={`${pos.source === 'replay' ? 'Replay ' : ''}${pos.side} ${pos.quantity} @ ${fmtPrice(pos.entryPrice, precision)}`}
                  >
                    {qtyPrefix}
                    {formatCompactQty(pos.quantity)}
                  </span>

                  {/* Live Unrealized P&L Pill */}
                  <span
                    style={{ backgroundColor: pnlColor }}
                    className="px-2 h-full flex items-center text-white font-semibold border-l border-white/20"
                    title={`Unrealized P&L (${pos.unrealizedPnlPct >= 0 ? '+' : ''}${pos.unrealizedPnlPct}%)`}
                  >
                    {formatSignedCurrency(pos.unrealizedPnl)}
                  </span>

                  {/* Reverse Position Button */}
                  {onReversePosition && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReversePosition(pos);
                      }}
                      title="Reverse position"
                      className="px-1.5 h-full flex items-center justify-center text-[#787B86] hover:text-[#2962FF] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] border-l border-[#E0E3EB] dark:border-[#363A45] transition-colors cursor-pointer"
                    >
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  )}

                  {/* Close Position Button */}
                  {onClosePosition && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClosePosition(pos);
                      }}
                      title="Close position at market"
                      className="px-1.5 h-full flex items-center justify-center text-[#787B86] hover:text-white hover:bg-[#F23645] border-l border-[#E0E3EB] dark:border-[#363A45] transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </>
            )}
          </React.Fragment>
        );
      })}

      {/* 2. PENDING LIMIT & STOP ORDERS (Trigger automatically when price reaches entry) */}
      {pendingOrders.map((order) => {
        const activeEntry =
          drag && drag.kind === 'order_entry' && drag.order.id === order.id
            ? drag.previewPrice
            : order.entryPrice;
        const deltaEntry = activeEntry - order.entryPrice;
        const activeTp =
          drag && drag.kind === 'order_tp' && drag.order.id === order.id
            ? drag.previewPrice
            : drag && drag.kind === 'order_entry' && drag.order.id === order.id && order.takeProfit > 0
              ? order.takeProfit + deltaEntry
              : order.takeProfit;
        const activeSl =
          drag && drag.kind === 'order_sl' && drag.order.id === order.id
            ? drag.previewPrice
            : drag && drag.kind === 'order_entry' && drag.order.id === order.id && order.stopLoss > 0
              ? order.stopLoss + deltaEntry
              : order.stopLoss;

        const yOrder = priceToY(activeEntry);
        if (yOrder == null) return null;
        const yOrderTp = activeTp > 0 ? priceToY(activeTp) : null;
        const yOrderSl = activeSl > 0 ? priceToY(activeSl) : null;

        const isBuy = order.side === 'LONG';
        const accent = isBuy ? '#2962FF' : '#F23645';
        const displayType =
          drag && drag.kind === 'order_entry' && drag.order.id === order.id
            ? inferOrderTypeFromPrice(order.side, activeEntry, currentPrice, minMove)
            : order.orderType;
        const typeLabel = `${isBuy ? 'BUY' : 'SELL'} ${displayType === 'MARKET' ? order.orderType : displayType}`;

        const estTpPnl =
          activeTp > 0
            ? Number(
                ((isBuy ? activeTp - activeEntry : activeEntry - activeTp) * order.quantity).toFixed(
                  2,
                ),
              )
            : null;
        const estSlPnl =
          activeSl > 0
            ? Number(
                ((isBuy ? activeSl - activeEntry : activeEntry - activeSl) * order.quantity).toFixed(
                  2,
                ),
              )
            : null;

        return (
          <React.Fragment key={`pending-order-${order.id}`}>
            {/* Connected Pending Order TP Line */}
            {yOrderTp != null && yOrderTp >= -12 && yOrderTp <= plotBottom + 12 && (
              <>
                <div
                  style={{ top: yOrderTp }}
                  className="pointer-events-none absolute left-0 right-0 border-t border-dotted border-[#089981]/80"
                />
                <div
                  style={{ top: clampY(yOrderTp) - 10, right: 10 }}
                  onMouseDown={stopMouseDown}
                  onPointerDown={(e) => startOrderDrag(e, order, 'order_tp')}
                  onPointerMove={handleDragMove}
                  onPointerUp={handleDragEnd}
                  onPointerCancel={handleDragEnd}
                  title="Drag vertically to adjust pending order Take Profit"
                  className={`pointer-events-auto absolute h-[20px] inline-flex items-center rounded-[4px] border border-[#089981]/70 text-[10.5px] font-mono tabular-nums shadow-sm overflow-hidden cursor-ns-resize opacity-90 hover:opacity-100 ${
                    darkMode ? 'bg-[#1E222D]/95' : 'bg-white/95'
                  }`}
                >
                  <span className="px-1.5 h-full flex items-center bg-[#089981]/15 text-[#089981] font-semibold">
                    TP
                  </span>
                  <span className="px-1.5 text-[#089981] font-medium">
                    {estTpPnl !== null ? formatSignedCurrency(estTpPnl) : fmtPrice(activeTp, precision)}
                  </span>
                </div>
              </>
            )}

            {/* Connected Pending Order SL Line */}
            {yOrderSl != null && yOrderSl >= -12 && yOrderSl <= plotBottom + 12 && (
              <>
                <div
                  style={{ top: yOrderSl }}
                  className="pointer-events-none absolute left-0 right-0 border-t border-dotted border-[#F23645]/80"
                />
                <div
                  style={{ top: clampY(yOrderSl) - 10, right: 10 }}
                  onMouseDown={stopMouseDown}
                  onPointerDown={(e) => startOrderDrag(e, order, 'order_sl')}
                  onPointerMove={handleDragMove}
                  onPointerUp={handleDragEnd}
                  onPointerCancel={handleDragEnd}
                  title="Drag vertically to adjust pending order Stop Loss"
                  className={`pointer-events-auto absolute h-[20px] inline-flex items-center rounded-[4px] border border-[#F23645]/70 text-[10.5px] font-mono tabular-nums shadow-sm overflow-hidden cursor-ns-resize opacity-90 hover:opacity-100 ${
                    darkMode ? 'bg-[#1E222D]/95' : 'bg-white/95'
                  }`}
                >
                  <span className="px-1.5 h-full flex items-center bg-[#F23645]/15 text-[#F23645] font-semibold">
                    SL
                  </span>
                  <span className="px-1.5 text-[#F23645] font-medium">
                    {estSlPnl !== null ? formatSignedCurrency(estSlPnl) : fmtPrice(activeSl, precision)}
                  </span>
                </div>
              </>
            )}

            {/* Main Pending Order Entry Line & Draggable Tag */}
            {yOrder >= -12 && yOrder <= plotBottom + 12 && (
              <>
                <div
                  style={{ top: yOrder, borderColor: accent }}
                  className="pointer-events-none absolute left-0 right-0 border-t-[1.5px] border-dashed"
                />
                <div
                  style={{ top: clampY(yOrder) - 11, right: 10, borderColor: accent }}
                  onMouseDown={stopMouseDown}
                  onPointerDown={(e) => startOrderDrag(e, order, 'order_entry')}
                  onPointerMove={handleDragMove}
                  onPointerUp={handleDragEnd}
                  onPointerCancel={handleDragEnd}
                  title="Drag vertically to move pending order price"
                  className={`pointer-events-auto absolute h-[22px] inline-flex items-center rounded-[4px] border text-[11px] font-mono tabular-nums shadow-md overflow-hidden cursor-ns-resize ${
                    darkMode ? 'bg-[#1E222D]/95' : 'bg-white/95'
                  }`}
                >
                  <span
                    style={{ backgroundColor: accent }}
                    className="px-1.5 h-full flex items-center gap-1 text-white font-semibold"
                  >
                    <GripHorizontal className="w-2.5 h-2.5 opacity-85" />
                    {typeLabel}
                  </span>
                  <span className="px-1.5 text-[#131722] dark:text-[#D1D4DC] font-semibold">
                    {formatCompactQty(order.quantity)}
                  </span>
                  <span className="pr-1.5 text-[10px] text-[#787B86]">
                    @ {fmtPrice(activeEntry, precision)}
                  </span>
                  {onCancelPendingOrder && (
                    <button
                      type="button"
                      onMouseDown={stopMouseDown}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCancelPendingOrder(order.id);
                      }}
                      title="Cancel pending order"
                      className="px-1.5 h-full border-l border-[#E0E3EB] dark:border-[#363A45] text-[#787B86] hover:bg-[#F23645] hover:text-white transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
