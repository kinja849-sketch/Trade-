import {
  Check,
  ChevronDown,
  ChevronUp,
  Globe2,
  Link2,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BrokerBadge } from './BrokerBadge';
import { SymbolBadge } from './SymbolBadge';
import {
  TRADINGVIEW_BROKER_CATALOG,
  getAssetInstrumentClass,
  getBrokersForInstrument,
  type BrokerInstrumentMatch,
} from '../lib/brokerCatalog';
import type {
  BrokerProfile,
  BrokerProviderId,
  BrokerRegion,
  MarketCategory,
  TradingViewSymbolMeta,
} from '../types/trading';

interface SymbolSearchModalProps {
  isOpen: boolean;
  symbols: TradingViewSymbolMeta[];
  allowedMarkets?: MarketCategory[];
  activeSymbol: string;
  activeWatchlistName?: string;
  watchlistSymbols: string[];
  brokers?: BrokerProfile[];
  userRegion?: BrokerRegion;
  userRegionLabel?: string;
  onClose: () => void;
  onSelectSymbol: (symbol: string, brokerId?: BrokerProviderId) => void;
  onConnectBrokerForSymbol?: (symbol: string, brokerId: BrokerProviderId) => void;
  onAddToWatchlist: (symbol: string) => void;
  onRemoveFromWatchlist?: (symbol: string) => void;
  onRegisterDiscoveredSymbols?: (discovered: TradingViewSymbolMeta[]) => void;
}

type SearchFilter =
  | 'all'
  | 'forex'
  | 'stock'
  | 'etf'
  | 'futures'
  | 'crypto'
  | 'metals'
  | 'index'
  | 'options';

interface GroupedInstrument {
  canonicalKey: string;
  primary: TradingViewSymbolMeta;
  brokerMatches: BrokerInstrumentMatch[];
}

