import {
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  Flag,
  FolderPlus,
  GripVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SymbolBadge, splitPricePipette } from './SymbolBadge';
import type {
  CustomWatchlist,
  MarketAnalysisReport,
  OrderType,
  PendingOrder,
  PriceAlert,
  ReplayTrade,
  SessionStatusSnapshot,
  TradingSettings,
  TradingViewSymbolMeta,
} from '../types/trading';

interface WatchlistAlertsDockProps {
  watchlists: CustomWatchlist[];
  activeWatchlistId: string;
  allSymbols: TradingViewSymbolMeta[];
  activeSymbol: string;
  currentPrices: Record<string, number>;
  quotes?: Record<string, { price: number; change?: number; changePct: number }>;
  sessionStatus: SessionStatusSnapshot | null;
  alerts: PriceAlert[];
  marketAnalysis: MarketAnalysisReport | null;
  settings: TradingSettings;
  tradesTodayCount: number;
  onSelectWatchlist: (id: string) => void;
  onSelectSymbol: (symbol: string) => void;
  onCreateWatchlist: (name: string, category: string) => Promise<void>;
  onRenameWatchlist?: (id: string, name: string) => Promise<void>;
  onDeleteWatchlist: (id: string) => Promise<void>;
  onToggleFlagSymbol: (watchlistId: string, symbol: string) => Promise<void>;
  onRemoveSymbolFromWatchlist: (watchlistId: string, symbol: string) => Promise<void>;
  onReorderWatchlistSymbols?: (watchlistId: string, nextSymbols: string[]) => Promise<void>;
  onOpenSymbolSearch: () => void;
  onCreateAlert: (alert: Omit<PriceAlert, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  onToggleAlertStatus: (id: string, nextStatus: PriceAlert['status']) => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
  onPlacePaperOrder: (order: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    orderType?: OrderType;
    entryPrice?: number;
    stopLoss: number;
    takeProfit: number;
    riskPct: number;
  }) => Promise<void>;
  replayActive?: boolean;
  replayPrice?: number | null;
  replayEquity?: number;
  fictionalCapital?: number;
  openReplayTrade?: ReplayTrade | null;
  pendingOrders?: PendingOrder[];
  onCancelPendingOrder?: (orderId: string) => void;
  onPlaceReplayOrder?: (order: {
    side: 'LONG' | 'SHORT';
    orderType?: OrderType;
    entryPrice?: number;
    stopLoss: number;
    takeProfit: number;
    riskPct: number;
  }) => void;
  onCloseReplayTrade?: () => void;
  aiOrderPreview?: {
    side: 'LONG' | 'SHORT';
    orderType?: OrderType;
    entryPrice?: string;
    stopLoss: string;
    takeProfit: string;
    riskPct: number;
    actionLabel: string;
    focusedControl?: 'buy_btn' | 'sell_btn' | 'submit_order_btn' | null;
  } | null;
  initialTab?: 'watchlist' | 'alerts' | 'order';
  onClose?: () => void;
}

