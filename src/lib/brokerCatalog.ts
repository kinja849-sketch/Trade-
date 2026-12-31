import type {
  BrokerInstrumentType,
  BrokerProfile,
  BrokerProviderId,
  BrokerRegion,
  MarketCategory,
  TradingViewSymbolMeta,
} from '../types/trading';

export interface StaticBrokerDefinition
  extends Omit<BrokerProfile, 'connected' | 'statusDetail' | 'regionEligible'> {
  priority: number;
  descriptionStyle?: 'slash' | 'vs_dot' | 'slash_full' | 'vs' | 'vs_full' | 'exchange_tag';
}

/**
 * Comprehensive TradingView-equivalent broker & exchange affiliation directory.
 * Covers Forex, CFDs/Metals, Stocks, ETFs, Options, Futures, and Crypto with accurate
 * asset-class coverage, regional regulatory eligibility, and honest execution modes.
 */
export const TRADINGVIEW_BROKER_CATALOG: StaticBrokerDefinition[] = [
  {
    id: 'paper',
    name: 'StratView Paper Trading',
    shortName: 'Paper Trading',
    exchangeCode: 'PAPER',
    brandColor: '#FFFFFF',
    brandBg: '#2962FF',
    monogram: 'SV',
    category: 'paper',
    supportedAssetClasses: ['stocks', 'forex', 'crypto', 'futures', 'metals'],
    supportedInstrumentTypes: ['stock', 'etf', 'options', 'forex', 'metals', 'futures', 'crypto', 'index'],
    exchanges: [
      'FX_IDC', 'OANDA', 'FXCM', 'FOREXCOM', 'PEPPERSTONE', 'VANTAGE', 'TICKMILL', 'CMCMARKETS',
      'NASDAQ', 'NYSE', 'AMEX', 'SP', 'OPRA', 'CME_MINI', 'COMEX', 'NYMEX', 'METALS',
      'BINANCE', 'COINBASE', 'KRAKEN', 'BYBIT', 'OKX', 'CRYPTO',
    ],
    regions: ['GLOBAL', 'US', 'UK', 'EU', 'APAC', 'CA'],
    marketDataStatus: 'live_public',
    executionMode: 'simulated',
    environment: 'paper',
    accountLabel: 'Built-in Simulated Account',
    currency: 'USD',
    docsUrl: 'https://www.tradingview.com/support/solutions/43000516466-paper-trading-main-functionality/',
    priority: 100,
  },
  // --- FOREX & MULTI-ASSET CFD BROKERS (Matching TradingView EURUSD Broker Drawer) ---
  {
    id: 'oanda',
    name: 'OANDA',
    shortName: 'OANDA',
    exchangeCode: 'OANDA',
    brandColor: '#FFFFFF',
    brandBg: '#0E1F3A',
    monogram: 'OA',
    category: 'forex',
    supportedAssetClasses: ['forex', 'metals'],
    supportedInstrumentTypes: ['forex', 'metals', 'index'],
    exchanges: ['OANDA', 'FX_IDC', 'METALS'],
    regions: ['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'],
    marketDataStatus: 'api_key_optional',
    executionMode: 'rest_api',
    docsUrl: 'https://developer.oanda.com/rest-live-v20/introduction/',
    tradeUrl: 'https://www.oanda.com/',
    requiresCredentials: [
      { key: 'apiToken', label: 'Personal Access Token', secret: true, placeholder: 'OANDA v20 Bearer Token' },
      { key: 'accountId', label: 'Account ID', secret: false, placeholder: '101-001-...' },
      { key: 'environment', label: 'Environment (practice or live)', secret: false, placeholder: 'practice' },
    ],
    priority: 96,
    descriptionStyle: 'slash',
  },
  {
    id: 'fxcm',
    name: 'FXCM',
    shortName: 'FXCM',
    exchangeCode: 'FXCM',
    brandColor: '#FFFFFF',
    brandBg: '#1D63DC',
    monogram: 'FX',
    category: 'forex',
    supportedAssetClasses: ['forex', 'metals'],
    supportedInstrumentTypes: ['forex', 'metals', 'index'],
    exchanges: ['FXCM', 'FX_IDC', 'METALS'],
    regions: ['UK', 'EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.fxcm.com/markets/platforms/tradingview/',
    tradeUrl: 'https://www.fxcm.com/',
    priority: 94,
    descriptionStyle: 'vs_dot',
  },
  {
    id: 'forexcom',
    name: 'FOREX.com',
    shortName: 'FOREXCOM',
    exchangeCode: 'FOREXCOM',
    brandColor: '#FFFFFF',
    brandBg: '#00A859',
    monogram: 'FC',
    category: 'forex',
    supportedAssetClasses: ['forex', 'metals'],
    supportedInstrumentTypes: ['forex', 'metals', 'index'],
    exchanges: ['FOREXCOM', 'FX_IDC', 'METALS'],
    regions: ['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.forex.com/en-us/trading-platforms/tradingview/',
    tradeUrl: 'https://www.forex.com/',
    priority: 93,
    descriptionStyle: 'slash_full',
  },
  {
    id: 'pepperstone',
    name: 'Pepperstone',
    shortName: 'Pepperstone',
    exchangeCode: 'PEPPERSTONE',
    brandColor: '#FFFFFF',
    brandBg: '#0A74DA',
    monogram: 'P',
    category: 'forex',
    supportedAssetClasses: ['forex', 'metals', 'crypto', 'stocks'],
    supportedInstrumentTypes: ['forex', 'metals', 'index', 'crypto', 'stock', 'etf'],
    exchanges: ['PEPPERSTONE', 'FX_IDC', 'METALS'],
    regions: ['UK', 'EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://pepperstone.com/en/trading-platforms/tradingview/',
    tradeUrl: 'https://pepperstone.com/',
    priority: 92,
    descriptionStyle: 'vs',
  },
  {
    id: 'vantage',
    name: 'Vantage',
    shortName: 'Vantage',
    exchangeCode: 'VANTAGE',
    brandColor: '#FFFFFF',
    brandBg: '#0E5B6B',
    monogram: 'V',
    category: 'forex',
    supportedAssetClasses: ['forex', 'metals', 'stocks'],
    supportedInstrumentTypes: ['forex', 'metals', 'index', 'stock', 'etf'],
    exchanges: ['VANTAGE', 'FX_IDC', 'METALS'],
    regions: ['UK', 'EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.vantagemarkets.com/trading-platforms/tradingview/',
    tradeUrl: 'https://www.vantagemarkets.com/',
    priority: 88,
    descriptionStyle: 'vs',
  },
  {
    id: 'tickmill',
    name: 'Tickmill',
    shortName: 'Tickmill',
    exchangeCode: 'TICKMILL',
    brandColor: '#FFFFFF',
    brandBg: '#D92332',
    monogram: 'TM',
    category: 'forex',
    supportedAssetClasses: ['forex', 'metals', 'futures'],
    supportedInstrumentTypes: ['forex', 'metals', 'index', 'futures'],
    exchanges: ['TICKMILL', 'FX_IDC', 'METALS'],
    regions: ['UK', 'EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.tickmill.com/platforms/tradingview',
    tradeUrl: 'https://www.tickmill.com/',
    priority: 87,
    descriptionStyle: 'vs_full',
  },
  {
    id: 'cmc_markets',
    name: 'CMC Markets',
    shortName: 'CMC Markets',
    exchangeCode: 'CMCMARKETS',
    brandColor: '#FFFFFF',
    brandBg: '#111827',
    monogram: 'CM',
    category: 'forex',
    supportedAssetClasses: ['forex', 'metals', 'stocks'],
    supportedInstrumentTypes: ['forex', 'metals', 'index', 'stock', 'etf'],
    exchanges: ['CMCMARKETS', 'FX_IDC', 'METALS'],
    regions: ['UK', 'EU', 'APAC', 'CA', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.cmcmarkets.com/en-gb/trading-platforms/tradingview',
    tradeUrl: 'https://www.cmcmarkets.com/',
    priority: 86,
    descriptionStyle: 'slash_full',
  },
  {
    id: 'eightcap',
    name: 'Eightcap',
    shortName: 'Eightcap',
    exchangeCode: 'EIGHTCAP',
    brandColor: '#FFFFFF',
    brandBg: '#1E293B',
    monogram: '8C',
    category: 'forex',
    supportedAssetClasses: ['forex', 'metals', 'crypto'],
    supportedInstrumentTypes: ['forex', 'metals', 'crypto', 'index'],
    exchanges: ['EIGHTCAP', 'FX_IDC'],
    regions: ['UK', 'EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.eightcap.com/en/platforms/tradingview/',
    tradeUrl: 'https://www.eightcap.com/',
    priority: 84,
    descriptionStyle: 'vs',
  },
  {
    id: 'ic_markets',
    name: 'IC Markets',
    shortName: 'IC Markets',
    exchangeCode: 'ICMARKETS',
    brandColor: '#111827',
    brandBg: '#34D399',
    monogram: 'IC',
    category: 'forex',
    supportedAssetClasses: ['forex', 'metals', 'crypto'],
    supportedInstrumentTypes: ['forex', 'metals', 'index', 'crypto'],
    exchanges: ['ICMARKETS', 'FX_IDC'],
    regions: ['EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.icmarkets.com/global/en/trading-platforms/tradingview',
    tradeUrl: 'https://www.icmarkets.com/',
    priority: 83,
    descriptionStyle: 'vs',
  },
  {
    id: 'ig',
    name: 'IG',
    shortName: 'IG',
    exchangeCode: 'IG',
    brandColor: '#FFFFFF',
    brandBg: '#C8102E',
    monogram: 'IG',
    category: 'multi_asset',
    supportedAssetClasses: ['forex', 'metals', 'stocks'],
    supportedInstrumentTypes: ['forex', 'metals', 'index', 'stock', 'etf'],
    exchanges: ['IG', 'FX_IDC'],
    regions: ['US', 'UK', 'EU', 'APAC', 'GLOBAL'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.ig.com/us/trading-platforms/tradingview',
    tradeUrl: 'https://www.ig.com/',
    priority: 82,
    descriptionStyle: 'slash',
  },
  {
    id: 'saxo',
    name: 'Saxo',
    shortName: 'Saxo',
    exchangeCode: 'SAXO',
    brandColor: '#FFFFFF',
    brandBg: '#0B5394',
    monogram: 'SX',
    category: 'multi_asset',
    supportedAssetClasses: ['stocks', 'forex', 'futures', 'metals'],
    supportedInstrumentTypes: ['stock', 'etf', 'options', 'forex', 'futures', 'metals', 'index'],
    exchanges: ['SAXO', 'NASDAQ', 'NYSE', 'FX_IDC'],
    regions: ['UK', 'EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.home.saxo/platforms/third-party-tools/tradingview',
    tradeUrl: 'https://www.home.saxo/',
    priority: 81,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'capitalcom',
    name: 'Capital.com',
    shortName: 'Capital.com',
    exchangeCode: 'CAPITALCOM',
    brandColor: '#FFFFFF',
    brandBg: '#1F2937',
    monogram: 'CC',
    category: 'multi_asset',
    supportedAssetClasses: ['forex', 'stocks', 'metals', 'crypto'],
    supportedInstrumentTypes: ['forex', 'stock', 'etf', 'metals', 'index', 'crypto'],
    exchanges: ['CAPITALCOM', 'FX_IDC'],
    regions: ['UK', 'EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://capital.com/tradingview',
    tradeUrl: 'https://capital.com/',
    priority: 80,
    descriptionStyle: 'exchange_tag',
  },
  // --- MULTI-ASSET, STOCKS, ETFs & OPTIONS BROKERS ---
  {
    id: 'ibkr',
    name: 'Interactive Brokers',
    shortName: 'IBKR',
    exchangeCode: 'IBKR',
    brandColor: '#FFFFFF',
    brandBg: '#D62828',
    monogram: 'IB',
    category: 'multi_asset',
    supportedAssetClasses: ['stocks', 'forex', 'futures', 'metals', 'crypto'],
    supportedInstrumentTypes: ['stock', 'etf', 'options', 'forex', 'futures', 'metals', 'crypto', 'index'],
    exchanges: ['IBKR', 'NASDAQ', 'NYSE', 'AMEX', 'CME_MINI', 'COMEX', 'NYMEX', 'OPRA', 'FX_IDC'],
    regions: ['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.interactivebrokers.com/en/trading/tradingview-landing.php',
    tradeUrl: 'https://www.interactivebrokers.com/',
    priority: 95,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'tradestation',
    name: 'TradeStation',
    shortName: 'TradeStation',
    exchangeCode: 'TRADESTATION',
    brandColor: '#FFFFFF',
    brandBg: '#0066CC',
    monogram: 'TS',
    category: 'multi_asset',
    supportedAssetClasses: ['stocks', 'futures'],
    supportedInstrumentTypes: ['stock', 'etf', 'options', 'futures', 'index'],
    exchanges: ['TRADESTATION', 'NASDAQ', 'NYSE', 'AMEX', 'CME_MINI', 'COMEX', 'NYMEX', 'OPRA'],
    regions: ['US', 'GLOBAL'],
    marketDataStatus: 'api_key_required',
    executionMode: 'rest_api',
    docsUrl: 'https://api.tradestation.com/docs/fundamentals/authentication/auth-overview/',
    tradeUrl: 'https://www.tradestation.com/platforms-and-tools/tradingview/',
    requiresCredentials: [
      { key: 'accessToken', label: 'OAuth2 Bearer Access Token', secret: true, placeholder: 'eyJhbGci...' },
      { key: 'environment', label: 'Environment (sim or live)', secret: false, placeholder: 'sim' },
    ],
    priority: 93,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'webull',
    name: 'Webull',
    shortName: 'Webull',
    exchangeCode: 'WEBULL',
    brandColor: '#FFFFFF',
    brandBg: '#007BFF',
    monogram: 'WB',
    category: 'stocks',
    supportedAssetClasses: ['stocks', 'futures'],
    supportedInstrumentTypes: ['stock', 'etf', 'options', 'futures'],
    exchanges: ['WEBULL', 'NASDAQ', 'NYSE', 'AMEX', 'OPRA'],
    regions: ['US', 'UK', 'APAC', 'CA'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.webull.com/tradingview',
    tradeUrl: 'https://www.webull.com/',
    priority: 91,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'moomoo',
    name: 'moomoo',
    shortName: 'moomoo',
    exchangeCode: 'MOOMOO',
    brandColor: '#FFFFFF',
    brandBg: '#FF6B00',
    monogram: 'MM',
    category: 'stocks',
    supportedAssetClasses: ['stocks', 'futures'],
    supportedInstrumentTypes: ['stock', 'etf', 'options', 'futures'],
    exchanges: ['MOOMOO', 'NASDAQ', 'NYSE', 'AMEX', 'OPRA'],
    regions: ['US', 'APAC', 'CA'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.moomoo.com/us/tradingview',
    tradeUrl: 'https://www.moomoo.com/',
    priority: 90,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'alpaca',
    name: 'Alpaca Markets',
    shortName: 'Alpaca',
    exchangeCode: 'ALPACA',
    brandColor: '#111827',
    brandBg: '#FACC15',
    monogram: 'AL',
    category: 'multi_asset',
    supportedAssetClasses: ['stocks', 'crypto'],
    supportedInstrumentTypes: ['stock', 'etf', 'options', 'crypto'],
    exchanges: ['ALPACA', 'NASDAQ', 'NYSE', 'AMEX', 'CRYPTO'],
    regions: ['US', 'GLOBAL'],
    marketDataStatus: 'api_key_required',
    executionMode: 'rest_api',
    docsUrl: 'https://docs.alpaca.markets/docs/getting-started',
    tradeUrl: 'https://alpaca.markets/',
    requiresCredentials: [
      { key: 'apiKey', label: 'APCA-API-KEY-ID', secret: false, placeholder: 'PK...' },
      { key: 'apiSecret', label: 'APCA-API-SECRET-KEY', secret: true, placeholder: 'Your Alpaca Secret Key' },
      { key: 'environment', label: 'Environment (paper or live)', secret: false, placeholder: 'paper' },
    ],
    priority: 89,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'tradier',
    name: 'Tradier',
    shortName: 'Tradier',
    exchangeCode: 'TRADIER',
    brandColor: '#FFFFFF',
    brandBg: '#0EA5E9',
    monogram: 'TR',
    category: 'stocks',
    supportedAssetClasses: ['stocks'],
    supportedInstrumentTypes: ['stock', 'etf', 'options'],
    exchanges: ['TRADIER', 'NASDAQ', 'NYSE', 'AMEX', 'OPRA'],
    regions: ['US'],
    marketDataStatus: 'api_key_required',
    executionMode: 'rest_api',
    docsUrl: 'https://documentation.tradier.com/brokerage-api/overview/getting-started',
    tradeUrl: 'https://brokerage.tradier.com/',
    requiresCredentials: [
      { key: 'accessToken', label: 'Tradier Access Token', secret: true, placeholder: 'Bearer token' },
      { key: 'environment', label: 'Environment (sandbox or live)', secret: false, placeholder: 'sandbox' },
    ],
    priority: 85,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'schwab',
    name: 'Charles Schwab',
    shortName: 'Schwab',
    exchangeCode: 'SCHWAB',
    brandColor: '#FFFFFF',
    brandBg: '#00A0DF',
    monogram: 'CS',
    category: 'stocks',
    supportedAssetClasses: ['stocks', 'futures'],
    supportedInstrumentTypes: ['stock', 'etf', 'options', 'futures'],
    exchanges: ['SCHWAB', 'NASDAQ', 'NYSE', 'AMEX', 'OPRA'],
    regions: ['US'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://developer.schwab.com/',
    tradeUrl: 'https://www.schwab.com/',
    priority: 84,
    descriptionStyle: 'exchange_tag',
  },
  // --- FUTURES BROKERS ---
  {
    id: 'tradovate',
    name: 'Tradovate',
    shortName: 'Tradovate',
    exchangeCode: 'TRADOVATE',
    brandColor: '#FFFFFF',
    brandBg: '#16A34A',
    monogram: 'TV',
    category: 'futures',
    supportedAssetClasses: ['futures', 'metals'],
    supportedInstrumentTypes: ['futures', 'metals'],
    exchanges: ['TRADOVATE', 'CME_MINI', 'COMEX', 'NYMEX'],
    regions: ['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'],
    marketDataStatus: 'api_key_required',
    executionMode: 'rest_api',
    docsUrl: 'https://api.tradovate.com/',
    tradeUrl: 'https://www.tradovate.com/tradingview/',
    requiresCredentials: [
      { key: 'accessToken', label: 'Tradovate Access Token', secret: true, placeholder: 'Bearer token' },
      { key: 'environment', label: 'Environment (demo or live)', secret: false, placeholder: 'demo' },
    ],
    priority: 95,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'ninjatrader',
    name: 'NinjaTrader',
    shortName: 'NinjaTrader',
    exchangeCode: 'NINJATRADER',
    brandColor: '#FFFFFF',
    brandBg: '#EA580C',
    monogram: 'NT',
    category: 'futures',
    supportedAssetClasses: ['futures', 'metals'],
    supportedInstrumentTypes: ['futures', 'metals'],
    exchanges: ['NINJATRADER', 'CME_MINI', 'COMEX', 'NYMEX'],
    regions: ['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://ninjatrader.com/tradingview/',
    tradeUrl: 'https://ninjatrader.com/',
    priority: 94,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'amp_futures',
    name: 'AMP Futures',
    shortName: 'AMP Futures',
    exchangeCode: 'AMP',
    brandColor: '#FFFFFF',
    brandBg: '#2563EB',
    monogram: 'AM',
    category: 'futures',
    supportedAssetClasses: ['futures', 'metals'],
    supportedInstrumentTypes: ['futures', 'metals'],
    exchanges: ['AMP', 'CME_MINI', 'COMEX', 'NYMEX'],
    regions: ['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.ampfutures.com/trading-platform/tradingview',
    tradeUrl: 'https://www.ampfutures.com/',
    priority: 87,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'ironbeam',
    name: 'Ironbeam',
    shortName: 'Ironbeam',
    exchangeCode: 'IRONBEAM',
    brandColor: '#FFFFFF',
    brandBg: '#475569',
    monogram: 'IR',
    category: 'futures',
    supportedAssetClasses: ['futures', 'metals'],
    supportedInstrumentTypes: ['futures', 'metals'],
    exchanges: ['IRONBEAM', 'CME_MINI', 'COMEX', 'NYMEX'],
    regions: ['US', 'GLOBAL'],
    marketDataStatus: 'partner_feed',
    executionMode: 'partner_portal',
    docsUrl: 'https://www.ironbeam.com/tradingview/',
    tradeUrl: 'https://www.ironbeam.com/',
    priority: 85,
    descriptionStyle: 'exchange_tag',
  },
  // --- CRYPTO BROKERS & EXCHANGES ---
  {
    id: 'coinbase',
    name: 'Coinbase Advanced',
    shortName: 'Coinbase',
    exchangeCode: 'COINBASE',
    brandColor: '#FFFFFF',
    brandBg: '#0052FF',
    monogram: 'CB',
    category: 'crypto',
    supportedAssetClasses: ['crypto'],
    supportedInstrumentTypes: ['crypto'],
    exchanges: ['COINBASE', 'CRYPTO'],
    regions: ['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'],
    marketDataStatus: 'live_public',
    executionMode: 'data_only',
    environment: 'public_feed',
    accountLabel: 'Coinbase Exchange Public Feed',
    currency: 'USD',
    docsUrl: 'https://docs.cdp.coinbase.com/exchange/docs/welcome',
    tradeUrl: 'https://www.coinbase.com/advanced-trade',
    priority: 96,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'kraken',
    name: 'Kraken',
    shortName: 'Kraken',
    exchangeCode: 'KRAKEN',
    brandColor: '#FFFFFF',
    brandBg: '#5741D9',
    monogram: 'KR',
    category: 'crypto',
    supportedAssetClasses: ['crypto', 'forex'],
    supportedInstrumentTypes: ['crypto'],
    exchanges: ['KRAKEN', 'CRYPTO'],
    regions: ['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'],
    marketDataStatus: 'live_public',
    executionMode: 'data_only',
    environment: 'public_feed',
    accountLabel: 'Kraken Public OHLC & Ticker Feed',
    currency: 'USD',
    docsUrl: 'https://docs.kraken.com/api/',
    tradeUrl: 'https://pro.kraken.com/',
    priority: 95,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'binance',
    name: 'Binance',
    shortName: 'Binance',
    exchangeCode: 'BINANCE',
    brandColor: '#111827',
    brandBg: '#F0B90B',
    monogram: 'BN',
    category: 'crypto',
    supportedAssetClasses: ['crypto'],
    supportedInstrumentTypes: ['crypto'],
    exchanges: ['BINANCE', 'CRYPTO'],
    regions: ['UK', 'EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'live_public',
    executionMode: 'data_only',
    environment: 'public_feed',
    accountLabel: 'Binance Public Spot Klines',
    currency: 'USDT',
    docsUrl: 'https://developers.binance.com/docs/binance-spot-api-docs',
    tradeUrl: 'https://www.binance.com/',
    priority: 94,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'okx',
    name: 'OKX',
    shortName: 'OKX',
    exchangeCode: 'OKX',
    brandColor: '#FFFFFF',
    brandBg: '#121212',
    monogram: 'OK',
    category: 'crypto',
    supportedAssetClasses: ['crypto'],
    supportedInstrumentTypes: ['crypto'],
    exchanges: ['OKX', 'CRYPTO'],
    regions: ['EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'live_public',
    executionMode: 'data_only',
    environment: 'public_feed',
    accountLabel: 'OKX v5 Public Spot Feed',
    currency: 'USDT',
    docsUrl: 'https://www.okx.com/docs-v5/en/',
    tradeUrl: 'https://www.okx.com/',
    priority: 92,
    descriptionStyle: 'exchange_tag',
  },
  {
    id: 'bybit',
    name: 'Bybit',
    shortName: 'Bybit',
    exchangeCode: 'BYBIT',
    brandColor: '#111827',
    brandBg: '#F7A600',
    monogram: 'BY',
    category: 'crypto',
    supportedAssetClasses: ['crypto'],
    supportedInstrumentTypes: ['crypto'],
    exchanges: ['BYBIT', 'CRYPTO'],
    regions: ['EU', 'APAC', 'GLOBAL'],
    excludedRegions: ['US'],
    marketDataStatus: 'live_public',
    executionMode: 'data_only',
    environment: 'public_feed',
    accountLabel: 'Bybit v5 Public Spot Feed',
    currency: 'USDT',
    docsUrl: 'https://bybit-exchange.github.io/docs/v5/intro',
    tradeUrl: 'https://www.bybit.com/',
    priority: 91,
    descriptionStyle: 'exchange_tag',
  },
];

const ETF_TICKERS = new Set([
  'SPY', 'QQQ', 'IWM', 'DIA', 'VOO', 'VTI', 'GLD', 'SLV', 'TLT', 'XLF', 'XLK', 'XLE', 'ARKK', 'SQQQ', 'TQQQ', 'SOXL', 'HYG', 'EEM',
]);

const EU_COUNTRIES = new Set([
  'DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PT', 'IE', 'FI', 'SE', 'DK', 'PL', 'CZ', 'GR', 'HU', 'RO', 'CH', 'NO',
]);
const APAC_COUNTRIES = new Set([
  'AU', 'NZ', 'SG', 'HK', 'JP', 'KR', 'IN', 'TH', 'MY', 'ID', 'VN', 'PH', 'TW', 'CN',
]);

export function resolveUserRegion(input?: {
  countryCode?: string;
  timezone?: string;
  regionLabel?: string;
}): { region: BrokerRegion; label: string } {
  const cc = (input?.countryCode || '').trim().toUpperCase();
  if (cc === 'US') return { region: 'US', label: 'United States' };
  if (cc === 'GB' || cc === 'UK') return { region: 'UK', label: 'United Kingdom' };
  if (cc === 'CA') return { region: 'CA', label: 'Canada' };
  if (EU_COUNTRIES.has(cc)) return { region: 'EU', label: 'Europe' };
  if (APAC_COUNTRIES.has(cc)) return { region: 'APAC', label: 'Asia-Pacific' };

  const tz = (input?.timezone || '').toLowerCase();
  const lbl = (input?.regionLabel || '').toLowerCase();
  if (tz.startsWith('america/new_york') || tz.startsWith('america/chicago') || tz.startsWith('america/los_angeles') || tz.startsWith('america/denver') || lbl.includes('united states') || lbl.includes('new york')) {
    return { region: 'US', label: 'United States' };
  }
  if (tz.startsWith('america/toronto') || tz.startsWith('america/vancouver') || lbl.includes('canada')) {
    return { region: 'CA', label: 'Canada' };
  }
  if (tz === 'europe/london' || lbl.includes('london') || lbl.includes('united kingdom')) {
    return { region: 'UK', label: 'United Kingdom' };
  }
  if (tz.startsWith('europe/') || lbl.includes('europe') || lbl.includes('frankfurt')) {
    return { region: 'EU', label: 'Europe' };
  }
  if (tz.startsWith('asia/') || tz.startsWith('australia/') || tz.startsWith('pacific/auckland') || lbl.includes('asia') || lbl.includes('tokyo') || lbl.includes('singapore') || lbl.includes('sydney')) {
    return { region: 'APAC', label: 'Asia-Pacific' };
  }
  return { region: 'GLOBAL', label: 'Global' };
}

export function isBrokerRegionEligible(
  broker: Pick<BrokerProfile, 'regions' | 'excludedRegions'>,
  region: BrokerRegion,
): boolean {
  if (region === 'GLOBAL') return true;
  if (broker.excludedRegions?.includes(region)) return false;
  return broker.regions.includes(region) || broker.regions.includes('GLOBAL');
}

export function getAssetInstrumentClass(meta: {
  symbol: string;
  name?: string;
  market?: MarketCategory;
  type?: string;
}): BrokerInstrumentType {
  const ticker = (meta.name || meta.symbol.split(':')[1] || meta.symbol).toUpperCase();
  const exch = meta.symbol.includes(':') ? meta.symbol.split(':')[0].toUpperCase() : '';
  if (meta.type === 'options' || exch === 'OPRA' || /\d{6}[CP]\d+$/i.test(ticker)) return 'options';
  if (meta.type === 'etf' || ETF_TICKERS.has(ticker)) return 'etf';
  if (meta.type === 'index' || exch === 'SP' || ticker === 'SPX' || ticker === 'NDX' || ticker === 'DJI' || ticker === 'DXY') return 'index';
  if (meta.type === 'futures' || meta.market === 'futures' || /1!$/.test(ticker)) return 'futures';
  if (meta.type === 'metals' || meta.market === 'metals' || /^(XAU|XAG|XPT|XPD|XCU)(USD)?$/.test(ticker)) return 'metals';
  if (meta.type === 'crypto' || meta.market === 'crypto') return 'crypto';
  if (meta.type === 'forex' || meta.market === 'forex') return 'forex';
  return 'stock';
}

export function formatBrokerFeedDescription(
  baseMeta: Pick<TradingViewSymbolMeta, 'name' | 'description' | 'type' | 'market'>,
  broker: StaticBrokerDefinition | BrokerProfile,
): string {
  const name = baseMeta.name.toUpperCase();
  const style = 'descriptionStyle' in broker ? broker.descriptionStyle : undefined;
  if (baseMeta.market === 'forex' && name.length === 6) {
    const base = name.slice(0, 3);
    const quote = name.slice(3, 6);
    const currencyNames: Record<string, string> = {
      EUR: 'Euro',
      USD: 'US Dollar',
      GBP: 'British Pound',
      JPY: 'Japanese Yen',
      AUD: 'Australian Dollar',
      CAD: 'Canadian Dollar',
      CHF: 'Swiss Franc',
      NZD: 'New Zealand Dollar',
    };
    const bFull = currencyNames[base] || base;
    const qFull = currencyNames[quote] || quote;
    const qLong = quote === 'USD' ? 'United States Dollar' : qFull;
    if (style === 'slash') return `${base}/${quote}`;
    if (style === 'vs_dot') return `${bFull} vs. ${qFull}`;
    if (style === 'slash_full') return `${bFull} / ${quote === 'USD' ? 'U.S. Dollar' : qFull}`;
    if (style === 'vs') return `${bFull} vs ${qFull}`;
    if (style === 'vs_full') return `${bFull} vs ${qLong}`;
  }
  return baseMeta.description || `${name} (${broker.shortName})`;
}

export interface BrokerInstrumentMatch {
  broker: BrokerProfile;
  brokerSymbol: string;
  feedDescription: string;
  regionEligible: boolean;
  instrumentType: BrokerInstrumentType;
}

export function getBrokersForInstrument(
  meta: Pick<TradingViewSymbolMeta, 'symbol' | 'name' | 'description' | 'market' | 'type'>,
  userRegion: BrokerRegion,
  liveBrokers?: BrokerProfile[],
  opts?: { includeOtherRegions?: boolean; includePaper?: boolean },
): BrokerInstrumentMatch[] {
  const instrumentType = getAssetInstrumentClass(meta);
  const ticker = (meta.name || meta.symbol.split(':')[1] || meta.symbol).toUpperCase();
  const includeOtherRegions = opts?.includeOtherRegions ?? true;
  const includePaper = opts?.includePaper ?? true;

  const catalog: BrokerProfile[] =
    liveBrokers && liveBrokers.length > 0
      ? liveBrokers
      : TRADINGVIEW_BROKER_CATALOG.map((item) => ({
          ...item,
          connected: item.id === 'paper' || item.executionMode === 'data_only',
          statusDetail:
            item.id === 'paper'
              ? 'Connected · Simulated execution using live market quotes'
              : item.executionMode === 'data_only'
                ? 'Live public market-data feed active · Order execution routes to Paper Trading'
                : item.executionMode === 'rest_api'
                  ? 'Not connected — authorize with API credentials'
                  : 'TradingView Partner Broker — trade via Paper or open broker account',
        }));

  const priorityMap = new Map(TRADINGVIEW_BROKER_CATALOG.map((b) => [b.id, b.priority]));

  const matches: BrokerInstrumentMatch[] = [];
  for (const broker of catalog) {
    if (!includePaper && broker.id === 'paper') continue;
    const supportedTypes = broker.supportedInstrumentTypes || [];
    if (!supportedTypes.includes(instrumentType)) continue;

    const regionEligible = isBrokerRegionEligible(broker, userRegion);
    if (!includeOtherRegions && !regionEligible) continue;

    const brokerSymbol =
      broker.id === 'paper'
        ? meta.symbol
        : `${broker.exchangeCode}:${ticker}`;

    const staticDef = TRADINGVIEW_BROKER_CATALOG.find((s) => s.id === broker.id);
    const feedDescription = formatBrokerFeedDescription(meta, staticDef || broker);

    matches.push({
      broker: { ...broker, regionEligible },
      brokerSymbol,
      feedDescription,
      regionEligible,
      instrumentType,
    });
  }

  // Sort: Connected regional first -> Regional priority -> Other regions by priority
  matches.sort((a, b) => {
    // Keep Paper Trading clearly accessible without crowding out primary Forex/Stocks/Futures brokers in drawer when includePaper=false
    if (a.regionEligible !== b.regionEligible) return a.regionEligible ? -1 : 1;
    const aDirectConn = a.broker.connected && a.broker.executionMode === 'rest_api' ? 1 : 0;
    const bDirectConn = b.broker.connected && b.broker.executionMode === 'rest_api' ? 1 : 0;
    if (aDirectConn !== bDirectConn) return bDirectConn - aDirectConn;
    return (priorityMap.get(b.broker.id) ?? 50) - (priorityMap.get(a.broker.id) ?? 50);
  });

  return matches;
}

export function findBrokerByExchangeCode(exchangeCode: string): StaticBrokerDefinition | undefined {
  const clean = exchangeCode.trim().toUpperCase();
  return TRADINGVIEW_BROKER_CATALOG.find(
    (b) => b.exchangeCode.toUpperCase() === clean || b.id.toUpperCase() === clean,
  );
}