export function SymbolSearchModal({
  isOpen,
  symbols,
  allowedMarkets,
  activeSymbol,
  activeWatchlistName,
  watchlistSymbols,
  brokers,
  userRegion = 'GLOBAL',
  userRegionLabel = 'Global',
  onClose,
  onSelectSymbol,
  onConnectBrokerForSymbol,
  onAddToWatchlist,
  onRemoveFromWatchlist,
  onRegisterDiscoveredSymbols,
}: SymbolSearchModalProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<SearchFilter>('all');
  const [exchangeFilter, setExchangeFilter] = useState<string>('ALL');
  const [regionOnly, setRegionOnly] = useState<boolean>(false);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [remoteResults, setRemoteResults] = useState<TradingViewSymbolMeta[]>([]);
  const [searching, setSearching] = useState(false);

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    for (const s of symbols) {
      if (s.exchange) set.add(s.exchange.toUpperCase());
    }
    for (const s of remoteResults) {
      if (s.exchange) set.add(s.exchange.toUpperCase());
    }
    for (const b of TRADINGVIEW_BROKER_CATALOG) {
      if (b.id !== 'paper' && b.exchangeCode) set.add(b.exchangeCode.toUpperCase());
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [symbols, remoteResults]);

  useEffect(() => {
    if (!isOpen) return;
    const q = query.trim();
    if (q.length < 2) {
      setRemoteResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      const typeParam = typeFilter === 'all' ? '' : `&type=${encodeURIComponent(typeFilter)}`;
      const exchParam = exchangeFilter === 'ALL' ? '' : `&exchange=${encodeURIComponent(exchangeFilter)}`;
      fetch(`/api/datafeed/search?query=${encodeURIComponent(q)}${typeParam}${exchParam}&limit=35`)
        .then((r) => r.json())
        .then((rows) => {
          if (cancelled || !Array.isArray(rows)) return;
          const mapped: TradingViewSymbolMeta[] = rows.map(
            (row: {
              symbol: string;
              ticker?: string;
              description?: string;
              exchange?: string;
              market?: MarketCategory;
              type?: TradingViewSymbolMeta['type'];
              pricescale?: number;
              minmov?: number;
            }) => ({
              symbol: row.symbol,
              ticker: row.ticker || row.symbol,
              name: row.symbol.split(':')[1] || row.symbol,
              description: row.description || row.symbol,
              exchange: row.exchange || 'MARKET',
              market: row.market || 'stocks',
              type: row.type || 'stock',
              session: row.market === 'crypto' ? '24x7' : '0930-1600',
              timezone: row.market === 'crypto' ? 'Etc/UTC' : 'America/New_York',
              pricescale:
                typeof row.pricescale === 'number' && row.pricescale > 0
                  ? row.pricescale
                  : row.market === 'forex'
                    ? /JPY/i.test(row.symbol)
                      ? 1000
                      : 100000
                    : 100,
              minmov: typeof row.minmov === 'number' && row.minmov > 0 ? row.minmov : 1,
              supported_resolutions: ['15', '60', '240', '1D'],
              has_intraday: true,
              data_status: 'streaming',
              basePrice: 0,
            }),
          );
          setRemoteResults(mapped);
          if (onRegisterDiscoveredSymbols && mapped.length > 0) {
            onRegisterDiscoveredSymbols(mapped);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, query, typeFilter, exchangeFilter, onRegisterDiscoveredSymbols]);

  // Build deduplicated grouped instruments with TradingView-style expandable affiliated brokers
  const groupedInstruments = useMemo<GroupedInstrument[]>(() => {
    const q = query.trim().toUpperCase();
    const marketAllowed = (m: MarketCategory) =>
      !allowedMarkets || allowedMarkets.length === 0 || allowedMarkets.includes(m);

    const combined: TradingViewSymbolMeta[] = [];
    const seenSym = new Set<string>();
    for (const s of [...symbols, ...remoteResults]) {
      if (!seenSym.has(s.symbol)) {
        seenSym.add(s.symbol);
        combined.push(s);
      }
    }

    // Group by normalized canonical ticker (e.g. EURUSD across FX_IDC, OANDA, FOREXCOM -> one group)
    const groupMap = new Map<string, TradingViewSymbolMeta[]>();
    for (const item of combined) {
      if (!marketAllowed(item.market)) continue;
      const instClass = getAssetInstrumentClass(item);
      if (typeFilter !== 'all' && instClass !== typeFilter) continue;

      const normTicker = item.name.toUpperCase().replace(/USDT$/i, 'USD');
      const key = `${instClass}:${normTicker}`;
      const list = groupMap.get(key) ?? [];
      list.push(item);
      groupMap.set(key, list);
    }

    const groups: GroupedInstrument[] = [];
    for (const [canonicalKey, items] of groupMap.entries()) {
      // Pick the canonical primary feed (prefer FX_IDC / NASDAQ / NYSE / AMEX / CME_MINI / CRYPTO / METALS / OPRA)
      const preferredOrder = ['FX_IDC', 'NASDAQ', 'NYSE', 'AMEX', 'SP', 'CME_MINI', 'COMEX', 'NYMEX', 'METALS', 'CRYPTO', 'OPRA', 'BINANCE', 'COINBASE'];
      const sorted = items.slice().sort((a, b) => {
        const ai = preferredOrder.indexOf(a.exchange.toUpperCase());
        const bi = preferredOrder.indexOf(b.exchange.toUpperCase());
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      });
      const primary = sorted[0];

      // Resolve all TradingView affiliated brokers supporting this instrument
      const allMatches = getBrokersForInstrument(primary, userRegion, brokers, {
        includeOtherRegions: !regionOnly,
        includePaper: false,
      });

      const filteredBrokers =
        exchangeFilter === 'ALL'
          ? allMatches
          : allMatches.filter((m) => m.broker.exchangeCode.toUpperCase() === exchangeFilter);

      const matchesSource =
        exchangeFilter === 'ALL' ||
        items.some((it) => it.exchange.toUpperCase() === exchangeFilter) ||
        filteredBrokers.length > 0;
      if (!matchesSource) continue;

      const matchesQuery =
        !q ||
        primary.name.toUpperCase().includes(q) ||
        primary.symbol.toUpperCase().includes(q) ||
        primary.description.toUpperCase().includes(q) ||
        items.some((it) => it.exchange.toUpperCase().includes(q) || it.symbol.toUpperCase().includes(q)) ||
        filteredBrokers.some(
          (m) =>
            m.broker.name.toUpperCase().includes(q) ||
            m.broker.shortName.toUpperCase().includes(q) ||
            m.broker.exchangeCode.toUpperCase().includes(q),
        );
      if (!matchesQuery) continue;

      // If user filtered to a specific source/broker, promote that source as the displayed primary if present
      const exactSourceItem =
        exchangeFilter !== 'ALL'
          ? items.find((it) => it.exchange.toUpperCase() === exchangeFilter)
          : undefined;

      groups.push({
        canonicalKey,
        primary: exactSourceItem ?? primary,
        brokerMatches: filteredBrokers,
      });
    }

    // Rank exact ticker match first when user searches (e.g. typing "EURUSD" puts EURUSD at top)
    if (q) {
      groups.sort((a, b) => {
        const aExact = a.primary.name.toUpperCase() === q ? 2 : a.primary.name.toUpperCase().startsWith(q) ? 1 : 0;
        const bExact = b.primary.name.toUpperCase() === q ? 2 : b.primary.name.toUpperCase().startsWith(q) ? 1 : 0;
        return bExact - aExact;
      });
    }

    return groups;
  }, [symbols, remoteResults, query, typeFilter, exchangeFilter, regionOnly, allowedMarkets, userRegion, brokers]);

  // Auto-expand the top matching instrument's broker drawer when typing a ticker (exact TradingView UX!)
  useEffect(() => {
    const q = query.trim();
    if (q.length >= 2 && groupedInstruments.length > 0) {
      const topKey = groupedInstruments[0].canonicalKey;
      setExpandedKeys((prev) => (prev[topKey] === undefined ? { ...prev, [topKey]: true } : prev));
    }
  }, [query, groupedInstruments]);

  if (!isOpen) return null;

  const tabs: Array<{ id: SearchFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'forex', label: 'Forex' },
    { id: 'stock', label: 'Stocks' },
    { id: 'etf', label: 'ETFs' },
    { id: 'futures', label: 'Futures' },
    { id: 'crypto', label: 'Crypto' },
    { id: 'metals', label: 'Metals' },
    { id: 'index', label: 'Indices' },
    { id: 'options', label: 'Options' },
  ];

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-start justify-center pt-10 sm:pt-14 px-3 sm:px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white dark:bg-[#1E222D] border border-[#E0E3EB] dark:border-[#2A2E39] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[84vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[#E0E3EB] dark:border-[#2A2E39] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold text-[#131722] dark:text-white shrink-0">
              Symbol Search
            </span>
            {activeWatchlistName && (
              <span className="text-[11px] font-medium text-[#787B86] truncate">
                · List: <span className="text-[#2962FF]">{activeWatchlistName}</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close symbol search"
            className="p-1 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="px-4 py-2.5 border-b border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] flex items-center gap-2.5">
          {searching ? (
            <Loader2 className="w-4 h-4 text-[#2962FF] animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-[#787B86] shrink-0" />
          )}
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Forex, Stocks, ETFs, Futures, Crypto, Options, or Broker (e.g. EURUSD, NVDA, SPY, ES1!, BTCUSD)..."
            className="w-full bg-transparent text-sm text-[#131722] dark:text-white placeholder:text-[#787B86] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs text-[#787B86] hover:text-[#131722] dark:hover:text-white px-1.5 py-0.5 rounded shrink-0 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Category Pills + Source & Region Filters */}
        <div className="px-4 py-2 border-b border-[#E0E3EB] dark:border-[#2A2E39] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-full whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  typeFilter === t.id
                    ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                    : 'text-[#434651] dark:text-[#B2B5BE] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <select
              aria-label="Filter by Exchange or Data Source"
              value={exchangeFilter}
              onChange={(e) => setExchangeFilter(e.target.value)}
              className="px-2.5 py-1 text-[11px] font-medium rounded-full border border-[#D1D4DC] dark:border-[#363A45] bg-white dark:bg-[#131722] text-[#131722] dark:text-[#D1D4DC] cursor-pointer"
            >
              <option value="ALL">All sources ({availableSources.length - 1})</option>
              {availableSources
                .filter((ex) => ex !== 'ALL')
                .map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
            </select>

            <button
              type="button"
              onClick={() => setRegionOnly((v) => !v)}
              title={`Filter brokers available in ${userRegionLabel}`}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-full border flex items-center gap-1 transition-colors cursor-pointer ${
                regionOnly
                  ? 'border-[#2962FF] bg-[#2962FF]/12 text-[#2962FF]'
                  : 'border-[#D1D4DC] dark:border-[#363A45] text-[#434651] dark:text-[#B2B5BE] hover:text-[#131722] dark:hover:text-white'
              }`}
            >
              <Globe2 className="w-3 h-3" />
              <span>{regionOnly ? `${userRegionLabel} Only` : `Region: ${userRegionLabel}`}</span>
            </button>
          </div>
        </div>

        {/* Grouped Results List with Expandable TradingView Broker Drawers */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#F0F3FA] dark:divide-[#2A2E39]/80">
          {groupedInstruments.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#787B86]">
              {searching
                ? `Searching live exchanges for "${query}"...`
                : `No matching instruments or brokers found for "${query}".`}
            </div>
          ) : (
            groupedInstruments.map((group) => {
              const s = group.primary;
              const isSelected = s.symbol === activeSymbol;
              const inList = watchlistSymbols.includes(s.symbol);
              const isExpanded = Boolean(expandedKeys[group.canonicalKey]);
              const brokerCount = group.brokerMatches.length;

              return (
                <div key={group.canonicalKey} className="bg-white dark:bg-[#1E222D]">
                  {/* Primary Grouped Instrument Row */}
                  <div
                    className={`px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 sm:gap-3 transition-colors ${
                      isSelected
                        ? 'bg-[#2962FF]/10'
                        : isExpanded
                          ? 'bg-[#F8FAFD] dark:bg-[#262B38]/80'
                          : 'hover:bg-[#F8FAFD] dark:hover:bg-[#262B38]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSymbol(s.symbol);
                        onClose();
                      }}
                      className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer"
                    >
                      <SymbolBadge symbol={s.symbol} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[13px] text-[#131722] dark:text-white tracking-tight">
                            {s.name}
                          </span>
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.2 rounded bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#787B86]">
                            {getAssetInstrumentClass(s)}
                          </span>
                        </div>
                        <div className="text-[11px] uppercase text-[#787B86] dark:text-[#9598A1] truncate">
                          {s.description}
                        </div>
                      </div>
                    </button>

                    {/* Right Side: Primary Exchange + Expandable "+N ^" Affiliated Brokers Pill + Watchlist Toggle */}
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden sm:inline text-[11px] font-mono uppercase text-[#787B86] dark:text-[#B2B5BE]">
                        {s.exchange}
                      </span>

                      {brokerCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(group.canonicalKey)}
                          title={
                            isExpanded
                              ? 'Hide affiliated brokers'
                              : `Show ${brokerCount} affiliated brokers supporting ${s.name}`
                          }
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-0.5 transition-colors cursor-pointer ${
                            isExpanded
                              ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                              : 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#131722] dark:text-white hover:bg-[#E0E3EB] dark:hover:bg-[#363A45]'
                          }`}
                        >
                          <span>+{brokerCount}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (inList && onRemoveFromWatchlist) onRemoveFromWatchlist(s.symbol);
                          else if (!inList) onAddToWatchlist(s.symbol);
                        }}
                        title={
                          inList
                            ? `Remove from ${activeWatchlistName || 'watchlist'}`
                            : `Add to ${activeWatchlistName || 'watchlist'}`
                        }
                        className={`p-1.5 rounded border transition-colors cursor-pointer ${
                          inList
                            ? 'border-[#089981]/40 bg-[#089981]/10 text-[#089981] hover:border-[#F23645]/40 hover:bg-[#F23645]/10 hover:text-[#F23645]'
                            : 'border-[#E0E3EB] dark:border-[#363A45] text-[#787B86] hover:border-[#2962FF] hover:text-[#2962FF]'
                        }`}
                      >
                        {inList ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>

                  {/* Expanded TradingView-Style Affiliated Brokers Sub-List */}
                  {isExpanded && brokerCount > 0 && (
                    <div className="bg-[#FAFBFD] dark:bg-[#161923] border-t border-[#E0E3EB]/70 dark:border-[#2A2E39]/70 divide-y divide-[#F0F3FA] dark:divide-[#242836]">
                      {group.brokerMatches.map((match) => {
                        const b = match.broker;
                        const isRowActive = activeSymbol === match.brokerSymbol;
                        return (
                          <div
                            key={`${group.canonicalKey}-${b.id}`}
                            className={`pl-10 sm:pl-12 pr-3 sm:pr-4 py-2 flex items-center justify-between gap-2 transition-colors ${
                              isRowActive
                                ? 'bg-[#2962FF]/12'
                                : 'hover:bg-[#F0F3FA]/80 dark:hover:bg-[#222634]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onSelectSymbol(match.brokerSymbol, b.id);
                                onClose();
                              }}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-xs text-[#131722] dark:text-white">
                                  {s.name}
                                </span>
                                {b.connected && b.executionMode === 'rest_api' && (
                                  <span className="text-[9.5px] font-semibold px-1.5 py-0.2 rounded bg-[#089981]/15 text-[#089981]">
                                    CONNECTED
                                  </span>
                                )}
                                {b.executionMode === 'data_only' && (
                                  <span className="text-[9.5px] font-medium px-1.5 py-0.2 rounded bg-[#2962FF]/12 text-[#2962FF]">
                                    LIVE FEED
                                  </span>
                                )}
                                {!match.regionEligible && userRegion !== 'GLOBAL' && (
                                  <span className="text-[9.5px] font-medium px-1.5 py-0.2 rounded bg-amber-500/12 text-amber-600 dark:text-amber-400">
                                    Outside {userRegion}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#787B86] dark:text-[#9598A1] truncate">
                                {match.feedDescription}
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              {onConnectBrokerForSymbol && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onConnectBrokerForSymbol(match.brokerSymbol, b.id);
                                    onClose();
                                  }}
                                  title={
                                    b.connected
                                      ? `Trade ${s.name} via ${b.name}`
                                      : `Connect or trade ${s.name} via ${b.name}`
                                  }
                                  className={`px-2 py-0.5 text-[10.5px] font-semibold rounded border flex items-center gap-1 transition-colors cursor-pointer ${
                                    b.connected
                                      ? 'border-[#089981]/40 bg-[#089981]/10 text-[#089981] hover:bg-[#089981] hover:text-white'
                                      : 'border-[#2962FF]/40 bg-[#2962FF]/10 text-[#2962FF] hover:bg-[#2962FF] hover:text-white'
                                  }`}
                                >
                                  <Link2 className="w-2.5 h-2.5" />
                                  <span>{b.connected ? 'Trade' : 'Connect'}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  onSelectSymbol(match.brokerSymbol, b.id);
                                  onClose();
                                }}
                                className="flex items-center gap-1.5 cursor-pointer"
                              >
                                <span className="text-[11.5px] font-medium text-[#131722] dark:text-[#D1D4DC] whitespace-nowrap">
                                  {b.shortName}
                                </span>
                                <BrokerBadge broker={b} size="sm" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