export function WatchlistAlertsDock({
  watchlists,
  activeWatchlistId,
  allSymbols,
  activeSymbol,
  currentPrices,
  quotes = {},
  sessionStatus,
  alerts,
  marketAnalysis,
  settings,
  tradesTodayCount,
  onSelectWatchlist,
  onSelectSymbol,
  onCreateWatchlist,
  onRenameWatchlist,
  onDeleteWatchlist,
  onToggleFlagSymbol,
  onRemoveSymbolFromWatchlist,
  onReorderWatchlistSymbols,
  onOpenSymbolSearch,
  onCreateAlert,
  onToggleAlertStatus,
  onDeleteAlert,
  onPlacePaperOrder,
  replayActive = false,
  replayPrice = null,
  replayEquity = 200,
  fictionalCapital = 200,
  openReplayTrade = null,
  pendingOrders = [],
  onCancelPendingOrder,
  onPlaceReplayOrder,
  onCloseReplayTrade,
  aiOrderPreview = null,
  initialTab = 'watchlist',
  onClose,
}: WatchlistAlertsDockProps) {
  const [subTab, setSubTab] = useState<'watchlist' | 'alerts' | 'order'>(initialTab);
  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);
  const [sortBy, setSortBy] = useState<'default' | 'symbol' | 'chg_desc' | 'chg_asc' | 'flagged'>('default');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [sessionsExpanded, setSessionsExpanded] = useState(false);
  const [draggedSymbol, setDraggedSymbol] = useState<string | null>(null);
  const [dragOverSymbol, setDragOverSymbol] = useState<string | null>(null);
  const [creatingList, setCreatingList] = useState(false);
  const [renamingList, setRenamingList] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [newListName, setNewListName] = useState('');
  const [newListCategory, setNewListCategory] = useState('Custom');

  // Alert state
  const [alertCondition, setAlertCondition] = useState<PriceAlert['condition']>('crossing_up');
  const [alertValue, setAlertValue] = useState('');
  const [alertNote, setAlertNote] = useState('');

  // Order Ticket state
  const [orderSide, setOrderSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [customEntry, setCustomEntry] = useState('');
  const [orderRiskPct, setOrderRiskPct] = useState(settings.riskPerTradePct);
  const [customSl, setCustomSl] = useState('');
  const [customTp, setCustomTp] = useState('');
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  useEffect(() => {
    if (!aiOrderPreview) return;
    setSubTab('order');
    setOrderSide(aiOrderPreview.side);
    setOrderType(aiOrderPreview.orderType ?? 'MARKET');
    setCustomEntry(aiOrderPreview.entryPrice ?? '');
    setOrderRiskPct(aiOrderPreview.riskPct);
    setCustomSl(aiOrderPreview.stopLoss);
    setCustomTp(aiOrderPreview.takeProfit);
    setOrderError(null);
  }, [aiOrderPreview]);

  const activeWatchlist =
    watchlists.find((w) => w.id === activeWatchlistId) ?? watchlists[0] ?? null;

  const symbolMap = useMemo(
    () => new Map(allSymbols.map((s) => [s.symbol, s])),
    [allSymbols],
  );

  const displayedSymbols = useMemo(() => {
    if (!activeWatchlist) return [];
    const list = [...activeWatchlist.symbols];
    if (sortBy === 'symbol') {
      list.sort((a, b) => a.localeCompare(b));
    } else if (sortBy === 'chg_desc') {
      list.sort((a, b) => {
        const ca = quotes[a]?.changePct ?? Number.NEGATIVE_INFINITY;
        const cb = quotes[b]?.changePct ?? Number.NEGATIVE_INFINITY;
        return cb - ca;
      });
    } else if (sortBy === 'chg_asc') {
      list.sort((a, b) => {
        const ca = quotes[a]?.changePct ?? Number.POSITIVE_INFINITY;
        const cb = quotes[b]?.changePct ?? Number.POSITIVE_INFINITY;
        return ca - cb;
      });
    } else if (sortBy === 'flagged') {
      list.sort((a, b) => {
        const fa = activeWatchlist.flaggedSymbols.includes(a) ? 0 : 1;
        const fb = activeWatchlist.flaggedSymbols.includes(b) ? 0 : 1;
        return fa - fb;
      });
    }
    return list;
  }, [activeWatchlist, sortBy, quotes]);

  const currentPrice =
    replayActive && replayPrice && replayPrice > 0
      ? replayPrice
      : (currentPrices[activeSymbol] ?? marketAnalysis?.currentPrice ?? 0);
  const activeEquity = replayActive ? replayEquity : fictionalCapital;
  const activeMeta = symbolMap.get(activeSymbol);
  const getDecimals = (symName: string, meta?: TradingViewSymbolMeta): number => {
    if (meta?.pricescale && meta.pricescale > 1) {
      return Math.max(0, Math.min(6, Math.round(Math.log10(meta.pricescale))));
    }
    if (symName.startsWith('FX_IDC:')) return symName.includes('JPY') ? 3 : 5;
    if (/XAG|XCU|NG1!/.test(symName)) return 3;
    if (/XRP|DOGE|ADA/.test(symName)) return 4;
    return 2;
  };
  const getSectionLabel = (symName: string, meta?: TradingViewSymbolMeta): string => {
    if (meta?.market === 'forex' || symName.startsWith('FX_IDC:')) return 'FOREX';
    if (meta?.market === 'metals' || symName.startsWith('METALS:') || symName === 'COMEX:GC1!' || symName === 'COMEX:SI1!') return 'METALS';
    if (meta?.market === 'crypto' || symName.startsWith('CRYPTO:')) return 'CRYPTO';
    if (meta?.type === 'index' || meta?.market === 'futures' || symName.startsWith('SP:') || symName.includes('1!')) return 'INDICES & FUTURES';
    return 'STOCKS';
  };
  const groupedSymbols = useMemo(() => {
    if (!activeWatchlist) return [] as Array<{ label: string; items: string[] }>;
    if (sortBy !== 'default') {
      const sortLabel =
        sortBy === 'symbol'
          ? 'A–Z'
          : sortBy === 'chg_desc'
            ? '% CHANGE (HIGH → LOW)'
            : sortBy === 'chg_asc'
              ? '% CHANGE (LOW → HIGH)'
              : 'FLAGGED';
      return [{ label: sortLabel, items: displayedSymbols }];
    }
    const order = ['FOREX', 'METALS', 'CRYPTO', 'INDICES & FUTURES', 'STOCKS'];
    const map = new Map<string, string[]>();
    for (const s of displayedSymbols) {
      const lbl = getSectionLabel(s, symbolMap.get(s));
      if (!map.has(lbl)) map.set(lbl, []);
      map.get(lbl)!.push(s);
    }
    const groups = order
      .filter((k) => map.has(k))
      .map((k) => ({ label: k, items: map.get(k)! }));
    return groups.length > 0 ? groups : [{ label: 'SYMBOLS', items: displayedSymbols }];
  }, [activeWatchlist, displayedSymbols, sortBy, symbolMap]);

  const handleDropSymbol = async (targetSym: string) => {
    if (!activeWatchlist || !draggedSymbol || draggedSymbol === targetSym || !onReorderWatchlistSymbols) {
      setDraggedSymbol(null);
      setDragOverSymbol(null);
      return;
    }
    const current = [...activeWatchlist.symbols];
    const fromIdx = current.indexOf(draggedSymbol);
    const toIdx = current.indexOf(targetSym);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedSymbol(null);
      setDragOverSymbol(null);
      return;
    }
    current.splice(fromIdx, 1);
    current.splice(toIdx, 0, draggedSymbol);
    setDraggedSymbol(null);
    setDragOverSymbol(null);
    await onReorderWatchlistSymbols(activeWatchlist.id, current);
  };
  const decimals = getDecimals(activeSymbol, activeMeta);
  const atr = Math.max(marketAnalysis?.atr14 || currentPrice * 0.008, currentPrice * 0.004);
  const suggestedLimitEntry = Number(
    (orderSide === 'LONG' ? currentPrice - atr * 0.6 : currentPrice + atr * 0.6).toFixed(decimals),
  );
  const suggestedStopEntry = Number(
    (orderSide === 'LONG' ? currentPrice + atr * 0.6 : currentPrice - atr * 0.6).toFixed(decimals),
  );
  const effectiveEntry =
    orderType === 'MARKET'
      ? currentPrice
      : Number(customEntry || (orderType === 'LIMIT' ? suggestedLimitEntry : suggestedStopEntry));
  const suggestedSl = Number(
    (orderSide === 'LONG' ? effectiveEntry - atr * 1.5 : effectiveEntry + atr * 1.5).toFixed(decimals),
  );
  const suggestedTp = Number(
    (orderSide === 'LONG' ? effectiveEntry + atr * 3.0 : effectiveEntry - atr * 3.0).toFixed(decimals),
  );
  const activeModePendingOrders = useMemo(
    () =>
      pendingOrders.filter(
        (o) => o.symbol === activeSymbol && o.mode === (replayActive ? 'replay' : 'live'),
      ),
    [pendingOrders, activeSymbol, replayActive],
  );

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    await onCreateWatchlist(newListName.trim(), newListCategory.trim() || 'Custom');
    setNewListName('');
    setCreatingList(false);
    onOpenSymbolSearch();
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWatchlist || !renameValue.trim() || !onRenameWatchlist) return;
    await onRenameWatchlist(activeWatchlist.id, renameValue.trim());
    setRenamingList(false);
    setRenameValue('');
  };

  const handleAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackTarget =
      alertCondition === 'rsi_overbought'
        ? 70
        : alertCondition === 'rsi_oversold'
          ? 30
          : currentPrice;
    const val = Number(alertValue || fallbackTarget);
    if (!Number.isFinite(val)) return;
    await onCreateAlert({
      symbol: activeSymbol,
      condition: alertCondition,
      targetValue: val,
      note: alertNote.trim(),
      status: 'ACTIVE',
    });
    setAlertValue('');
    setAlertNote('');
  };

  const handleOrderSubmit = async () => {
    if (orderSubmitting || currentPrice <= 0) return;
    setOrderError(null);
    const entry = orderType === 'MARKET' ? currentPrice : effectiveEntry;
    if (!Number.isFinite(entry) || entry <= 0) {
      setOrderError('Enter a valid trigger entry price.');
      return;
    }
    const sl = Number(customSl || suggestedSl);
    const tp = Number(customTp || suggestedTp);

    if (orderSide === 'LONG' && sl > 0 && sl >= entry) {
      setOrderError('Stop loss must be below entry price for a LONG order.');
      return;
    }
    if (orderSide === 'SHORT' && sl > 0 && sl <= entry) {
      setOrderError('Stop loss must be above entry price for a SHORT order.');
      return;
    }
    if (orderSide === 'LONG' && tp > 0 && tp <= entry) {
      setOrderError('Take profit must be above entry price for a LONG order.');
      return;
    }
    if (orderSide === 'SHORT' && tp > 0 && tp >= entry) {
      setOrderError('Take profit must be below entry price for a SHORT order.');
      return;
    }

    if (replayActive && onPlaceReplayOrder) {
      onPlaceReplayOrder({
        side: orderSide,
        orderType,
        entryPrice: entry,
        stopLoss: sl,
        takeProfit: tp,
        riskPct: orderRiskPct,
      });
      setCustomEntry('');
      setCustomSl('');
      setCustomTp('');
      return;
    }

    setOrderSubmitting(true);
    try {
      await onPlacePaperOrder({
        symbol: activeSymbol,
        side: orderSide,
        orderType,
        entryPrice: entry,
        stopLoss: sl,
        takeProfit: tp,
        riskPct: orderRiskPct,
      });
      setCustomEntry('');
      setCustomSl('');
      setCustomTp('');
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Order blocked.');
    } finally {
      setOrderSubmitting(false);
    }
  };

  return (
    <aside className="flex w-full h-full min-w-0 overflow-hidden flex-col bg-white dark:bg-[#131722]">
      {/* TradingView Right Dock Tabs + Close */}
      <div className="h-[38px] px-2.5 border-b border-[#EBEBEB] dark:border-[#2A2E39] flex items-center justify-between gap-1 shrink-0">
        <div className="flex items-center gap-0.5">
          {(
            [
              ['watchlist', 'Watchlist'],
              ['alerts', `Alerts${alerts.filter((a) => a.status === 'ACTIVE').length > 0 ? ` (${alerts.filter((a) => a.status === 'ACTIVE').length})` : ''}`],
              ['order', 'Trade'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-2 py-1 text-[12.5px] font-medium rounded-[5px] whitespace-nowrap transition-colors cursor-pointer ${
                subTab === id
                  ? 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#131722] dark:text-white font-semibold'
                  : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA]/60 dark:hover:bg-[#2A2E39]/60'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {subTab === 'watchlist' && (
            <>
              <button
                type="button"
                onClick={onOpenSymbolSearch}
                title="Add symbol"
                className="w-7 h-7 rounded-[5px] flex items-center justify-center text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[1.7]" />
              </button>
              <button
                type="button"
                onClick={() => setCreatingList((v) => !v)}
                title="Create new watchlist"
                className="w-7 h-7 rounded-[5px] flex items-center justify-center text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Panel"
              className="w-7 h-7 rounded-[5px] flex items-center justify-center text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Collapsible Session Status Strip (keeps full height for Watchlist like live TradingView) */}
      <div className="px-2.5 py-1.5 border-b border-[#EBEBEB] dark:border-[#2A2E39] shrink-0">
        <button
          type="button"
          onClick={() => setSessionsExpanded((v) => !v)}
          className="w-full flex items-center justify-between text-[11px] text-[#787B86] hover:text-[#131722] dark:hover:text-white transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-1.5 font-medium">
            <Clock className="w-3 h-3 text-[#2962FF]" />
            <span>Sessions</span>
            {(() => {
              const mh = sessionStatus?.marketHours?.[activeMeta?.market || 'forex'];
              if (!mh) return null;
              return (
                <span
                  className={`px-1.5 py-[1px] rounded-full text-[9.5px] font-semibold ${
                    mh.state === 'OPEN'
                      ? 'bg-[#089981]/12 text-[#089981]'
                      : mh.state === 'CLOSED'
                        ? 'bg-[#F23645]/12 text-[#F23645]'
                        : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {mh.state === 'OPEN' ? 'Open' : mh.state === 'CLOSED' ? 'Closed' : mh.state}
                </span>
              );
            })()}
          </span>
          <span className="flex items-center gap-1 tabular-nums text-[10.5px]">
            <span className="truncate max-w-[110px]">
              {sessionStatus?.windows?.filter((w) => w.isActiveNow).map((w) => w.id === 'new_york' ? 'NY' : w.id === 'london' ? 'LDN' : 'ASIA').join(' · ') || 'Off-hours'}
            </span>
            {sessionsExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </span>
        </button>

        {sessionsExpanded && (
          <div className="mt-1.5 pt-1.5 border-t border-[#EBEBEB]/70 dark:border-[#2A2E39] space-y-1 text-[11px] tabular-nums">
            {(sessionStatus?.windows ?? []).map((w) => (
              <div key={w.id} className="flex items-center justify-between">
                <span className={w.isSelectedByUser ? 'text-[#131722] dark:text-white font-medium' : 'text-[#787B86]'}>
                  {w.id === 'asian' ? 'Asian' : w.id === 'london' ? 'London' : 'New York'}{' '}
                  <span className="text-[10px] text-[#787B86]">{w.localRange}</span>
                </span>
                <span className={w.isActiveNow ? 'text-[#089981] font-medium' : 'text-[#787B86]'}>
                  {w.isActiveNow ? 'OPEN' : 'OFF'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SubTab 1: Customizable Categorized Watchlists */}
      {subTab === 'watchlist' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-2.5 py-1.5 border-b border-[#EBEBEB] dark:border-[#2A2E39] space-y-1.5">
            <div className="flex items-center gap-1.5">
              <select
                value={activeWatchlist?.id || ''}
                onChange={(e) => onSelectWatchlist(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1 text-[12px] font-medium rounded-[5px] border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#1E222D] text-[#131722] dark:text-white outline-none focus:border-[#2962FF]"
              >
                {watchlists.map((wl) => (
                  <option key={wl.id} value={wl.id}>
                    {wl.name} ({wl.symbols.length})
                  </option>
                ))}
              </select>

              {activeWatchlist && onRenameWatchlist && (
                <button
                  type="button"
                  onClick={() => {
                    setRenameValue(activeWatchlist.name);
                    setRenamingList((v) => !v);
                  }}
                  title="Rename watchlist"
                  className="p-1.5 rounded-[5px] text-[#787B86] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] hover:text-[#131722] dark:hover:text-white cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
              {activeWatchlist && watchlists.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteWatchlist(activeWatchlist.id)}
                  title="Delete watchlist"
                  className="p-1.5 rounded-[5px] text-[#787B86] hover:bg-[#F23645]/10 hover:text-[#F23645] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>

            {creatingList && (
              <form
                onSubmit={handleCreateList}
                className="p-2 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#1E222D] space-y-1.5"
              >
                <input
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="Watchlist name..."
                  className="w-full px-2 py-1 text-xs rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-[#131722] dark:text-white"
                />
                <input
                  value={newListCategory}
                  onChange={(e) => setNewListCategory(e.target.value)}
                  placeholder="Category (e.g. Momentum)"
                  className="w-full px-2 py-1 text-xs rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-[#131722] dark:text-white"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCreatingList(false)}
                    className="px-2 py-1 text-[11px] text-[#787B86]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-2.5 py-1 text-[11px] rounded bg-[#2962FF] text-white"
                  >
                    Create
                  </button>
                </div>
              </form>
            )}

            {renamingList && activeWatchlist && (
              <form
                onSubmit={handleRenameSubmit}
                className="flex items-center gap-1.5"
              >
                <input
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  placeholder="Rename watchlist..."
                  className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-[#2962FF] bg-white dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-2 py-1 text-[11px] rounded bg-[#2962FF] text-white"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingList(false)}
                  className="px-1.5 py-1 text-[11px] text-[#787B86]"
                >
                  Cancel
                </button>
              </form>
            )}
          </div>

          {/* TradingView 4-Column Header Bar: Symbol | Last | Chg | Chg% */}
          <div className="px-2.5 py-1.5 border-b border-[#EBEBEB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] grid grid-cols-[minmax(0,1fr)_64px_52px_50px] items-center gap-1 text-[11px] font-normal text-[#787B86] shrink-0">
            <button
              type="button"
              onClick={() => setSortBy((s) => (s === 'symbol' ? 'default' : 'symbol'))}
              className="text-left hover:text-[#131722] dark:hover:text-white transition-colors cursor-pointer"
            >
              Symbol
            </button>
            <span className="text-right">Last</span>
            <span className="text-right">Chg</span>
            <button
              type="button"
              onClick={() => setSortBy((s) => (s === 'chg_desc' ? 'chg_asc' : 'chg_desc'))}
              className="text-right hover:text-[#131722] dark:hover:text-white transition-colors cursor-pointer"
            >
              Chg%
            </button>
          </div>

          {/* Watchlist Symbols with TradingView Collapsible Category Headers & 30px Rows */}
          <div className="flex-1 overflow-y-auto">
            {groupedSymbols.map((group) => {
              const isSectionCollapsed = Boolean(collapsedSections[group.label]);
              return (
              <div key={group.label}>
                {groupedSymbols.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedSections((prev) => ({ ...prev, [group.label]: !prev[group.label] }))
                    }
                    className="w-full sticky top-0 z-10 px-2.5 py-1 text-[10.5px] font-medium tracking-wider uppercase text-[#787B86] bg-white/95 dark:bg-[#131722]/95 hover:bg-[#F0F3FA] dark:hover:bg-[#1E222D] flex items-center gap-1 cursor-pointer"
                  >
                    {isSectionCollapsed ? (
                      <ChevronRight className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                    <span>{group.label}</span>
                  </button>
                )}
                {!isSectionCollapsed && (
                <div>
                  {group.items.map((symName) => {
                    const meta = symbolMap.get(symName);
                    const selected = symName === activeSymbol;
                    const flagged = activeWatchlist?.flaggedSymbols.includes(symName) ?? false;
                    const q = quotes[symName];
                    const price = q?.price ?? currentPrices[symName];
                    const chgPct = q?.changePct;
                    const chgAbs =
                      typeof q?.change === 'number'
                        ? q.change
                        : price && typeof chgPct === 'number' && chgPct !== -100
                          ? price - price / (1 + chgPct / 100)
                          : undefined;
                    const symDecimals = getDecimals(symName, meta);
                    const isFx = symName.startsWith('FX_IDC:');
                    const priceParts = price ? splitPricePipette(price, symDecimals, isFx) : null;
                    const canDrag = sortBy === 'default' && Boolean(onReorderWatchlistSymbols);
                    const isDragOver = dragOverSymbol === symName && draggedSymbol !== symName;
                    const isPos = (chgPct ?? 0) >= 0;
                    const chgColor = isPos ? 'text-[#089981]' : 'text-[#F23645]';

                    return (
                      <div
                        key={symName}
                        draggable={canDrag}
                        onDragStart={(e) => {
                          if (!canDrag) return;
                          setDraggedSymbol(symName);
                          e.dataTransfer.effectAllowed = 'move';
                          try {
                            e.dataTransfer.setData('text/plain', symName);
                          } catch {
                            // ignore dataTransfer restriction
                          }
                        }}
                        onDragOver={(e) => {
                          if (!canDrag || !draggedSymbol) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverSymbol !== symName) setDragOverSymbol(symName);
                        }}
                        onDragLeave={() => {
                          if (dragOverSymbol === symName) setDragOverSymbol(null);
                        }}
                        onDrop={(e) => {
                          if (!canDrag) return;
                          e.preventDefault();
                          void handleDropSymbol(symName);
                        }}
                        onDragEnd={() => {
                          setDraggedSymbol(null);
                          setDragOverSymbol(null);
                        }}
                        onClick={() => onSelectSymbol(symName)}
                        className={`relative h-[30px] px-2.5 grid grid-cols-[minmax(0,1fr)_64px_52px_50px] items-center gap-1 group cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#2962FF]/10 dark:bg-[#2962FF]/15'
                            : 'hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]/70'
                        } ${draggedSymbol === symName ? 'opacity-45' : ''} ${
                          isDragOver ? 'border-t-2 border-t-[#2962FF]' : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <SymbolBadge symbol={symName} size="xs" />
                          <span className="text-[12.5px] font-semibold text-[#131722] dark:text-[#D1D4DC] truncate">
                            {meta?.name || symName.split(':')[1] || symName}
                          </span>
                          {flagged && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" title="Flagged" />
                          )}
                        </div>

                        <div className="text-right text-[12px] tabular-nums text-[#131722] dark:text-[#D1D4DC] truncate">
                          {priceParts ? (
                            <>
                              {priceParts.main}
                              {priceParts.pipette && (
                                <span className="text-[10.5px] opacity-75">{priceParts.pipette}</span>
                              )}
                            </>
                          ) : (
                            <span className="text-[#787B86]">—</span>
                          )}
                        </div>

                        <div className={`text-right text-[12px] tabular-nums truncate ${chgColor}`}>
                          {typeof chgAbs === 'number' && Number.isFinite(chgAbs)
                            ? `${chgAbs < 0 ? '−' : ''}${Math.abs(chgAbs).toFixed(Math.min(symDecimals, symDecimals >= 4 ? 4 : 2))}`
                            : '—'}
                        </div>

                        <div className={`text-right text-[12px] tabular-nums truncate ${chgColor}`}>
                          {typeof chgPct === 'number'
                            ? `${chgPct < 0 ? '−' : ''}${Math.abs(chgPct).toFixed(2)}%`
                            : '—'}
                        </div>

                        {/* Hover Actions Overlay (Flag & Remove) */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-1 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center gap-0.5 bg-white/95 dark:bg-[#1E222D]/95 px-1 py-0.5 rounded shadow-sm border border-[#E0E3EB] dark:border-[#2A2E39]"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              activeWatchlist && onToggleFlagSymbol(activeWatchlist.id, symName)
                            }
                            title={flagged ? 'Unflag symbol' : 'Flag symbol'}
                            className={`p-0.5 rounded ${flagged ? 'text-[#F59E0B]' : 'text-[#787B86] hover:text-[#F59E0B]'}`}
                          >
                            <Flag className="w-3 h-3" />
                          </button>
                          {activeWatchlist && activeWatchlist.symbols.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                onRemoveSymbolFromWatchlist(activeWatchlist.id, symName)
                              }
                              title="Remove from watchlist"
                              className="p-0.5 rounded text-[#787B86] hover:text-[#F23645]"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
              );
            })}
          </div>

          {/* TradingView Bottom Symbol Details Card (matching live TradingView Details split pane) */}
          <div className="shrink-0 border-t-[4px] border-[#EBEBEB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] p-3 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <SymbolBadge symbol={activeSymbol} size="lg" />
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-[#131722] dark:text-white truncate leading-tight">
                    {activeMeta?.name || activeSymbol.split(':')[1] || activeSymbol}
                  </div>
                  <div className="text-[11.5px] text-[#787B86] truncate">
                    {activeMeta?.description || activeSymbol}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('order')}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[#E0E3EB] dark:border-[#363A45] text-[#131722] dark:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] shrink-0 transition-colors cursor-pointer"
              >
                Trade
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[10.5px]">
              <span className="px-1.5 py-0.5 rounded bg-[#F0F3FA] dark:bg-[#1E222D] text-[#434651] dark:text-[#B2B5BE] font-medium">
                {activeMeta?.exchange || activeSymbol.split(':')[0]}
              </span>
              {(() => {
                const mh = sessionStatus?.marketHours?.[activeMeta?.market || 'forex'];
                const isOpen = !mh || mh.state === 'OPEN';
                return (
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-medium ${
                      isOpen
                        ? 'bg-[#089981]/12 text-[#089981]'
                        : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isOpen ? 'bg-[#089981]' : 'bg-amber-500'}`} />
                    {isOpen ? 'Open' : mh?.state === 'CLOSED' ? 'Closed' : mh?.state}
                  </span>
                );
              })()}
            </div>

            {(() => {
              const dec = getDecimals(activeSymbol, activeMeta);
              const isFx = activeSymbol.startsWith('FX_IDC:');
              const parts = currentPrice > 0 ? splitPricePipette(currentPrice, dec, isFx) : null;
              const q = quotes[activeSymbol];
              const pct = q?.changePct;
              const abs =
                typeof q?.change === 'number'
                  ? q.change
                  : currentPrice > 0 && typeof pct === 'number' && pct !== -100
                    ? currentPrice - currentPrice / (1 + pct / 100)
                    : undefined;
              const isPos = (pct ?? 0) >= 0;
              return (
                <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5 tabular-nums">
                  <span className="text-[22px] font-bold tracking-tight text-[#131722] dark:text-white leading-none">
                    {parts ? (
                      <>
                        {parts.main}
                        {parts.pipette && <sup className="text-[13px] font-semibold ml-0.5">{parts.pipette}</sup>}
                      </>
                    ) : (
                      '—'
                    )}
                  </span>
                  <span className="text-[11px] font-medium text-[#787B86]">
                    {isFx || activeSymbol.startsWith('METALS:') ? activeSymbol.slice(-3) : 'USD'}
                  </span>
                  {typeof pct === 'number' && (
                    <span className={`text-[13px] font-medium ${isPos ? 'text-[#089981]' : 'text-[#F23645]'}`}>
                      {typeof abs === 'number' ? `${abs < 0 ? '−' : '+'}${Math.abs(abs).toFixed(Math.min(dec, 5))} ` : ''}
                      {pct < 0 ? '−' : '+'}
                      {Math.abs(pct).toFixed(2)}%
                    </span>
                  )}
                </div>
              );
            })()}

            {marketAnalysis && (
              <div className="space-y-2 pt-2 border-t border-[#EBEBEB] dark:border-[#2A2E39]">
                {/* Range Position Slider Bar */}
                <div className="space-y-1 text-[10.5px] tabular-nums">
                  <div className="flex items-center justify-between text-[#787B86]">
                    <span>Range Low: {marketAnalysis.periodLow}</span>
                    <span>High: {marketAnalysis.periodHigh}</span>
                  </div>
                  <div className="relative h-1.5 rounded-full bg-[#EBEBEB] dark:bg-[#2A2E39] overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-[#2962FF]"
                      style={{ width: `${Math.max(4, Math.min(100, marketAnalysis.rangePositionPct))}%` }}
                    />
                  </div>
                </div>

                {/* Key Technicals Row */}
                <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
                  <div className="rounded bg-[#F8FAFD] dark:bg-[#1E222D] px-2 py-1">
                    <div className="text-[#787B86] text-[9.5px] uppercase">Signal</div>
                    <div
                      className={`font-semibold truncate ${
                        marketAnalysis.trend === 'Uptrend'
                          ? 'text-[#089981]'
                          : marketAnalysis.trend === 'Downtrend'
                            ? 'text-[#F23645]'
                            : 'text-[#787B86]'
                      }`}
                    >
                      {marketAnalysis.trend === 'Uptrend'
                        ? 'Buy'
                        : marketAnalysis.trend === 'Downtrend'
                          ? 'Sell'
                          : 'Neutral'}
                    </div>
                  </div>
                  <div className="rounded bg-[#F8FAFD] dark:bg-[#1E222D] px-2 py-1">
                    <div className="text-[#787B86] text-[9.5px] uppercase">RSI (14)</div>
                    <div className="text-[#131722] dark:text-[#D1D4DC] font-semibold">
                      {marketAnalysis.rsi14.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded bg-[#F8FAFD] dark:bg-[#1E222D] px-2 py-1">
                    <div className="text-[#787B86] text-[9.5px] uppercase">ATR %</div>
                    <div className="text-[#131722] dark:text-[#D1D4DC] font-semibold">
                      {marketAnalysis.atrPct.toFixed(2)}%
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SubTab 2: Price & Technical Alerts */}
      {subTab === 'alerts' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <form
            onSubmit={handleAlertSubmit}
            className="p-3 border-b border-slate-200 dark:border-[#2A2E39] space-y-2 text-xs"
          >
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[#2962FF]" />
              New Alert · {activeSymbol}
            </div>
            <select
              value={alertCondition}
              onChange={(e) => setAlertCondition(e.target.value as PriceAlert['condition'])}
              className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white"
            >
              <option value="crossing_up">Price Crossing Up</option>
              <option value="crossing_down">Price Crossing Down</option>
              <option value="rsi_overbought">RSI(14) Overbought (&gt;=)</option>
              <option value="rsi_oversold">RSI(14) Oversold (&lt;=)</option>
            </select>
            <input
              type="number"
              step="any"
              value={alertValue}
              onChange={(e) => setAlertValue(e.target.value)}
              placeholder={
                alertCondition.startsWith('rsi')
                  ? alertCondition === 'rsi_overbought'
                    ? 'Target RSI (70)'
                    : 'Target RSI (30)'
                  : `Target price (${currentPrice || '145.00'})`
              }
              className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white font-mono tabular-nums"
            />
            <input
              value={alertNote}
              onChange={(e) => setAlertNote(e.target.value)}
              placeholder="Alert note (optional)..."
              className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="w-full py-1.5 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white font-medium"
            >
              Create Alert
            </button>
          </form>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#2A2E39]">
            {alerts.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 dark:text-[#787B86]">
                No alerts configured. Alerts evaluate against live bars in your workspace.
              </div>
            ) : (
              alerts.map((a) => (
                <div key={a.id} className="p-2.5 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {a.symbol}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded ${
                        a.status === 'TRIGGERED'
                          ? 'bg-[#089981]/15 text-[#089981]'
                          : a.status === 'ACTIVE'
                            ? 'bg-[#2962FF]/15 text-[#2962FF]'
                            : 'bg-slate-200 dark:bg-[#2A2E39] text-slate-500'
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-[#B2B5BE]">
                    {a.condition.replace('_', ' ')} @ {a.targetValue}
                  </div>
                  {a.note && (
                    <div className="text-[11px] text-slate-500 dark:text-[#787B86] truncate">
                      {a.note}
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    {a.status !== 'TRIGGERED' && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleAlertStatus(a.id, a.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE')
                        }
                        className="p-1 text-slate-500 hover:text-[#2962FF]"
                      >
                        {a.status === 'ACTIVE' ? (
                          <Pause className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteAlert(a.id)}
                      className="p-1 text-slate-500 hover:text-[#F23645]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SubTab 3: TradingView Paper / Replay Order Ticket */}
      {subTab === 'order' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
          {replayActive && (
            <div className="px-2.5 py-2 rounded-md border border-[#2962FF]/35 bg-[#2962FF]/10 text-[11px] flex items-center justify-between gap-2">
              <span className="font-semibold text-[#2962FF]">Replay Simulation Active</span>
              <span className="font-mono tabular-nums text-[#131722] dark:text-white">
                Bal: ${activeEquity.toFixed(2)}
              </span>
            </div>
          )}

          {aiOrderPreview && (
            <div className="px-2.5 py-2 rounded-md border border-[#2962FF] bg-[#2962FF]/15 text-[11px] font-medium text-[#2962FF]">
              AI Replay Control: {aiOrderPreview.actionLabel}
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="font-mono font-semibold text-slate-900 dark:text-white">
              {activeSymbol}
            </span>
            <span className="font-mono tabular-nums text-slate-600 dark:text-[#B2B5BE]">
              {replayActive ? 'Replay' : 'Last'}: {currentPrice ? currentPrice.toFixed(decimals) : '—'}
            </span>
          </div>

          {replayActive && openReplayTrade && onCloseReplayTrade && (
            <div className="p-2.5 rounded-md border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className={openReplayTrade.side === 'LONG' ? 'text-[#089981] font-semibold' : 'text-[#F23645] font-semibold'}>
                  OPEN {openReplayTrade.side} @ {openReplayTrade.entryPrice}
                </span>
                <span className="text-[#787B86]">SL {openReplayTrade.stopLoss}</span>
              </div>
              <button
                type="button"
                onClick={onCloseReplayTrade}
                className="w-full py-1.5 rounded bg-[#131722] dark:bg-white text-white dark:text-[#131722] font-medium"
              >
                Close Open Replay Position
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setOrderSide('LONG')}
              className={`py-2 rounded font-semibold transition-all ${
                orderSide === 'LONG'
                  ? `bg-[#089981] text-white ${aiOrderPreview?.focusedControl === 'buy_btn' ? 'ring-2 ring-[#2962FF] ring-offset-1 shadow-md scale-[1.02]' : ''}`
                  : 'border border-slate-300 dark:border-[#2A2E39] text-slate-600 dark:text-[#B2B5BE]'
              }`}
            >
              BUY / LONG
            </button>
            <button
              type="button"
              onClick={() => setOrderSide('SHORT')}
              className={`py-2 rounded font-semibold transition-all ${
                orderSide === 'SHORT'
                  ? `bg-[#F23645] text-white ${aiOrderPreview?.focusedControl === 'sell_btn' ? 'ring-2 ring-[#2962FF] ring-offset-1 shadow-md scale-[1.02]' : ''}`
                  : 'border border-slate-300 dark:border-[#2A2E39] text-slate-600 dark:text-[#B2B5BE]'
              }`}
            >
              SELL / SHORT
            </button>
          </div>

          {/* Order Type Selector: Market / Limit / Stop (TradingView Order Panel) */}
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#F0F3FA] dark:bg-[#1E222D] border border-[#E0E3EB] dark:border-[#2A2E39]">
            {(['MARKET', 'LIMIT', 'STOP'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setOrderType(t);
                  setCustomEntry('');
                  setOrderError(null);
                }}
                className={`py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                  orderType === t
                    ? 'bg-white dark:bg-[#131722] text-[#2962FF] shadow-xs'
                    : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white'
                }`}
              >
                {t === 'MARKET' ? 'Market' : t === 'LIMIT' ? 'Limit' : 'Stop'}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {orderType !== 'MARKET' && (
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-[#787B86]">
                  {orderType === 'LIMIT' ? 'Limit Trigger Price' : 'Stop Trigger Price'} (Suggested{' '}
                  {orderType === 'LIMIT' ? suggestedLimitEntry : suggestedStopEntry})
                </span>
                <input
                  type="number"
                  step="any"
                  value={customEntry}
                  onChange={(e) => setCustomEntry(e.target.value)}
                  placeholder={String(orderType === 'LIMIT' ? suggestedLimitEntry : suggestedStopEntry)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] font-mono tabular-nums text-[#2962FF]"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#787B86]">
                Risk per Trade (% of ${activeEquity.toLocaleString(undefined, { maximumFractionDigits: 2 })} {replayActive ? 'Replay' : 'Practice'} Equity)
              </span>
              <input
                type="number"
                step="0.25"
                min={0.1}
                max={20}
                value={orderRiskPct}
                onChange={(e) => setOrderRiskPct(Number(e.target.value) || 1)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#787B86]">
                Stop Loss (Suggested {suggestedSl})
              </span>
              <input
                type="number"
                step="any"
                value={customSl}
                onChange={(e) => setCustomSl(e.target.value)}
                placeholder={String(suggestedSl)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] font-mono tabular-nums text-[#F23645]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-[#787B86]">
                Take Profit (Suggested {suggestedTp})
              </span>
              <input
                type="number"
                step="any"
                value={customTp}
                onChange={(e) => setCustomTp(e.target.value)}
                placeholder={String(suggestedTp)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] font-mono tabular-nums text-[#089981]"
              />
            </label>

            {/* Live Risk / Reward / Qty Preview */}
            {effectiveEntry > 0 && (() => {
              const slVal = Number(customSl || suggestedSl);
              const tpVal = Number(customTp || suggestedTp);
              const riskAmt = activeEquity * (orderRiskPct / 100);
              const stopDist = Math.max(1e-6, Math.abs(effectiveEntry - slVal));
              const rewardDist = Math.max(0, Math.abs(tpVal - effectiveEntry));
              const qtyEst = riskAmt / stopDist;
              const rrEst = stopDist > 0 ? rewardDist / stopDist : 0;
              const rewardAmt = qtyEst * rewardDist;
              return (
                <div className="grid grid-cols-3 gap-1.5 rounded bg-[#F8FAFD] dark:bg-[#1E222D] border border-[#E0E3EB] dark:border-[#2A2E39] px-2 py-1.5 font-mono text-[10.5px] tabular-nums">
                  <div>
                    <div className="text-[9.5px] text-[#787B86]">QTY</div>
                    <div className="font-semibold text-[#131722] dark:text-white">
                      {qtyEst >= 100 ? Math.round(qtyEst).toLocaleString() : qtyEst.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9.5px] text-[#787B86]">RISK / REW</div>
                    <div className="font-semibold">
                      <span className="text-[#F23645]">-${riskAmt.toFixed(0)}</span>/
                      <span className="text-[#089981]">+${rewardAmt.toFixed(0)}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[9.5px] text-[#787B86]">R:R</div>
                    <div className="font-semibold text-[#2962FF]">1:{rrEst.toFixed(2)}</div>
                  </div>
                </div>
              );
            })()}
          </div>

          {orderError && (
            <div className="p-2 rounded bg-[#F23645]/10 border border-[#F23645]/30 text-[11px] text-[#F23645]">
              {orderError}
            </div>
          )}

          <button
            type="button"
            disabled={
              orderSubmitting ||
              currentPrice <= 0 ||
              (replayActive && orderType === 'MARKET' && Boolean(openReplayTrade))
            }
            onClick={handleOrderSubmit}
            className={`w-full py-2 rounded font-semibold text-white transition-all disabled:opacity-50 cursor-pointer ${
              orderSide === 'LONG'
                ? 'bg-[#089981] hover:bg-[#07806c]'
                : 'bg-[#F23645] hover:bg-[#dc2a39]'
            } ${aiOrderPreview?.focusedControl === 'submit_order_btn' ? 'ring-2 ring-[#2962FF] ring-offset-1 shadow-md scale-[1.01]' : ''}`}
          >
            {orderSubmitting
              ? 'Submitting...'
              : replayActive
                ? orderType === 'MARKET' && openReplayTrade
                  ? 'Close Current Trade First'
                  : `Place Replay ${orderSide === 'LONG' ? 'BUY' : 'SELL'} ${orderType}`
                : `Place ${orderSide === 'LONG' ? 'BUY' : 'SELL'} ${orderType} Order`}
          </button>

          {/* Active Pending Limit / Stop Orders on this Symbol */}
          {activeModePendingOrders.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#787B86]">
                Pending Orders ({activeModePendingOrders.length})
              </div>
              {activeModePendingOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-2 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#1E222D] flex items-center justify-between gap-2 font-mono text-[11px]"
                >
                  <div className="min-w-0">
                    <div className={ord.side === 'LONG' ? 'text-[#2962FF] font-semibold' : 'text-[#F23645] font-semibold'}>
                      {ord.side === 'LONG' ? 'BUY' : 'SELL'} {ord.orderType} @ {ord.entryPrice.toFixed(decimals)}
                    </div>
                    <div className="text-[10px] text-[#787B86] truncate">
                      Qty {ord.quantity} · SL {ord.stopLoss > 0 ? ord.stopLoss.toFixed(decimals) : '—'} · TP {ord.takeProfit > 0 ? ord.takeProfit.toFixed(decimals) : '—'}
                    </div>
                  </div>
                  {onCancelPendingOrder && (
                    <button
                      type="button"
                      onClick={() => onCancelPendingOrder(ord.id)}
                      title="Cancel order"
                      className="p-1 rounded text-[#787B86] hover:text-white hover:bg-[#F23645] transition-colors shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="p-2.5 rounded border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] space-y-1 text-[11px] text-slate-600 dark:text-[#B2B5BE]">
            <div className="flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
              <ShieldCheck className="w-3.5 h-3.5 text-[#2962FF]" />
              Risk Guardrails Active
            </div>
            <div className="font-mono tabular-nums">
              Daily Cap: {tradesTodayCount}/{settings.maxTradesPerDay} · Session Gate:{' '}
              {settings.enforceSessionSchedule ? 'ON' : 'OFF'}
            </div>
            <p className="text-[10px] leading-relaxed text-slate-500 dark:text-[#787B86]">
              Simulated execution uses your chosen fictional balance (${activeEquity.toLocaleString(undefined, { maximumFractionDigits: 2 })}) so you can sharpen your strategy risk-free.
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}
