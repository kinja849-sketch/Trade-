import { ChevronDown, ExternalLink, Globe2, Link2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BrokerBadge } from './BrokerBadge';
import { getAssetInstrumentClass, getBrokersForInstrument } from '../lib/brokerCatalog';
import type {
  BrokerProfile,
  BrokerProviderId,
  BrokerRegion,
  MarketCategory,
} from '../types/trading';

interface AssetBrokersPopoverProps {
  symbol: string;
  symbolDescription?: string;
  market?: MarketCategory;
  instrumentType?: string;
  brokers?: BrokerProfile[];
  selectedBrokerId?: BrokerProviderId;
  userRegion?: BrokerRegion;
  userRegionLabel?: string;
  onSelectBrokerFeed?: (brokerSymbol: string, brokerId: BrokerProviderId) => void;
  onConnectBroker?: (brokerSymbol: string, brokerId: BrokerProviderId) => void;
  onOpenTradingPanel?: () => void;
}

export function AssetBrokersPopover({
  symbol,
  symbolDescription,
  market,
  instrumentType,
  brokers,
  selectedBrokerId = 'paper',
  userRegion = 'GLOBAL',
  userRegionLabel = 'Global',
  onSelectBrokerFeed,
  onConnectBroker,
  onOpenTradingPanel,
}: AssetBrokersPopoverProps) {
  const [open, setOpen] = useState(false);
  const [regionOnly, setRegionOnly] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const shortTicker = symbol.includes(':') ? symbol.split(':')[1] : symbol;
  const resolvedClass = useMemo(
    () =>
      getAssetInstrumentClass({
        symbol,
        name: shortTicker,
        market,
        type: instrumentType,
      }),
    [symbol, shortTicker, market, instrumentType],
  );

  const matches = useMemo(
    () =>
      getBrokersForInstrument(
        {
          symbol,
          name: shortTicker,
          description: symbolDescription || shortTicker,
          market: market || 'stocks',
          type: resolvedClass,
        },
        userRegion,
        brokers,
        {
          includeOtherRegions: !regionOnly,
          includePaper: true,
        },
      ),
    [symbol, shortTicker, symbolDescription, market, resolvedClass, userRegion, brokers, regionOnly],
  );

  // Exclude Paper Trading from the top overlapping icons preview so real affiliated brokers shine immediately
  const affiliatedMatches = useMemo(
    () => matches.filter((m) => m.broker.id !== 'paper'),
    [matches],
  );
  const topPreview = affiliatedMatches.slice(0, 3);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [open]);

  if (affiliatedMatches.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="pointer-events-auto relative inline-flex items-center"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={`View ${affiliatedMatches.length} affiliated brokers supporting ${shortTicker}`}
        className={`inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full border text-[10.5px] font-medium transition-colors cursor-pointer ${
          open
            ? 'border-[#2962FF] bg-[#2962FF]/12 text-[#2962FF]'
            : 'border-[#E0E3EB] dark:border-[#2A2E39] bg-white/90 dark:bg-[#1E222D]/90 text-[#131722] dark:text-[#D1D4DC] hover:border-[#2962FF]'
        }`}
      >
        <span className="inline-flex items-center -space-x-1">
          {topPreview.map((m) => (
            <BrokerBadge key={m.broker.id} broker={m.broker} size="xs" />
          ))}
        </span>
        <span className="whitespace-nowrap">
          {affiliatedMatches.length} Brokers
        </span>
        <ChevronDown className="w-3 h-3 text-[#787B86]" />
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1.5 w-[340px] sm:w-[390px] rounded-xl border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] shadow-2xl z-50 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#131722] dark:text-white truncate">
                  Trade {shortTicker}
                </span>
                <span className="text-[9.5px] font-mono uppercase px-1.5 py-0.2 rounded bg-[#2962FF]/12 text-[#2962FF]">
                  {resolvedClass}
                </span>
              </div>
              <div className="text-[10.5px] text-[#787B86] truncate">
                {affiliatedMatches.length} affiliated brokers supporting this instrument
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setRegionOnly((v) => !v)}
                className={`px-2 py-0.5 text-[10px] font-medium rounded-full border flex items-center gap-1 cursor-pointer ${
                  regionOnly
                    ? 'border-[#2962FF] bg-[#2962FF]/12 text-[#2962FF]'
                    : 'border-[#D1D4DC] dark:border-[#363A45] text-[#787B86] hover:text-[#131722] dark:hover:text-white'
                }`}
              >
                <Globe2 className="w-2.5 h-2.5" />
                <span>{regionOnly ? userRegionLabel : 'All Regions'}</span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[300px] overflow-y-auto divide-y divide-[#F0F3FA] dark:divide-[#2A2E39]">
            {matches.map((m) => {
              const b = m.broker;
              const isCurrent = b.id === selectedBrokerId;
              return (
                <div
                  key={b.id}
                  className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                    isCurrent
                      ? 'bg-[#2962FF]/8'
                      : 'hover:bg-[#F8FAFD] dark:hover:bg-[#262B38]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectBrokerFeed?.(m.brokerSymbol, b.id);
                      setOpen(false);
                    }}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <BrokerBadge broker={b} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#131722] dark:text-white truncate">
                          {b.name}
                        </span>
                        {b.connected && (
                          <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-[#089981]/15 text-[#089981] shrink-0">
                            {b.executionMode === 'data_only' ? 'FEED LIVE' : 'CONNECTED'}
                          </span>
                        )}
                        {!m.regionEligible && userRegion !== 'GLOBAL' && (
                          <span className="text-[9px] font-medium px-1 py-0.2 rounded bg-amber-500/12 text-amber-600 dark:text-amber-400 shrink-0">
                            Non-{userRegion}
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-[#787B86] truncate">
                        {m.brokerSymbol} · {m.feedDescription}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onConnectBroker?.(m.brokerSymbol, b.id);
                        setOpen(false);
                      }}
                      className={`px-2 py-0.5 text-[10.5px] font-semibold rounded border flex items-center gap-1 cursor-pointer ${
                        b.connected
                          ? 'border-[#089981]/40 bg-[#089981]/10 text-[#089981] hover:bg-[#089981] hover:text-white'
                          : 'border-[#2962FF]/40 bg-[#2962FF]/10 text-[#2962FF] hover:bg-[#2962FF] hover:text-white'
                      }`}
                    >
                      <Link2 className="w-2.5 h-2.5" />
                      <span>{b.connected ? 'Trade' : 'Connect'}</span>
                    </button>
                    {b.tradeUrl && (
                      <a
                        href={b.tradeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Visit ${b.name} official site`}
                        className="p-1 rounded text-[#787B86] hover:text-[#2962FF]"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {onOpenTradingPanel && (
            <div className="px-3 py-2 border-t border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] flex items-center justify-between text-[11px]">
              <span className="text-[#787B86]">Region: {userRegionLabel}</span>
              <button
                type="button"
                onClick={() => {
                  onOpenTradingPanel();
                  setOpen(false);
                }}
                className="font-semibold text-[#2962FF] hover:underline cursor-pointer"
              >
                Open Trading Panel →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
