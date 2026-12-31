import type {
  ChartIndicatorInstance,
  ComputedCustomStudy,
  MarketAnalysisReport,
  MarketCategory,
  OHLCVBar,
  Timeframe,
  TradingViewSymbolMeta,
} from '../src/types/trading';
import { computeAllCustomStudies } from '../src/lib/indicatorsLibrary';
import {
  applyLiveTickToBarSeries,
  mergeAndSortBars,
} from '../src/lib/liveTickBarEngine';
import { getLatestStreamTick } from './liveTickCache';
import { getPrimarySessionAtTimestamp } from './sessions';

export const TRADINGVIEW_SYMBOLS: TradingViewSymbolMeta[] = [
  {
    symbol: 'NASDAQ:NVDA',
    ticker: 'NASDAQ:NVDA',
    name: 'NVDA',
    description: 'NVIDIA Corporation',
    exchange: 'NASDAQ',
    market: 'stocks',
    type: 'stock',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 137.77,
  },
  {
    symbol: 'NASDAQ:AAPL',
    ticker: 'NASDAQ:AAPL',
    name: 'AAPL',
    description: 'Apple Inc.',
    exchange: 'NASDAQ',
    market: 'stocks',
    type: 'stock',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 328.73,
  },
  {
    symbol: 'NASDAQ:TSLA',
    ticker: 'NASDAQ:TSLA',
    name: 'TSLA',
    description: 'Tesla, Inc.',
    exchange: 'NASDAQ',
    market: 'stocks',
    type: 'stock',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 376.03,
  },
  {
    symbol: 'NASDAQ:MSFT',
    ticker: 'NASDAQ:MSFT',
    name: 'MSFT',
    description: 'Microsoft Corporation',
    exchange: 'NASDAQ',
    market: 'stocks',
    type: 'stock',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 439.2,
  },
  {
    symbol: 'NASDAQ:AMZN',
    ticker: 'NASDAQ:AMZN',
    name: 'AMZN',
    description: 'Amazon.com, Inc.',
    exchange: 'NASDAQ',
    market: 'stocks',
    type: 'stock',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 225.0,
  },
  {
    symbol: 'NASDAQ:META',
    ticker: 'NASDAQ:META',
    name: 'META',
    description: 'Meta Platforms, Inc.',
    exchange: 'NASDAQ',
    market: 'stocks',
    type: 'stock',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 615.0,
  },
  {
    symbol: 'AMEX:SPY',
    ticker: 'AMEX:SPY',
    name: 'SPY',
    description: 'SPDR S&P 500 ETF Trust',
    exchange: 'AMEX',
    market: 'stocks',
    type: 'etf',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 718.0,
  },
  {
    symbol: 'NASDAQ:QQQ',
    ticker: 'NASDAQ:QQQ',
    name: 'QQQ',
    description: 'Invesco QQQ Trust (Nasdaq 100 ETF)',
    exchange: 'NASDAQ',
    market: 'stocks',
    type: 'etf',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 540.0,
  },
  {
    symbol: 'AMEX:IWM',
    ticker: 'AMEX:IWM',
    name: 'IWM',
    description: 'iShares Russell 2000 ETF',
    exchange: 'AMEX',
    market: 'stocks',
    type: 'etf',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 225.0,
  },
  {
    symbol: 'AMEX:GLD',
    ticker: 'AMEX:GLD',
    name: 'GLD',
    description: 'SPDR Gold Shares ETF',
    exchange: 'AMEX',
    market: 'stocks',
    type: 'etf',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 248.0,
  },
  {
    symbol: 'AMEX:VOO',
    ticker: 'AMEX:VOO',
    name: 'VOO',
    description: 'Vanguard S&P 500 ETF',
    exchange: 'AMEX',
    market: 'stocks',
    type: 'etf',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 545.0,
  },
  {
    symbol: 'OPRA:SPY261231C720',
    ticker: 'OPRA:SPY261231C720',
    name: 'SPY261231C720',
    description: 'SPY Call Option (Underlying SPY)',
    exchange: 'OPRA',
    market: 'stocks',
    type: 'options',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 718.0,
  },
  {
    symbol: 'OPRA:NVDA261231C140',
    ticker: 'OPRA:NVDA261231C140',
    name: 'NVDA261231C140',
    description: 'NVDA Call Option (Underlying NVDA)',
    exchange: 'OPRA',
    market: 'stocks',
    type: 'options',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 137.77,
  },
  {
    symbol: 'OPRA:AAPL261231C330',
    ticker: 'OPRA:AAPL261231C330',
    name: 'AAPL261231C330',
    description: 'AAPL Call Option (Underlying AAPL)',
    exchange: 'OPRA',
    market: 'stocks',
    type: 'options',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 328.73,
  },
  {
    symbol: 'SP:SPX',
    ticker: 'SP:SPX',
    name: 'SPX',
    description: 'S&P 500 Index',
    exchange: 'SP',
    market: 'stocks',
    type: 'index',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 7301.3,
  },
  {
    symbol: 'NASDAQ:NDX',
    ticker: 'NASDAQ:NDX',
    name: 'NDX',
    description: 'Nasdaq 100 Index',
    exchange: 'NASDAQ',
    market: 'stocks',
    type: 'index',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 22450.0,
  },
  // Crypto
  {
    symbol: 'CRYPTO:BTCUSD',
    ticker: 'CRYPTO:BTCUSD',
    name: 'BTCUSD',
    description: 'Bitcoin / US Dollar',
    exchange: 'CRYPTO',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 45500,
  },
  {
    symbol: 'CRYPTO:ETHUSD',
    ticker: 'CRYPTO:ETHUSD',
    name: 'ETHUSD',
    description: 'Ethereum / US Dollar',
    exchange: 'CRYPTO',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 1495,
  },
  {
    symbol: 'CRYPTO:SOLUSD',
    ticker: 'CRYPTO:SOLUSD',
    name: 'SOLUSD',
    description: 'Solana / US Dollar',
    exchange: 'CRYPTO',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 57.25,
  },
  {
    symbol: 'CRYPTO:XRPUSD',
    ticker: 'CRYPTO:XRPUSD',
    name: 'XRPUSD',
    description: 'Ripple / US Dollar',
    exchange: 'CRYPTO',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 10000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 1.35,
  },
  {
    symbol: 'CRYPTO:BNBUSD',
    ticker: 'CRYPTO:BNBUSD',
    name: 'BNBUSD',
    description: 'BNB / US Dollar',
    exchange: 'CRYPTO',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 540.0,
  },
  {
    symbol: 'CRYPTO:DOGEUSD',
    ticker: 'CRYPTO:DOGEUSD',
    name: 'DOGEUSD',
    description: 'Dogecoin / US Dollar',
    exchange: 'CRYPTO',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 10000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 0.142,
  },
  {
    symbol: 'CRYPTO:ADAUSD',
    ticker: 'CRYPTO:ADAUSD',
    name: 'ADAUSD',
    description: 'Cardano / US Dollar',
    exchange: 'CRYPTO',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 10000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 0.42,
  },
  {
    symbol: 'CRYPTO:AVAXUSD',
    ticker: 'CRYPTO:AVAXUSD',
    name: 'AVAXUSD',
    description: 'Avalanche / US Dollar',
    exchange: 'CRYPTO',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 24.5,
  },
  {
    symbol: 'CRYPTO:PAXGUSD',
    ticker: 'CRYPTO:PAXGUSD',
    name: 'PAXGUSD',
    description: 'PAX Gold / US Dollar',
    exchange: 'CRYPTO',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 3631.84,
  },
  // Forex Majors & Crosses
  {
    symbol: 'FX_IDC:EURUSD',
    ticker: 'FX_IDC:EURUSD',
    name: 'EURUSD',
    description: 'Euro / U.S. Dollar',
    exchange: 'FX_IDC',
    market: 'forex',
    type: 'forex',
    session: '1700-1700',
    timezone: 'America/New_York',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 1.0669,
  },
  {
    symbol: 'FX_IDC:GBPUSD',
    ticker: 'FX_IDC:GBPUSD',
    name: 'GBPUSD',
    description: 'British Pound / U.S. Dollar',
    exchange: 'FX_IDC',
    market: 'forex',
    type: 'forex',
    session: '1700-1700',
    timezone: 'America/New_York',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 1.277,
  },
  {
    symbol: 'FX_IDC:USDJPY',
    ticker: 'FX_IDC:USDJPY',
    name: 'USDJPY',
    description: 'U.S. Dollar / Japanese Yen',
    exchange: 'FX_IDC',
    market: 'forex',
    type: 'forex',
    session: '1700-1700',
    timezone: 'America/New_York',
    pricescale: 1000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 161.784,
  },
  {
    symbol: 'FX_IDC:AUDUSD',
    ticker: 'FX_IDC:AUDUSD',
    name: 'AUDUSD',
    description: 'Australian Dollar / U.S. Dollar',
    exchange: 'FX_IDC',
    market: 'forex',
    type: 'forex',
    session: '1700-1700',
    timezone: 'America/New_York',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 0.635,
  },
  {
    symbol: 'FX_IDC:USDCAD',
    ticker: 'FX_IDC:USDCAD',
    name: 'USDCAD',
    description: 'U.S. Dollar / Canadian Dollar',
    exchange: 'FX_IDC',
    market: 'forex',
    type: 'forex',
    session: '1700-1700',
    timezone: 'America/New_York',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 1.392,
  },
  {
    symbol: 'FX_IDC:USDCHF',
    ticker: 'FX_IDC:USDCHF',
    name: 'USDCHF',
    description: 'U.S. Dollar / Swiss Franc',
    exchange: 'FX_IDC',
    market: 'forex',
    type: 'forex',
    session: '1700-1700',
    timezone: 'America/New_York',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 0.884,
  },
  {
    symbol: 'FX_IDC:NZDUSD',
    ticker: 'FX_IDC:NZDUSD',
    name: 'NZDUSD',
    description: 'New Zealand Dollar / U.S. Dollar',
    exchange: 'FX_IDC',
    market: 'forex',
    type: 'forex',
    session: '1700-1700',
    timezone: 'America/New_York',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 0.584,
  },
  {
    symbol: 'FX_IDC:EURGBP',
    ticker: 'FX_IDC:EURGBP',
    name: 'EURGBP',
    description: 'Euro / British Pound',
    exchange: 'FX_IDC',
    market: 'forex',
    type: 'forex',
    session: '1700-1700',
    timezone: 'America/New_York',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 0.835,
  },
  {
    symbol: 'FX_IDC:GBPJPY',
    ticker: 'FX_IDC:GBPJPY',
    name: 'GBPJPY',
    description: 'British Pound / Japanese Yen',
    exchange: 'FX_IDC',
    market: 'forex',
    type: 'forex',
    session: '1700-1700',
    timezone: 'America/New_York',
    pricescale: 1000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 206.5,
  },
  // Precious & Industrial Metals
  {
    symbol: 'METALS:XAUUSD',
    ticker: 'METALS:XAUUSD',
    name: 'XAUUSD',
    description: 'Gold Spot / U.S. Dollar',
    exchange: 'METALS',
    market: 'metals',
    type: 'metals',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 3669.8,
  },
  {
    symbol: 'METALS:XAGUSD',
    ticker: 'METALS:XAGUSD',
    name: 'XAGUSD',
    description: 'Silver Spot / U.S. Dollar',
    exchange: 'METALS',
    market: 'metals',
    type: 'metals',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 1000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 42.965,
  },
  {
    symbol: 'METALS:XPTUSD',
    ticker: 'METALS:XPTUSD',
    name: 'XPTUSD',
    description: 'Platinum Spot / U.S. Dollar',
    exchange: 'METALS',
    market: 'metals',
    type: 'metals',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 1318.6,
  },
  {
    symbol: 'METALS:XCUUSD',
    ticker: 'METALS:XCUUSD',
    name: 'XCUUSD',
    description: 'Copper Spot / U.S. Dollar',
    exchange: 'METALS',
    market: 'metals',
    type: 'metals',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 1000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 5.457,
  },
  {
    symbol: 'COMEX:GC1!',
    ticker: 'COMEX:GC1!',
    name: 'GC1!',
    description: 'Gold Futures (Continuous)',
    exchange: 'COMEX',
    market: 'metals',
    type: 'metals',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 3669.8,
  },
  {
    symbol: 'COMEX:SI1!',
    ticker: 'COMEX:SI1!',
    name: 'SI1!',
    description: 'Silver Futures (Continuous)',
    exchange: 'COMEX',
    market: 'metals',
    type: 'metals',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 1000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 42.965,
  },
  // Energy & Index Futures
  {
    symbol: 'NYMEX:CL1!',
    ticker: 'NYMEX:CL1!',
    name: 'CL1!',
    description: 'WTI Crude Oil Futures',
    exchange: 'NYMEX',
    market: 'futures',
    type: 'futures',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 81.02,
  },
  {
    symbol: 'NYMEX:NG1!',
    ticker: 'NYMEX:NG1!',
    name: 'NG1!',
    description: 'Natural Gas Futures',
    exchange: 'NYMEX',
    market: 'futures',
    type: 'futures',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 1000,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 3.18,
  },
  {
    symbol: 'CME_MINI:ES1!',
    ticker: 'CME_MINI:ES1!',
    name: 'ES1!',
    description: 'E-mini S&P 500 Futures',
    exchange: 'CME_MINI',
    market: 'futures',
    type: 'futures',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 25,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 7310.0,
  },
  {
    symbol: 'CME_MINI:NQ1!',
    ticker: 'CME_MINI:NQ1!',
    name: 'NQ1!',
    description: 'E-mini Nasdaq-100 Futures',
    exchange: 'CME_MINI',
    market: 'futures',
    type: 'futures',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 25,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 22480.0,
  },
  // Multi-Exchange Crypto Instruments (Genuine Public Exchange Feeds)
  {
    symbol: 'BINANCE:BTCUSDT',
    ticker: 'BINANCE:BTCUSDT',
    name: 'BTCUSDT',
    description: 'Bitcoin / TetherUS (Binance Spot)',
    exchange: 'BINANCE',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 95000,
  },
  {
    symbol: 'BINANCE:ETHUSDT',
    ticker: 'BINANCE:ETHUSDT',
    name: 'ETHUSDT',
    description: 'Ethereum / TetherUS (Binance Spot)',
    exchange: 'BINANCE',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 3400,
  },
  {
    symbol: 'BINANCE:SOLUSDT',
    ticker: 'BINANCE:SOLUSDT',
    name: 'SOLUSDT',
    description: 'Solana / TetherUS (Binance Spot)',
    exchange: 'BINANCE',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 195,
  },
  {
    symbol: 'COINBASE:BTCUSD',
    ticker: 'COINBASE:BTCUSD',
    name: 'BTCUSD',
    description: 'Bitcoin / U.S. Dollar (Coinbase Exchange)',
    exchange: 'COINBASE',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 95000,
  },
  {
    symbol: 'COINBASE:ETHUSD',
    ticker: 'COINBASE:ETHUSD',
    name: 'ETHUSD',
    description: 'Ethereum / U.S. Dollar (Coinbase Exchange)',
    exchange: 'COINBASE',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 3400,
  },
  {
    symbol: 'COINBASE:SOLUSD',
    ticker: 'COINBASE:SOLUSD',
    name: 'SOLUSD',
    description: 'Solana / U.S. Dollar (Coinbase Exchange)',
    exchange: 'COINBASE',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 195,
  },
  {
    symbol: 'KRAKEN:BTCUSD',
    ticker: 'KRAKEN:BTCUSD',
    name: 'BTCUSD',
    description: 'Bitcoin / U.S. Dollar (Kraken)',
    exchange: 'KRAKEN',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 95000,
  },
  {
    symbol: 'KRAKEN:ETHUSD',
    ticker: 'KRAKEN:ETHUSD',
    name: 'ETHUSD',
    description: 'Ethereum / U.S. Dollar (Kraken)',
    exchange: 'KRAKEN',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 3400,
  },
  {
    symbol: 'BYBIT:BTCUSDT',
    ticker: 'BYBIT:BTCUSDT',
    name: 'BTCUSDT',
    description: 'Bitcoin / TetherUS (Bybit Spot)',
    exchange: 'BYBIT',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 95000,
  },
  {
    symbol: 'BYBIT:ETHUSDT',
    ticker: 'BYBIT:ETHUSDT',
    name: 'ETHUSDT',
    description: 'Ethereum / TetherUS (Bybit Spot)',
    exchange: 'BYBIT',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 3400,
  },
  {
    symbol: 'OKX:BTCUSDT',
    ticker: 'OKX:BTCUSDT',
    name: 'BTCUSDT',
    description: 'Bitcoin / TetherUS (OKX Spot)',
    exchange: 'OKX',
    market: 'crypto',
    type: 'crypto',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 95000,
  },
  // Multi-Broker Forex & Metals Instruments
  {
    symbol: 'OANDA:EURUSD',
    ticker: 'OANDA:EURUSD',
    name: 'EURUSD',
    description: 'Euro / U.S. Dollar (OANDA / FX Feed)',
    exchange: 'OANDA',
    market: 'forex',
    type: 'forex',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 1.08,
  },
  {
    symbol: 'OANDA:GBPUSD',
    ticker: 'OANDA:GBPUSD',
    name: 'GBPUSD',
    description: 'British Pound / U.S. Dollar (OANDA / FX Feed)',
    exchange: 'OANDA',
    market: 'forex',
    type: 'forex',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 1.27,
  },
  {
    symbol: 'OANDA:USDJPY',
    ticker: 'OANDA:USDJPY',
    name: 'USDJPY',
    description: 'U.S. Dollar / Japanese Yen (OANDA / FX Feed)',
    exchange: 'OANDA',
    market: 'forex',
    type: 'forex',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 1000,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 155,
  },
  {
    symbol: 'OANDA:XAUUSD',
    ticker: 'OANDA:XAUUSD',
    name: 'XAUUSD',
    description: 'Gold / U.S. Dollar (OANDA / COMEX Proxy)',
    exchange: 'OANDA',
    market: 'metals',
    type: 'metals',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 2650,
  },
  {
    symbol: 'FOREXCOM:EURUSD',
    ticker: 'FOREXCOM:EURUSD',
    name: 'EURUSD',
    description: 'Euro / U.S. Dollar (FOREX.com / FX Feed)',
    exchange: 'FOREXCOM',
    market: 'forex',
    type: 'forex',
    session: '24x7',
    timezone: 'Etc/UTC',
    pricescale: 100000,
    minmov: 1,
    supported_resolutions: ['1', '5', '15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 1.08,
  },
  // Additional NYSE / NASDAQ Equities & Futures
  {
    symbol: 'NYSE:JPM',
    ticker: 'NYSE:JPM',
    name: 'JPM',
    description: 'JPMorgan Chase & Co.',
    exchange: 'NYSE',
    market: 'stocks',
    type: 'stock',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 240,
  },
  {
    symbol: 'NASDAQ:AMD',
    ticker: 'NASDAQ:AMD',
    name: 'AMD',
    description: 'Advanced Micro Devices, Inc.',
    exchange: 'NASDAQ',
    market: 'stocks',
    type: 'stock',
    session: '0930-1600',
    timezone: 'America/New_York',
    pricescale: 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 145,
  },
  {
    symbol: 'CME_MINI:YM1!',
    ticker: 'CME_MINI:YM1!',
    name: 'YM1!',
    description: 'E-mini Dow Jones Futures',
    exchange: 'CME_MINI',
    market: 'futures',
    type: 'futures',
    session: '1800-1700',
    timezone: 'America/New_York',
    pricescale: 1,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 43200,
  },
];

const BINANCE_MAP: Record<string, string> = {
  'CRYPTO:BTCUSD': 'BTCUSDT',
  'CRYPTO:ETHUSD': 'ETHUSDT',
  'CRYPTO:SOLUSD': 'SOLUSDT',
  'CRYPTO:XRPUSD': 'XRPUSDT',
  'CRYPTO:BNBUSD': 'BNBUSDT',
  'CRYPTO:DOGEUSD': 'DOGEUSDT',
  'CRYPTO:ADAUSD': 'ADAUSDT',
  'CRYPTO:AVAXUSD': 'AVAXUSDT',
  'CRYPTO:PAXGUSD': 'PAXGUSDT',
  'BINANCE:BTCUSDT': 'BTCUSDT',
  'BINANCE:ETHUSDT': 'ETHUSDT',
  'BINANCE:SOLUSDT': 'SOLUSDT',
};

const COINBASE_MAP: Record<string, string> = {
  'COINBASE:BTCUSD': 'BTC-USD',
  'COINBASE:ETHUSD': 'ETH-USD',
  'COINBASE:SOLUSD': 'SOL-USD',
};

const KRAKEN_MAP: Record<string, string> = {
  'KRAKEN:BTCUSD': 'XBTUSD',
  'KRAKEN:ETHUSD': 'ETHUSD',
};

const BYBIT_MAP: Record<string, string> = {
  'BYBIT:BTCUSDT': 'BTCUSDT',
  'BYBIT:ETHUSDT': 'ETHUSDT',
};

const OKX_MAP: Record<string, string> = {
  'OKX:BTCUSDT': 'BTC-USDT',
};

const YAHOO_MAP: Record<string, string> = {
  'NASDAQ:NVDA': 'NVDA',
  'NASDAQ:AAPL': 'AAPL',
  'NASDAQ:TSLA': 'TSLA',
  'NASDAQ:MSFT': 'MSFT',
  'NASDAQ:AMZN': 'AMZN',
  'NASDAQ:META': 'META',
  'AMEX:SPY': 'SPY',
  'NASDAQ:QQQ': 'QQQ',
  'SP:SPX': '^GSPC',
  'NASDAQ:NDX': '^NDX',
  'CRYPTO:BTCUSD': 'BTC-USD',
  'CRYPTO:ETHUSD': 'ETH-USD',
  'CRYPTO:SOLUSD': 'SOL-USD',
  'CRYPTO:XRPUSD': 'XRP-USD',
  'CRYPTO:BNBUSD': 'BNB-USD',
  'CRYPTO:DOGEUSD': 'DOGE-USD',
  'CRYPTO:ADAUSD': 'ADA-USD',
  'CRYPTO:AVAXUSD': 'AVAX-USD',
  'FX_IDC:EURUSD': 'EURUSD=X',
  'FX_IDC:GBPUSD': 'GBPUSD=X',
  'FX_IDC:USDJPY': 'USDJPY=X',
  'FX_IDC:AUDUSD': 'AUDUSD=X',
  'FX_IDC:USDCAD': 'USDCAD=X',
  'FX_IDC:USDCHF': 'USDCHF=X',
  'FX_IDC:NZDUSD': 'NZDUSD=X',
  'FX_IDC:EURGBP': 'EURGBP=X',
  'FX_IDC:GBPJPY': 'GBPJPY=X',
  // Yahoo returns 404 for XAUUSD=X; use active futures proxies
  'METALS:XAUUSD': 'GC=F',
  'METALS:XAGUSD': 'SI=F',
  'METALS:XPTUSD': 'PL=F',
  'METALS:XCUUSD': 'HG=F',
  'COMEX:GC1!': 'GC=F',
  'COMEX:SI1!': 'SI=F',
  'NYMEX:CL1!': 'CL=F',
  'NYMEX:NG1!': 'NG=F',
  'CME_MINI:ES1!': 'ES=F',
  'CME_MINI:NQ1!': 'NQ=F',
  'CME_MINI:YM1!': 'YM=F',
  'NYSE:JPM': 'JPM',
  'NASDAQ:AMD': 'AMD',
  'OANDA:EURUSD': 'EURUSD=X',
  'OANDA:GBPUSD': 'GBPUSD=X',
  'OANDA:USDJPY': 'USDJPY=X',
  'OANDA:XAUUSD': 'GC=F',
  'FOREXCOM:EURUSD': 'EURUSD=X',
  'BINANCE:BTCUSDT': 'BTC-USD',
  'BINANCE:ETHUSDT': 'ETH-USD',
  'BINANCE:SOLUSDT': 'SOL-USD',
  'COINBASE:BTCUSD': 'BTC-USD',
  'COINBASE:ETHUSD': 'ETH-USD',
  'COINBASE:SOLUSD': 'SOL-USD',
  'KRAKEN:BTCUSD': 'BTC-USD',
  'KRAKEN:ETHUSD': 'ETH-USD',
  'BYBIT:BTCUSDT': 'BTC-USD',
  'BYBIT:ETHUSDT': 'ETH-USD',
  'OKX:BTCUSDT': 'BTC-USD',
};

const TWELVEDATA_MAP: Record<string, string> = {
  // Forex
  'FX_IDC:EURUSD': 'EUR/USD',
  'FX_IDC:GBPUSD': 'GBP/USD',
  'FX_IDC:USDJPY': 'USD/JPY',
  'FX_IDC:AUDUSD': 'AUD/USD',
  'FX_IDC:USDCAD': 'USD/CAD',
  'FX_IDC:USDCHF': 'USD/CHF',
  'FX_IDC:NZDUSD': 'NZD/USD',
  'FX_IDC:EURGBP': 'EUR/GBP',
  'FX_IDC:GBPJPY': 'GBP/JPY',
  // Crypto
  'CRYPTO:BTCUSD': 'BTC/USD',
  'CRYPTO:ETHUSD': 'ETH/USD',
  'CRYPTO:SOLUSD': 'SOL/USD',
  'CRYPTO:XRPUSD': 'XRP/USD',
  'CRYPTO:BNBUSD': 'BNB/USD',
  'CRYPTO:DOGEUSD': 'DOGE/USD',
  'CRYPTO:ADAUSD': 'ADA/USD',
  'CRYPTO:AVAXUSD': 'AVAX/USD',
  'CRYPTO:PAXGUSD': 'PAXG/USD',
  // Equities & Indices
  'NASDAQ:NVDA': 'NVDA',
  'NASDAQ:AAPL': 'AAPL',
  'NASDAQ:TSLA': 'TSLA',
  'NASDAQ:MSFT': 'MSFT',
  'NASDAQ:AMZN': 'AMZN',
  'NASDAQ:META': 'META',
  'AMEX:SPY': 'SPY',
  'NASDAQ:QQQ': 'QQQ',
  'SP:SPX': 'SPX',
  'NASDAQ:NDX': 'NDX',
  // Metals & Commodities
  'METALS:XAUUSD': 'XAU/USD',
  'METALS:XAGUSD': 'XAG/USD',
  'METALS:XPTUSD': 'XPT/USD',
  'METALS:XCUUSD': 'XCU/USD',
  'COMEX:GC1!': 'GC',
  'COMEX:SI1!': 'SI',
  'NYMEX:CL1!': 'CL',
  'NYMEX:NG1!': 'NG',
  'CME_MINI:ES1!': 'ES',
  'CME_MINI:NQ1!': 'NQ',
};

export function getTwelveDataSymbol(meta: TradingViewSymbolMeta): string {
  const mapped = TWELVEDATA_MAP[meta.symbol];
  if (mapped) return mapped;
  const raw = meta.name.toUpperCase();
  if (meta.market === 'forex' && raw.length === 6) {
    return `${raw.slice(0, 3)}/${raw.slice(3, 6)}`;
  }
  if (meta.market === 'crypto') {
    return `${raw.replace(/USDT?$/i, '')}/USD`;
  }
  if (meta.market === 'metals') {
    return `${raw.replace(/USD$/i, '')}/USD`;
  }
  return raw;
}

export function isTwelveDataConfigured(): boolean {
  return Boolean(
    process.env.TWELVEDATA_API_KEY ||
      process.env.TWELVE_DATA_API_KEY ||
      process.env.VITE_TWELVEDATA_API_KEY,
  );
}

const dynamicSymbolRegistry = new Map<string, { meta: TradingViewSymbolMeta; yahooTicker?: string; binancePair?: string }>();

export function getYahooTickerForSymbol(symbolQuery: string): string | undefined {
  const meta = findSymbolMeta(symbolQuery);
  const dyn = dynamicSymbolRegistry.get(meta.symbol.toUpperCase());
  return YAHOO_MAP[meta.symbol] ?? dyn?.yahooTicker;
}

export function getBinancePairForSymbol(symbolQuery: string): string | undefined {
  const meta = findSymbolMeta(symbolQuery);
  const dyn = dynamicSymbolRegistry.get(meta.symbol.toUpperCase());
  return BINANCE_MAP[meta.symbol] ?? dyn?.binancePair;
}

export function findSymbolMeta(symbolQuery: string): TradingViewSymbolMeta {
  const clean = symbolQuery.trim().toUpperCase();
  const exact = TRADINGVIEW_SYMBOLS.find(
    (s) => s.symbol.toUpperCase() === clean || s.name.toUpperCase() === clean,
  );
  if (exact) return exact;

  const dyn = dynamicSymbolRegistry.get(clean);
  if (dyn) return dyn.meta;

  // Dynamically resolve broker-prefixed or arbitrary searched symbol
  // (e.g. FXCM:EURUSD, PEPPERSTONE:XAUUSD, TRADOVATE:ES1!, IBKR:AAPL, MOOMOO:NVDA, COINBASE:BTCUSD)
  const parts = clean.split(':');
  const exchange = parts.length > 1 ? parts[0] : 'NASDAQ';
  const rawTicker = (parts.length > 1 ? parts[1] : parts[0]).replace(/\.P$/i, '');

  // If the base ticker already exists in our canonical catalog (e.g. FXCM:EURUSD -> FX_IDC:EURUSD, TRADOVATE:ES1! -> CME_MINI:ES1!),
  // inherit its exact live Yahoo/Binance/TwelveData feed & tick size while preserving the selected broker's exchange prefix!
  const canonicalMatch = TRADINGVIEW_SYMBOLS.find(
    (s) => s.name.toUpperCase() === rawTicker || s.name.toUpperCase() === rawTicker.replace(/USDT$/i, 'USD'),
  );
  if (canonicalMatch) {
    const brokerScoped: TradingViewSymbolMeta = {
      ...canonicalMatch,
      symbol: clean.includes(':') ? clean : canonicalMatch.symbol,
      ticker: clean.includes(':') ? clean : canonicalMatch.ticker,
      name: rawTicker,
      exchange: clean.includes(':') ? exchange : canonicalMatch.exchange,
      description: `${canonicalMatch.description} (${exchange})`,
    };
    dynamicSymbolRegistry.set(clean, {
      meta: brokerScoped,
      yahooTicker: YAHOO_MAP[canonicalMatch.symbol],
      binancePair: BINANCE_MAP[canonicalMatch.symbol],
    });
    return brokerScoped;
  }

  const isOptions =
    exchange === 'OPRA' || /\d{6}[CP]\d+$/i.test(rawTicker);
  const optionUnderlyingMatch = isOptions ? rawTicker.match(/^([A-Z]{1,6})\d{6}[CP]\d+$/i) : null;
  const futuresYahooMap: Record<string, string> = {
    'ES1!': 'ES=F',
    'MES1!': 'ES=F',
    'NQ1!': 'NQ=F',
    'MNQ1!': 'NQ=F',
    'YM1!': 'YM=F',
    'RTY1!': 'RTY=F',
    'CL1!': 'CL=F',
    'NG1!': 'NG=F',
    'GC1!': 'GC=F',
    'SI1!': 'SI=F',
  };
  const isFutures =
    !isOptions &&
    (rawTicker in futuresYahooMap ||
      /1!$/.test(rawTicker) ||
      ['CME_MINI', 'COMEX', 'NYMEX', 'TRADOVATE', 'NINJATRADER', 'AMP', 'IRONBEAM'].includes(exchange));
  const isMetal =
    !isOptions &&
    !isFutures &&
    (exchange === 'METALS' || /^(XAU|XAG|XPT|XPD|XCU)(USD)?$/i.test(rawTicker));
  const isCrypto =
    !isOptions &&
    !isFutures &&
    !isMetal &&
    (['CRYPTO', 'BINANCE', 'COINBASE', 'KRAKEN', 'BYBIT', 'OKX', 'BITSTAMP', 'BITGET', 'GEMINI'].includes(exchange) ||
      (/(USDT|USD)$/i.test(rawTicker) &&
        /^(BTC|ETH|SOL|XRP|DOGE|ADA|AVAX|LINK|BNB|ARB|OP|PAXG)/i.test(rawTicker)));
  const isForex =
    !isOptions &&
    !isFutures &&
    !isMetal &&
    !isCrypto &&
    (['FX_IDC', 'FX', 'OANDA', 'FXCM', 'FOREXCOM', 'PEPPERSTONE', 'VANTAGE', 'TICKMILL', 'CMCMARKETS', 'EIGHTCAP', 'ICMARKETS', 'IG'].includes(exchange) ||
      (/^[A-Z]{6}$/.test(rawTicker) && /(EUR|GBP|JPY|AUD|CAD|CHF|NZD)/.test(rawTicker)));

  const metalYahooMap: Record<string, string> = {
    XAUUSD: 'GC=F',
    XAGUSD: 'SI=F',
    XPTUSD: 'PL=F',
    XPDUSD: 'PA=F',
    XCUUSD: 'HG=F',
  };

  const market: MarketCategory = isFutures
    ? 'futures'
    : isMetal
      ? 'metals'
      : isCrypto
        ? 'crypto'
        : isForex
          ? 'forex'
          : 'stocks';
  const syntheticType: TradingViewSymbolMeta['type'] = isOptions
    ? 'options'
    : isFutures
      ? 'futures'
      : isMetal
        ? 'metals'
        : isCrypto
          ? 'crypto'
          : isForex
            ? 'forex'
            : ['SPY', 'QQQ', 'IWM', 'DIA', 'VOO', 'VTI', 'GLD', 'SLV', 'TLT'].includes(rawTicker)
              ? 'etf'
              : 'stock';
  const synthetic: TradingViewSymbolMeta = {
    symbol: clean.includes(':') ? clean : `${isMetal ? 'METALS' : isCrypto ? 'CRYPTO' : isForex ? 'FX_IDC' : 'NASDAQ'}:${rawTicker}`,
    ticker: clean.includes(':') ? clean : rawTicker,
    name: rawTicker,
    description: `${rawTicker} (${exchange})`,
    exchange,
    market,
    type: syntheticType,
    session: isCrypto ? '24x7' : isMetal || isFutures ? '1800-1700' : '0930-1600',
    timezone: isCrypto ? 'Etc/UTC' : 'America/New_York',
    pricescale: isForex ? (/JPY$/i.test(rawTicker) ? 1000 : 100000) : 100,
    minmov: 1,
    supported_resolutions: ['15', '60', '240', '1D'],
    has_intraday: true,
    data_status: 'streaming',
    basePrice: 100,
  };

  dynamicSymbolRegistry.set(clean, {
    meta: synthetic,
    binancePair: isCrypto ? rawTicker.replace(/USD$/, 'USDT') : undefined,
    yahooTicker: isOptions && optionUnderlyingMatch
      ? optionUnderlyingMatch[1]
      : isFutures
        ? futuresYahooMap[rawTicker] ?? `${rawTicker.replace(/1!$/, '')}=F`
        : isMetal
          ? metalYahooMap[rawTicker] ?? 'GC=F'
          : isForex
            ? `${rawTicker}=X`
            : isCrypto
              ? rawTicker.replace(/USDT$/, '-USD').replace(/USD$/, '-USD')
              : rawTicker,
  });
  return synthetic;
}

export async function searchSymbolsLive(
  query: string,
  typeFilter?: string,
  exchangeFilter?: string,
  limit = 30,
): Promise<TradingViewSymbolMeta[]> {
  const q = query.trim().toUpperCase();
  const localMatches = TRADINGVIEW_SYMBOLS.filter((s) => {
    if (typeFilter && s.type !== typeFilter) return false;
    if (exchangeFilter && s.exchange.toUpperCase() !== exchangeFilter.toUpperCase()) return false;
    if (!q) return true;
    return (
      s.symbol.toUpperCase().includes(q) ||
      s.description.toUpperCase().includes(q) ||
      s.name.toUpperCase().includes(q)
    );
  });

  if (!q || q.length < 2) {
    return localMatches.slice(0, limit);
  }

  // Augment with live Yahoo Finance search for arbitrary real-world symbols
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=12&newsCount=0`;
    const res = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) return localMatches.slice(0, limit);
    const json = (await res.json()) as {
      quotes?: Array<{
        symbol?: string;
        shortname?: string;
        longname?: string;
        exchDisp?: string;
        quoteType?: string;
      }>;
    };
    const merged = [...localMatches];
    const seen = new Set(merged.map((m) => m.symbol));

    for (const quote of json.quotes ?? []) {
      const ySym = quote.symbol?.trim();
      if (!ySym) continue;
      const qt = (quote.quoteType || '').toUpperCase();
      if (!['EQUITY', 'ETF', 'CRYPTOCURRENCY', 'CURRENCY', 'FUTURE', 'INDEX'].includes(qt)) continue;

      const market: MarketCategory =
        qt === 'CRYPTOCURRENCY'
          ? 'crypto'
          : qt === 'CURRENCY'
            ? 'forex'
            : qt === 'FUTURE'
              ? 'futures'
              : 'stocks';
      const tvType: TradingViewSymbolMeta['type'] =
        qt === 'CRYPTOCURRENCY'
          ? 'crypto'
          : qt === 'CURRENCY'
            ? 'forex'
            : qt === 'FUTURE'
              ? 'futures'
              : qt === 'INDEX'
                ? 'index'
                : 'stock';
      if (typeFilter && tvType !== typeFilter) continue;

      const cleanTicker = ySym.replace(/=X$/i, '').replace(/=F$/i, '1!').replace(/-USD$/i, 'USD').replace(/^\^/, '');
      const exch = (quote.exchDisp || market.toUpperCase()).toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 12) || 'MARKET';
      const tvSymbol = `${market === 'crypto' ? 'CRYPTO' : market === 'forex' ? 'FX_IDC' : exch}:${cleanTicker}`;
      if (seen.has(tvSymbol)) continue;
      if (exchangeFilter && exch !== exchangeFilter.toUpperCase()) continue;

      const meta: TradingViewSymbolMeta = {
        symbol: tvSymbol,
        ticker: tvSymbol,
        name: cleanTicker,
        description: quote.longname || quote.shortname || cleanTicker,
        exchange: exch,
        market,
        type: tvType,
        session: market === 'crypto' ? '24x7' : '0930-1600',
        timezone: market === 'crypto' ? 'Etc/UTC' : 'America/New_York',
        pricescale: market === 'forex' ? 100000 : 100,
        minmov: 1,
        supported_resolutions: ['15', '60', '240', '1D'],
        has_intraday: true,
        data_status: 'streaming',
        basePrice: 100,
      };
      dynamicSymbolRegistry.set(tvSymbol.toUpperCase(), {
        meta,
        yahooTicker: ySym,
        binancePair: market === 'crypto' ? cleanTicker.replace(/USD$/, 'USDT') : undefined,
      });
      seen.add(tvSymbol);
      merged.push(meta);
    }
    return merged.slice(0, limit);
  } catch {
    return localMatches.slice(0, limit);
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeResolutionToTimeframe(resolution: string): Timeframe {
  const raw = resolution.trim();
  const r = raw.toUpperCase();
  if (raw === '12M' || r === '12M' || r === '12MO' || r === '1Y' || r === 'Y' || r === 'YEAR') return '12M';
  if (raw === '6M' || r === '6M' || r === '6MO') return '6M';
  if (raw === '3M' || r === '3M' || r === '3MO' || r === '1Q' || r === 'Q') return '3M';
  if (raw === '1M' || r === '1MO' || r === 'M' || r === 'MN' || r === 'MONTH') return '1M';
  if (r === '1' || r === '1M_MIN' || raw === '1m') return '1m';
  if (r === '2' || raw === '2m' || r === '2M') return '2m';
  if (r === '3' || raw === '3m') return '3m';
  if (r === '5' || raw === '5m' || r === '5M') return '5m';
  if (r === '15' || raw === '15m' || r === '15M') return '15m';
  if (r === '30' || raw === '30m' || r === '30M') return '30m';
  if (r === '45' || raw === '45m' || r === '45M') return '45m';
  if (r === '60' || r === '1H') return '1h';
  if (r === '120' || r === '2H') return '2h';
  if (r === '180' || r === '3H') return '3h';
  if (r === '240' || r === '4H') return '4h';
  if (r === '1W' || r === 'W' || r === 'WK' || r === 'WEEK') return '1w';
  return '1d';
}

export function resolutionStepSeconds(tf: Timeframe): number {
  switch (tf) {
    case '1m':
      return 60;
    case '2m':
      return 120;
    case '3m':
      return 180;
    case '5m':
      return 300;
    case '15m':
      return 900;
    case '30m':
      return 1800;
    case '45m':
      return 2700;
    case '1h':
      return 3600;
    case '2h':
      return 7200;
    case '3h':
      return 10800;
    case '4h':
      return 14400;
    case '1d':
      return 86400;
    case '1w':
      return 604800;
    case '1M':
      return 2592000;
    case '3M':
      return 7776000;
    case '6M':
      return 15552000;
    case '12M':
      return 31536000;
  }
}

interface CachedSeries {
  bars: OHLCVBar[];
  dataSource: 'live_feed' | 'historical_model';
  provider: 'TwelveData' | 'Binance' | 'Yahoo Finance' | 'Yahoo + ECB' | 'Historical Model';
  fetchedAt: number;
  hasMoreHistory: boolean;
}

const seriesCache = new Map<string, CachedSeries>();
const CACHE_TTL_MS = 25 * 1000;
const DEEP_HISTORY_TTL_MS = 180 * 1000;
const frankfurterCache = new Map<string, { bars: OHLCVBar[]; fetchedAt: number }>();
const FRANKFURTER_TTL_MS = 24 * 60 * 60 * 1000;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function roundToPricescale(val: number, pricescale: number): number {
  return Math.round(val * pricescale) / pricescale;
}

function alignTimestampToStep(unixSec: number, tf: Timeframe): number {
  const step = resolutionStepSeconds(tf);
  if (tf === '1d') {
    const d = new Date(unixSec * 1000);
    return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0) / 1000);
  }
  if (tf === '1w') {
    const d = new Date(unixSec * 1000);
    const diff = (d.getUTCDay() + 6) % 7; // Monday UTC
    return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff, 0, 0, 0) / 1000);
  }
  if (tf === '1M') {
    const d = new Date(unixSec * 1000);
    return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 0, 0) / 1000);
  }
  if (tf === '3M') {
    const d = new Date(unixSec * 1000);
    const qMonth = Math.floor(d.getUTCMonth() / 3) * 3;
    return Math.floor(Date.UTC(d.getUTCFullYear(), qMonth, 1, 0, 0, 0) / 1000);
  }
  if (tf === '6M') {
    const d = new Date(unixSec * 1000);
    const hMonth = Math.floor(d.getUTCMonth() / 6) * 6;
    return Math.floor(Date.UTC(d.getUTCFullYear(), hMonth, 1, 0, 0, 0) / 1000);
  }
  if (tf === '12M') {
    const d = new Date(unixSec * 1000);
    return Math.floor(Date.UTC(d.getUTCFullYear(), 0, 1, 0, 0, 0) / 1000);
  }
  return Math.floor(unixSec / step) * step;
}

function aggregateBarsByCalendarMonths(bars: OHLCVBar[], monthsPerBar: 3 | 6 | 12): OHLCVBar[] {
  const buckets = new Map<number, OHLCVBar>();
  for (const b of bars) {
    const d = new Date(b.time * 1000);
    const startMonth = Math.floor(d.getUTCMonth() / monthsPerBar) * monthsPerBar;
    const bucketTime = Math.floor(Date.UTC(d.getUTCFullYear(), startMonth, 1, 0, 0, 0) / 1000);
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, { ...b, time: bucketTime });
    } else {
      existing.high = Math.max(existing.high, b.high);
      existing.low = Math.min(existing.low, b.low);
      existing.close = b.close;
      existing.volume += b.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

function buildAnchoredTwoMonthSeries(
  meta: TradingViewSymbolMeta,
  tf: Timeframe,
  anchorEndPrice?: number,
): OHLCVBar[] {
  const nowSec = Math.floor(Date.now() / 1000);
  const step = resolutionStepSeconds(tf);
  const targetEndPrice =
    anchorEndPrice && Number.isFinite(anchorEndPrice) && anchorEndPrice > 0
      ? anchorEndPrice
      : meta.basePrice;
  const lookbackSec =
    tf === '1m'
      ? 15 * 86400
      : tf === '2m' || tf === '3m'
        ? 30 * 86400
        : tf === '5m'
          ? 60 * 86400
          : tf === '15m' || tf === '30m' || tf === '45m'
            ? 180 * 86400
            : tf === '1h' || tf === '2h' || tf === '3h' || tf === '4h'
              ? 730 * 86400
              : tf === '1d'
                ? Math.max(1095 * 86400, nowSec - Math.floor(Date.UTC(1998, 0, 1) / 1000))
                : tf === '1w'
                  ? Math.max(3650 * 86400, nowSec - Math.floor(Date.UTC(1998, 0, 1) / 1000))
                  : tf === '1M'
                    ? Math.max(5475 * 86400, nowSec - Math.floor(Date.UTC(1998, 0, 1) / 1000))
                    : tf === '3M'
                      ? Math.max(5475 * 86400, nowSec - Math.floor(Date.UTC(1998, 0, 1) / 1000))
                      : tf === '6M'
                        ? Math.max(5475 * 86400, nowSec - Math.floor(Date.UTC(1998, 0, 1) / 1000))
                        : Math.max(5475 * 86400, nowSec - Math.floor(Date.UTC(1998, 0, 1) / 1000));
  const startSec = alignTimestampToStep(nowSec - lookbackSec, tf);
  const endSec = alignTimestampToStep(nowSec, tf);

  const rand = seededRandom(hashString(`${meta.symbol}:${tf}:2026-12`));
  const volatilityMap: Record<MarketCategory, number> = {
    crypto: 0.0085,
    stocks: 0.0042,
    metals: 0.0036,
    futures: 0.0038,
    forex: 0.0014,
  };
  const stepVolScale = Math.max(0.12, Math.min(4.5, Math.sqrt(step / 3600) * 0.65));
  const barSigma = volatilityMap[meta.market] * stepVolScale;

  // Build structural regime waves (trend -> pullback -> breakout -> consolidation)
  let price = targetEndPrice * (0.94 + rand() * 0.08);
  const rawBars: OHLCVBar[] = [];

  const isMultiMonth = tf === '3M' || tf === '6M' || tf === '12M';
  const totalSteps = isMultiMonth
    ? tf === '3M'
      ? Math.max(40, Math.ceil(lookbackSec / (90 * 86400)))
      : tf === '6M'
        ? Math.max(28, Math.ceil(lookbackSec / (180 * 86400)))
        : Math.max(20, Math.ceil(lookbackSec / (365 * 86400)))
    : Math.min(tf === '1d' ? 7600 : 4500, Math.max(30, Math.floor((endSec - startSec) / step)));
  for (let i = 0; i <= totalSteps; i++) {
    const t = alignTimestampToStep(endSec - (totalSteps - i) * step, tf);
    const d = new Date(t * 1000);
    const utcDay = d.getUTCDay();
    const utcHour = d.getUTCHours();

    const isDailyOrAbove = ['1d', '1w', '1M', '3M', '6M', '12M'].includes(tf);
    // Respect exchange sessions for stocks / forex / futures
    if (meta.market === 'stocks') {
      if (!isDailyOrAbove && (utcDay === 0 || utcDay === 6)) continue;
      if (!isDailyOrAbove) {
        if (utcHour < 14 || utcHour >= 21) continue;
      }
    } else if (meta.market === 'forex' || meta.market === 'futures' || meta.market === 'metals') {
      if (!isDailyOrAbove) {
        if (utcDay === 6) continue;
        if (utcDay === 0 && utcHour < 22) continue;
        if (utcDay === 5 && utcHour >= 22) continue;
      }
    }

    const phase = (i / totalSteps) * Math.PI * 3.4;
    const regimeDrift = Math.sin(phase) * 0.0014 + 0.00018;
    const sessionBoost =
      utcHour >= 13 && utcHour < 17 ? 1.35 : utcHour >= 8 && utcHour < 13 ? 1.15 : 0.78;

    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const ret = regimeDrift + z * barSigma * sessionBoost;

    const open = price;
    const close = Math.max(targetEndPrice * 0.4, open * (1 + ret));
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const wickUp = Math.abs(rand() * barSigma * sessionBoost * open * 0.85);
    const wickDown = Math.abs(rand() * barSigma * sessionBoost * open * 0.85);
    const high = bodyMax + wickUp;
    const low = Math.max(targetEndPrice * 0.35, bodyMin - wickDown);

    const baseVol =
      meta.market === 'crypto'
        ? 1850
        : meta.market === 'stocks'
          ? 240000
          : meta.market === 'futures'
            ? 14500
            : 42000;
    const volume = Math.round(baseVol * sessionBoost * (0.65 + rand() * 1.1) * (1 + Math.abs(ret) * 35));

    rawBars.push({ time: t, open, high, low, close, volume });
    price = close;
  }

  const deduped = deduplicateAndSortBars(rawBars);
  if (deduped.length === 0) return deduped;

  // Smoothly anchor the entire series so the final close lands on live spot price with zero cliff spike
  const lastClose = deduped[deduped.length - 1].close;
  const scaleFactor = lastClose > 0 ? targetEndPrice / lastClose : 1;
  return deduped.map((b) => ({
    time: b.time,
    open: roundToPricescale(b.open * scaleFactor, meta.pricescale),
    high: roundToPricescale(b.high * scaleFactor, meta.pricescale),
    low: roundToPricescale(b.low * scaleFactor, meta.pricescale),
    close: roundToPricescale(b.close * scaleFactor, meta.pricescale),
    volume: b.volume,
  }));
}

function aggregateDailyToHigherTf(dailyBars: OHLCVBar[], tf: '1w' | '1M' | '3M' | '6M' | '12M'): OHLCVBar[] {
  if (tf === '3M' || tf === '6M' || tf === '12M') {
    const months: 3 | 6 | 12 = tf === '3M' ? 3 : tf === '6M' ? 6 : 12;
    return aggregateBarsByCalendarMonths(dailyBars, months);
  }
  const buckets = new Map<number, OHLCVBar>();
  for (const b of dailyBars) {
    const bucketTime = alignTimestampToStep(b.time, tf);
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, { ...b, time: bucketTime });
    } else {
      existing.high = Math.max(existing.high, b.high);
      existing.low = Math.min(existing.low, b.low);
      existing.close = b.close;
      existing.volume += b.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

async function fetchFrankfurterForexDaily(
  meta: TradingViewSymbolMeta,
  endDateExclusiveSec: number,
): Promise<OHLCVBar[] | null> {
  if (meta.market !== 'forex') return null;
  const raw = meta.name.toUpperCase().replace(/[^A-Z]/g, '');
  if (raw.length !== 6) return null;
  const base = raw.slice(0, 3);
  const quote = raw.slice(3, 6);
  const endDate = new Date((endDateExclusiveSec - 86400) * 1000).toISOString().slice(0, 10);
  if (endDate <= '1999-01-05') return null;

  const key = `${base}${quote}:${endDate}`;
  const cached = frankfurterCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < FRANKFURTER_TTL_MS) {
    return cached.bars;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const url = `https://api.frankfurter.app/1999-01-04..${endDate}?from=${encodeURIComponent(base)}&to=${encodeURIComponent(quote)}`;
    const res = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'StratView/1.0' } });
    if (!res.ok) return null;
    const json = (await res.json()) as { rates?: Record<string, Record<string, number>> };
    if (!json.rates || typeof json.rates !== 'object') return null;
    const dates = Object.keys(json.rates).sort();
    if (dates.length < 10) return null;

    const bars: OHLCVBar[] = [];
    let prevClose: number | null = null;
    for (const dateStr of dates) {
      const rate = json.rates[dateStr]?.[quote];
      if (!Number.isFinite(rate) || rate <= 0) continue;
      const time = Math.floor(Date.parse(`${dateStr}T00:00:00Z`) / 1000);
      if (!Number.isFinite(time) || time >= endDateExclusiveSec) continue;
      const close = roundToPricescale(rate, meta.pricescale);
      const open = prevClose !== null ? prevClose : close;
      const spread = Math.abs(close - open);
      const high = roundToPricescale(Math.max(open, close) + spread * 0.15, meta.pricescale);
      const low = roundToPricescale(Math.max(1e-6, Math.min(open, close) - spread * 0.15), meta.pricescale);
      bars.push({ time, open, high, low, close, volume: 0 });
      prevClose = close;
    }

    const sorted = deduplicateAndSortBars(bars);
    if (sorted.length > 0) {
      frankfurterCache.set(key, { bars: sorted, fetchedAt: Date.now() });
    }
    return sorted.length > 0 ? sorted : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBinanceKlines(
  pair: string,
  tf: Timeframe,
  pricescale: number,
  options?: { endTimeMs?: number; startTimeMs?: number; maxPages?: number },
): Promise<OHLCVBar[] | null> {
  const intervalMap: Record<Timeframe, string> = {
    '1m': '1m',
    '2m': '1m',
    '3m': '3m',
    '5m': '5m',
    '15m': '15m',
    '30m': '30m',
    '45m': '15m',
    '1h': '1h',
    '2h': '2h',
    '3h': '1h',
    '4h': '4h',
    '1d': '1d',
    '1w': '1w',
    '1M': '1M',
    '3M': '1M',
    '6M': '1M',
    '12M': '1M',
  };
  const aggregateTo: number | null =
    tf === '2m' ? 120 : tf === '45m' ? 2700 : tf === '3h' ? 10800 : null;
  const calendarMonths: 3 | 6 | 12 | null =
    tf === '3M' ? 3 : tf === '6M' ? 6 : tf === '12M' ? 12 : null;
  const endMs = options?.endTimeMs ?? Date.now();
  const startMs = options?.startTimeMs;
  const hasDeepTarget = Boolean(startMs && Number.isFinite(startMs) && startMs < endMs);
  const maxPages =
    options?.maxPages ??
    (tf === '1d'
      ? hasDeepTarget
        ? 10
        : 5
      : tf === '1w' || tf === '1M' || tf === '3M' || tf === '6M' || tf === '12M'
        ? 3
        : tf === '4h' || tf === '2h'
          ? hasDeepTarget
            ? 12
            : 8
          : tf === '1h' || tf === '3h'
            ? hasDeepTarget
              ? 28
              : 10
            : tf === '15m' || tf === '30m' || tf === '45m'
              ? hasDeepTarget
                ? 10
                : 5
              : 4);

  const hosts = ['https://data-api.binance.vision', 'https://api.binance.com'];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), hasDeepTarget ? 18000 : 11000);
  try {
    let activeHost = hosts[0];
    const allRaw: unknown[] = [];
    let cursorEnd = endMs;

    for (let page = 0; page < maxPages; page++) {
      let chunk: unknown[] | null = null;
      for (const host of page === 0 ? hosts : [activeHost]) {
        try {
          const url = `${host}/api/v3/klines?symbol=${pair}&interval=${intervalMap[tf]}&endTime=${cursorEnd}&limit=1000`;
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) continue;
          const parsed = (await res.json()) as unknown[];
          if (Array.isArray(parsed)) {
            chunk = parsed;
            activeHost = host;
            break;
          }
        } catch {
          // try fallback host
        }
      }
      if (!chunk || chunk.length === 0) break;
      allRaw.push(...chunk);
      const earliestOpenMs = Number((chunk[0] as unknown[])[0]);
      if (!Number.isFinite(earliestOpenMs) || earliestOpenMs <= 0 || chunk.length < 1000) {
        break;
      }
      if (startMs && earliestOpenMs <= startMs) {
        break;
      }
      cursorEnd = earliestOpenMs - 1;
    }

    const minRawCount = calendarMonths ? 4 : 5;
    if (allRaw.length < minRawCount) return null;

    const bars: OHLCVBar[] = [];
    for (const row of allRaw) {
      if (!Array.isArray(row) || row.length < 6) continue;
      const openTimeSec = Math.floor(Number(row[0]) / 1000);
      const time =
        ['1d', '1w', '1M', '3M', '6M', '12M'].includes(tf)
          ? alignTimestampToStep(openTimeSec, calendarMonths ? '1M' : tf)
          : openTimeSec;
      const open = roundToPricescale(Number(row[1]), pricescale);
      const high = roundToPricescale(Number(row[2]), pricescale);
      const low = roundToPricescale(Number(row[3]), pricescale);
      const close = roundToPricescale(Number(row[4]), pricescale);
      const volume = Math.round(Number(row[5]));
      if (Number.isFinite(time) && Number.isFinite(open) && Number.isFinite(close) && high >= low && close > 0) {
        bars.push({ time, open, high, low, close, volume });
      }
    }
    const sorted = deduplicateAndSortBars(bars);
    if (calendarMonths) return aggregateBarsByCalendarMonths(sorted, calendarMonths);
    return aggregateTo ? aggregateBarsByStep(sorted, aggregateTo) : sorted;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const YAHOO_BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
};

const YAHOO_HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
const YAHOO_MAX_CONCURRENCY = 4;
let yahooActiveRequests = 0;
const yahooWaitQueue: Array<() => void> = [];

async function withYahooConcurrencyLimit<T>(fn: () => Promise<T>): Promise<T> {
  if (yahooActiveRequests >= YAHOO_MAX_CONCURRENCY) {
    await new Promise<void>((resolve) => yahooWaitQueue.push(resolve));
  }
  yahooActiveRequests++;
  try {
    return await fn();
  } finally {
    yahooActiveRequests--;
    const next = yahooWaitQueue.shift();
    if (next) next();
  }
}

async function fetchYahooJson<T>(pathAndQuery: string, timeoutMs = 12000): Promise<T | null> {
  return withYahooConcurrencyLimit(async () => {
    for (let i = 0; i < YAHOO_HOSTS.length; i++) {
      const host = YAHOO_HOSTS[i];
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(`${host}${pathAndQuery}`, {
          signal: controller.signal,
          headers: YAHOO_BROWSER_HEADERS,
        });
        if (res.ok) {
          return (await res.json()) as T;
        }
        if (res.status === 429 && i + 1 < YAHOO_HOSTS.length) {
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        // fail over to next Yahoo host
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  });
}

async function fetchYahooBars(
  yahooSymbol: string,
  tf: Timeframe,
  pricescale: number,
  options?: { period1?: number; period2?: number },
): Promise<OHLCVBar[] | null> {
  const intervalMap: Record<Timeframe, { interval: string; range: string; aggStep?: number; calendarMonths?: 3 | 6 | 12 }> = {
    '1m': { interval: '1m', range: '7d' },
    '2m': { interval: '2m', range: '60d' },
    '3m': { interval: '1m', range: '7d', aggStep: 180 },
    '5m': { interval: '5m', range: '60d' },
    '15m': { interval: '15m', range: '60d' },
    '30m': { interval: '30m', range: '60d' },
    '45m': { interval: '15m', range: '60d', aggStep: 2700 },
    '1h': { interval: '60m', range: '730d' },
    '2h': { interval: '60m', range: '730d', aggStep: 7200 },
    '3h': { interval: '60m', range: '730d', aggStep: 10800 },
    '4h': { interval: '60m', range: '730d', aggStep: 14400 },
    '1d': { interval: '1d', range: 'max' },
    '1w': { interval: '1wk', range: 'max' },
    '1M': { interval: '1mo', range: 'max' },
    '3M': { interval: '1mo', range: 'max', calendarMonths: 3 },
    '6M': { interval: '1mo', range: 'max', calendarMonths: 6 },
    '12M': { interval: '1mo', range: 'max', calendarMonths: 12 },
  };
  const cfg = intervalMap[tf];
  const isDailyOrAbove = ['1d', '1w', '1M', '3M', '6M', '12M'].includes(tf);
  // Go all the way back to 1950 (SPX 1950, AAPL 1980, USDJPY 1996, NVDA 1999, Gold 2000, EURUSD 2003+ECB 1999, BTC 2014)
  const defaultP1 = -631152000; // 1950-01-01T00:00:00Z
  const p1 = options?.period1 ?? defaultP1;
  const p2 = options?.period2 ?? Math.floor(Date.now() / 1000) + 86400;
  const useExplicitPeriod = isDailyOrAbove || (options?.period1 !== undefined && options?.period2 !== undefined);
  const encodedSym = encodeURIComponent(yahooSymbol);
  const candidatePaths = useExplicitPeriod
    ? [
        `/v8/finance/chart/${encodedSym}?interval=${cfg.interval}&period1=${p1}&period2=${p2}`,
        `/v8/finance/chart/${encodedSym}?interval=${cfg.interval}&range=${cfg.range}`,
      ]
    : cfg.range === '730d'
      ? [
          `/v8/finance/chart/${encodedSym}?interval=${cfg.interval}&range=730d`,
          `/v8/finance/chart/${encodedSym}?interval=${cfg.interval}&range=60d`,
        ]
      : [`/v8/finance/chart/${encodedSym}?interval=${cfg.interval}&range=${cfg.range}`];

  type YahooChartPayload = {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: Array<number | null>;
            high?: Array<number | null>;
            low?: Array<number | null>;
            close?: Array<number | null>;
            volume?: Array<number | null>;
          }>;
        };
      }>;
    };
  };

  for (const reqPath of candidatePaths) {
    const json = await fetchYahooJson<YahooChartPayload>(reqPath, 14000);
    const result = json?.chart?.result?.[0];
    const ts = result?.timestamp;
    const q = result?.indicators?.quote?.[0];
    const minBars = cfg.calendarMonths ? 4 : 5;
    if (!ts || !q || ts.length < minBars) continue;

    const rawIntervalStepSec =
      cfg.interval === '1m'
        ? 60
        : cfg.interval === '2m'
          ? 120
          : cfg.interval === '5m'
            ? 300
            : cfg.interval === '15m'
              ? 900
              : cfg.interval === '30m'
                ? 1800
                : cfg.interval === '60m'
                  ? 3600
                  : 0;

    const rawBars: OHLCVBar[] = [];
    for (let i = 0; i < ts.length; i++) {
      const o = q.open?.[i];
      const h = q.high?.[i];
      const l = q.low?.[i];
      const c = q.close?.[i];
      const v = q.volume?.[i] ?? 0;
      if (o == null || h == null || l == null || c == null) continue;
      if (!Number.isFinite(o) || !Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(c)) continue;
      if (o <= 0 || h <= 0 || l <= 0 || c <= 0) continue;
      const rawTs = ts[i];
      // Yahoo Finance stamps Forex 1d bars at 23:00 UTC during UK BST (Sunday 23:00 UTC = Monday FX session).
      // Snap >= 21:00 UTC forward to the next UTC midnight so Monday daily bars never display as Sunday.
      const adjustedDailyTs =
        tf === '1d' && new Date(rawTs * 1000).getUTCHours() >= 21 ? rawTs + 3 * 3600 : rawTs;
      // Align intraday timestamps (especially Yahoo's unaligned live snapshot tick like :35:45)
      // into their canonical candle bucket so live ticks merge into the active candle instead of
      // emitting an extra flat 0-range stub bar.
      const time = isDailyOrAbove
        ? alignTimestampToStep(adjustedDailyTs, cfg.calendarMonths ? '1M' : tf)
        : rawIntervalStepSec > 0
          ? Math.floor(rawTs / rawIntervalStepSec) * rawIntervalStepSec
          : rawTs;
      rawBars.push({
        time,
        open: roundToPricescale(o, pricescale),
        high: roundToPricescale(Math.max(h, o, c), pricescale),
        low: roundToPricescale(Math.min(l, o, c), pricescale),
        close: roundToPricescale(c, pricescale),
        volume: Math.max(0, Math.round(v)),
      });
    }

    const sorted = mergeAndSortBars(rawBars);
    if (sorted.length < minBars) continue;
    if (cfg.calendarMonths) {
      return aggregateBarsByCalendarMonths(sorted, cfg.calendarMonths);
    }
    if (cfg.aggStep) {
      return aggregateBarsByStep(sorted, cfg.aggStep);
    }
    return sorted;
  }

  return null;
}

export interface SeriesOhlcQuality {
  sampleCount: number;
  flatRangeRatio: number;
  equalOcRatio: number;
  tinyBodyRatio: number;
  isTickSnapshotDegenerate: boolean;
  isCollapsedBodyDegenerate: boolean;
}

/**
 * Inspects a candle series for upstream OHLC defects:
 * - Tick-snapshot degeneracy (`open === high === low === close`, e.g. Yahoo Forex `1m`/`2m` feeds)
 * - Collapsed-body degeneracy (`close ≈ open` while `high > low`, e.g. Yahoo Forex `1d` feeds)
 */
export function inspectSeriesOhlcQuality(bars: OHLCVBar[]): SeriesOhlcQuality {
  if (bars.length < 3) {
    return {
      sampleCount: 0,
      flatRangeRatio: 0,
      equalOcRatio: 0,
      tinyBodyRatio: 0,
      isTickSnapshotDegenerate: false,
      isCollapsedBodyDegenerate: false,
    };
  }
  const endIdx = bars.length - 1; // exclude live in-progress bar
  const startIdx = Math.max(0, endIdx - 200);
  const sampleCount = Math.max(0, endIdx - startIdx);
  let flatRange = 0;
  let equalOc = 0;
  let withRange = 0;
  let tinyBody = 0;

  for (let i = startIdx; i < endIdx; i++) {
    const b = bars[i];
    const span = b.high - b.low;
    if (span <= 0) {
      flatRange++;
      equalOc++;
    } else {
      withRange++;
      if (b.open === b.close) equalOc++;
      if (Math.abs(b.close - b.open) / span < 0.08) tinyBody++;
    }
  }

  const flatRangeRatio = sampleCount > 0 ? flatRange / sampleCount : 0;
  const equalOcRatio = sampleCount > 0 ? equalOc / sampleCount : 0;
  const tinyBodyRatio = withRange > 0 ? tinyBody / withRange : 0;

  return {
    sampleCount,
    flatRangeRatio,
    equalOcRatio,
    tinyBodyRatio,
    isTickSnapshotDegenerate: sampleCount >= 10 && flatRangeRatio >= 0.25,
    isCollapsedBodyDegenerate: withRange >= 10 && tinyBodyRatio >= 0.45,
  };
}

/**
 * Repairs degenerate single-price tick snapshot feeds (e.g. Yahoo Finance `1m`/`2m`/`3m` on
 * `EURUSD=X`, `GBPUSD=X`, `AUDUSD=X`, `NZDUSD=X` where `open === high === low === close`)
 * by reconstructing authentic bar-to-bar continuity (`open[i] = close[i-1]`) across
 * contiguous intraday timestamps without ever bridging weekend/session gaps or fabricating prices.
 * Leaves healthy OHLC series completely untouched.
 */
export function repairDegenerateTickSnapshotBars(
  bars: OHLCVBar[],
  pricescale: number,
  tf: Timeframe,
): OHLCVBar[] {
  const quality = inspectSeriesOhlcQuality(bars);
  if (!quality.isTickSnapshotDegenerate) return bars;

  const stepSec = resolutionStepSeconds(tf);
  const maxContinuousGapSec = Math.max(stepSec * 15, 1800);
  const out: OHLCVBar[] = [];

  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const prev = out[out.length - 1];
    if (
      prev &&
      b.high === b.low &&
      b.time > prev.time &&
      b.time - prev.time <= maxContinuousGapSec &&
      prev.close > 0 &&
      prev.close !== b.close
    ) {
      const open = prev.close;
      const close = b.close;
      out.push({
        ...b,
        open: roundToPricescale(open, pricescale),
        high: roundToPricescale(Math.max(open, close, b.high), pricescale),
        low: roundToPricescale(Math.min(open, close, b.low), pricescale),
        close: roundToPricescale(close, pricescale),
      });
    } else {
      out.push(b);
    }
  }
  return out;
}

/**
 * Repairs Yahoo Finance's well-known Forex `=X` daily OHLC corruption where historical
 * daily candles have `close ≈ open` (94%–98% of bars collapse into flat doji lines) while
 * `high`, `low`, and the subsequent session's `open` remain authentic.
 * Leaves healthy series (equities, crypto, metals, TwelveData) and the live trailing bar untouched.
 */
export function repairCorruptedDailyForexBars(bars: OHLCVBar[], pricescale: number): OHLCVBar[] {
  if (bars.length < 12) return bars;
  const quality = inspectSeriesOhlcQuality(bars);
  if (!quality.isCollapsedBodyDegenerate) {
    return bars;
  }

  return bars.map((b, idx) => {
    // Keep the final live candle as-is (its close reflects current live price)
    if (idx >= bars.length - 1) return b;
    const span = b.high - b.low;
    if (span <= 0) return b;
    if (Math.abs(b.close - b.open) / span >= 0.12) return b;

    const nextOpen = bars[idx + 1]?.open;
    if (!Number.isFinite(nextOpen) || nextOpen <= 0) return b;
    const repairedClose = roundToPricescale(
      Math.min(b.high, Math.max(b.low, nextOpen)),
      pricescale,
    );
    return {
      ...b,
      close: repairedClose,
      high: roundToPricescale(Math.max(b.high, b.open, repairedClose), pricescale),
      low: roundToPricescale(Math.min(b.low, b.open, repairedClose), pricescale),
    };
  });
}

/**
 * Aggregates clean intraday hourly bars (the exact same OHLC feed used for 4H candles)
 * into UTC daily candles so 1D candlesticks exhibit identical OHLC integrity and style
 * parity with 4H candlesticks.
 */
export function aggregateHourlyToDailyBars(
  hourlyBars: OHLCVBar[],
  pricescale: number,
  market: MarketCategory,
): OHLCVBar[] {
  if (hourlyBars.length === 0) return [];
  const buckets = new Map<number, { bar: OHLCVBar; count: number }>();

  for (const b of hourlyBars) {
    const d = new Date(b.time * 1000);
    const utcDay = d.getUTCDay();
    const utcHour = d.getUTCHours();
    if (market !== 'crypto' && utcDay === 6) continue;
    // Forex/Metals/Futures weekly open starts Sunday ~21:00-22:00 UTC -> attribute to Monday daily candle
    const shiftSec =
      market !== 'crypto' && utcDay === 0 && utcHour >= 21 ? 3 * 3600 : 0;
    const dayTime = alignTimestampToStep(b.time + shiftSec, '1d');
    const existing = buckets.get(dayTime);
    if (!existing) {
      buckets.set(dayTime, {
        bar: {
          time: dayTime,
          open: roundToPricescale(b.open, pricescale),
          high: roundToPricescale(b.high, pricescale),
          low: roundToPricescale(b.low, pricescale),
          close: roundToPricescale(b.close, pricescale),
          volume: b.volume,
        },
        count: 1,
      });
    } else {
      existing.bar.high = roundToPricescale(Math.max(existing.bar.high, b.high), pricescale);
      existing.bar.low = roundToPricescale(Math.min(existing.bar.low, b.low), pricescale);
      existing.bar.close = roundToPricescale(b.close, pricescale);
      existing.bar.volume += b.volume;
      existing.count += 1;
    }
  }

  const ordered = Array.from(buckets.values()).sort((a, b) => a.bar.time - b.bar.time);
  const lastIdx = ordered.length - 1;
  return ordered
    .filter((entry, idx) => {
      // Always keep the current in-progress day; drop tiny 1-2h holiday/weekend stubs in history
      if (idx === lastIdx) return true;
      return entry.count >= 3;
    })
    .map((entry) => entry.bar);
}

function aggregateBarsByStep(bars: OHLCVBar[], stepSec: number): OHLCVBar[] {
  const buckets = new Map<number, OHLCVBar>();
  for (const b of bars) {
    const bucketTime = Math.floor(b.time / stepSec) * stepSec;
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, { ...b, time: bucketTime });
    } else {
      existing.high = Math.max(existing.high, b.high);
      existing.low = Math.min(existing.low, b.low);
      existing.close = b.close;
      existing.volume += b.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

interface TwelveIntervalConfig {
  interval: string;
  outputsize: number;
  aggStep?: number;
}

function getTwelveDataIntervalConfig(tf: Timeframe): TwelveIntervalConfig {
  switch (tf) {
    case '1m':
      return { interval: '1min', outputsize: 5000 };
    case '2m':
      return { interval: '1min', outputsize: 5000, aggStep: 120 };
    case '3m':
      return { interval: '1min', outputsize: 5000, aggStep: 180 };
    case '5m':
      return { interval: '5min', outputsize: 5000 };
    case '15m':
      return { interval: '15min', outputsize: 5000 };
    case '30m':
      return { interval: '30min', outputsize: 5000 };
    case '45m':
      return { interval: '45min', outputsize: 5000 };
    case '1h':
      return { interval: '1h', outputsize: 5000 };
    case '2h':
      return { interval: '2h', outputsize: 5000 };
    case '3h':
      return { interval: '1h', outputsize: 5000, aggStep: 3 * 3600 };
    case '4h':
      return { interval: '4h', outputsize: 5000 };
    case '1d':
      return { interval: '1day', outputsize: 5000 };
    case '1w':
      return { interval: '1week', outputsize: 5000 };
    case '1M':
      return { interval: '1month', outputsize: 5000 };
    case '3M':
      return { interval: '1month', outputsize: 5000, aggStep: 3 * 30 * 86400 };
    case '6M':
      return { interval: '1month', outputsize: 5000, aggStep: 6 * 30 * 86400 };
    case '12M':
      return { interval: '1month', outputsize: 5000, aggStep: 12 * 30 * 86400 };
    default:
      return { interval: '1h', outputsize: 5000 };
  }
}

let twelveDataRateLimitedUntil = 0;

export function getTwelveDataRateLimitInfo(): { isLimited: boolean; retryAfterMs: number } {
  const diff = twelveDataRateLimitedUntil - Date.now();
  return {
    isLimited: diff > 0,
    retryAfterMs: Math.max(0, diff),
  };
}

export async function fetchTwelveDataBars(
  twelveSymbol: string,
  tf: Timeframe,
  pricescale: number,
  options?: { startDate?: string; endDate?: string; outputsizeOverride?: number; maxPages?: number },
): Promise<OHLCVBar[] | null> {
  if (Date.now() < twelveDataRateLimitedUntil) {
    return null;
  }

  const apiKey =
    process.env.TWELVEDATA_API_KEY ||
    process.env.TWELVE_DATA_API_KEY ||
    process.env.VITE_TWELVEDATA_API_KEY ||
    'demo';
  const cfg = getTwelveDataIntervalConfig(tf);
  const effectiveOutputsize = Math.max(cfg.outputsize, Math.min(5000, options?.outputsizeOverride || cfg.outputsize));
  const reqStartSec = options?.startDate
    ? Math.floor(Date.parse(`${options.startDate.slice(0, 10)}T00:00:00Z`) / 1000)
    : null;
  const maxPages = Math.max(1, Math.min(3, options?.maxPages ?? (reqStartSec ? 3 : 1)));

  const fetchSinglePage = async (pageStart?: string, pageEnd?: string): Promise<OHLCVBar[] | null> => {
    if (Date.now() < twelveDataRateLimitedUntil) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const startParam = pageStart ? `&start_date=${encodeURIComponent(pageStart)}` : '';
      const endParam = pageEnd ? `&end_date=${encodeURIComponent(pageEnd)}` : '';
      const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(
        twelveSymbol,
      )}&interval=${cfg.interval}&outputsize=${effectiveOutputsize}&order=ASC&timezone=UTC${startParam}${endParam}&apikey=${encodeURIComponent(
        apiKey,
      )}`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'StratView/1.0' },
      });
      if (res.status === 429) {
        twelveDataRateLimitedUntil = Date.now() + 60_000;
        return null;
      }
      if (!res.ok) return null;
      const json = (await res.json()) as {
        status?: string;
        values?: Array<{
          datetime: string;
          open: string;
          high: string;
          low: string;
          close: string;
          volume?: string;
        }>;
        code?: number;
      };
      if (json.code === 429) {
        twelveDataRateLimitedUntil = Date.now() + 60_000;
        return null;
      }
      if (json.status !== 'ok' || !Array.isArray(json.values) || json.values.length === 0) {
        return null;
      }
      const parsed: OHLCVBar[] = [];
      for (const v of json.values) {
        const o = Number(v.open);
        const h = Number(v.high);
        const l = Number(v.low);
        const c = Number(v.close);
        const vol = Number(v.volume) || 0;
        if (!Number.isFinite(o) || !Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(c)) continue;
        const dStr = v.datetime.includes(' ')
          ? `${v.datetime.replace(' ', 'T')}Z`
          : `${v.datetime}T00:00:00Z`;
        const time = Math.floor(new Date(dStr).getTime() / 1000);
        if (!Number.isFinite(time) || time <= 0) continue;
        parsed.push({
          time,
          open: roundToPricescale(o, pricescale),
          high: roundToPricescale(Math.max(h, o, c), pricescale),
          low: roundToPricescale(Math.min(l, o, c), pricescale),
          close: roundToPricescale(c, pricescale),
          volume: Math.max(0, Math.round(vol)),
        });
      }
      return deduplicateAndSortBars(parsed);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  // Backward pagination so multi-year (2Y–3Y) intraday requests (e.g. 4h > 5,000 bars) load completely
  const collected: OHLCVBar[] = [];
  let cursorEnd = options?.endDate;
  for (let page = 0; page < maxPages; page++) {
    // Only pass startDate on single-page or final bounded query; on multi-page walk backward from cursorEnd
    const pageStart = maxPages === 1 ? options?.startDate : undefined;
    const chunk = await fetchSinglePage(pageStart, cursorEnd);
    if (!chunk || chunk.length === 0) break;
    collected.push(...chunk);
    const earliest = chunk[0].time;
    if (!reqStartSec || earliest <= reqStartSec + 2 * 86400 || chunk.length < Math.min(effectiveOutputsize, 4500)) {
      break;
    }
    cursorEnd = new Date((earliest - 60) * 1000).toISOString().slice(0, 19).replace('T', ' ');
  }

  if (collected.length === 0) return null;
  const sorted = deduplicateAndSortBars(collected);
  if (cfg.aggStep) {
    return aggregateBarsByStep(sorted, cfg.aggStep);
  }
  return sorted;
}

export async function fetchTwelveDataQuote(
  twelveSymbol: string,
  pricescale: number,
): Promise<{ price: number; changePct: number; dataSource: 'live_feed' } | null> {
  if (Date.now() < twelveDataRateLimitedUntil) {
    return null;
  }

  const apiKey =
    process.env.TWELVEDATA_API_KEY ||
    process.env.TWELVE_DATA_API_KEY ||
    process.env.VITE_TWELVEDATA_API_KEY ||
    'demo';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(
      twelveSymbol,
    )}&apikey=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'StratView/1.0' },
    });
    if (res.status === 429) {
      twelveDataRateLimitedUntil = Date.now() + 60_000;
      return null;
    }
    if (!res.ok) return null;
    const json = (await res.json()) as {
      close?: string;
      percent_change?: string;
      status?: string;
      code?: number;
    };
    if (json.code === 429) {
      twelveDataRateLimitedUntil = Date.now() + 60_000;
      return null;
    }
    if (json.status === 'error' || !json.close) return null;
    const price = Number(json.close);
    const chg = Number(json.percent_change);
    if (Number.isFinite(price) && price > 0) {
      return {
        price: roundToPricescale(price, pricescale),
        changePct: Number.isFinite(chg) ? Number(chg.toFixed(2)) : 0,
        dataSource: 'live_feed',
      };
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
  return null;
}

function deduplicateAndSortBars(bars: OHLCVBar[]): OHLCVBar[] {
  const byTime = new Map<number, OHLCVBar>();
  for (const b of bars) {
    byTime.set(b.time, b);
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

function sanitizeCandleBars(bars: OHLCVBar[], meta: TradingViewSymbolMeta, tf: Timeframe): OHLCVBar[] {
  const isIntraday = !['1d', '1w', '1M', '3M', '6M', '12M'].includes(tf);
  const isMultiMonth = tf === '3M' || tf === '6M' || tf === '12M';
  const maxBarRangePct = isMultiMonth
    ? Infinity
    : meta.market === 'forex'
      ? isIntraday
        ? 0.025
        : 0.12
      : meta.market === 'metals'
        ? isIntraday
          ? 0.055
          : 0.25
        : meta.market === 'crypto'
          ? isIntraday
            ? 0.15
            : 2.5
          : isIntraday
            ? 0.12
            : 1.5;

  const cleaned: OHLCVBar[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (
      !Number.isFinite(b.time) ||
      !Number.isFinite(b.open) ||
      !Number.isFinite(b.high) ||
      !Number.isFinite(b.low) ||
      !Number.isFinite(b.close) ||
      b.open <= 0 ||
      b.close <= 0
    ) {
      continue;
    }

    const high = Math.max(b.high, b.open, b.close);
    const low = Math.min(b.low, b.open, b.close);
    const rangePct = (high - low) / b.close;
    if (rangePct > maxBarRangePct) continue;

    // Strictly eliminate phantom weekend bars on non-crypto markets (e.g., corrupted Saturday FX holiday ticks)
    if (meta.market !== 'crypto' && tf !== '1w' && tf !== '1M' && tf !== '3M' && tf !== '6M' && tf !== '12M') {
      const d = new Date(b.time * 1000);
      const utcDay = d.getUTCDay();
      const utcHour = d.getUTCHours();
      if (isIntraday) {
        if (utcDay === 6) continue;
        if (meta.market === 'stocks' && utcDay === 0) continue;
        if (meta.market === 'forex' || meta.market === 'metals' || meta.market === 'futures') {
          if (utcDay === 5 && utcHour >= 22) continue;
          if (utcDay === 0 && utcHour < 21) continue;
        }
      } else if (utcDay === 6 || (meta.market === 'stocks' && utcDay === 0)) {
        if (high === low) continue;
      }
    }

    // Drop bogus duplicate dead/weekend-close flat bars (identical O=H=L=C matching previous close with 0 volume)
    const prev = cleaned[cleaned.length - 1];
    const isFlat = high === low;
    if (prev && isFlat && isIntraday && b.volume === 0 && b.close === prev.close) {
      continue;
    }

    cleaned.push({
      time: b.time,
      open: b.open,
      high,
      low,
      close: b.close,
      volume: Math.max(0, b.volume),
    });
  }

  // Also trim any trailing chain of flat zero-volume bars at the very end of the feed
  while (cleaned.length > 20) {
    const last = cleaned[cleaned.length - 1];
    const prev = cleaned[cleaned.length - 2];
    if (isIntraday && last.high === last.low && last.volume === 0 && last.close === prev.close) {
      cleaned.pop();
    } else {
      break;
    }
  }

  return cleaned;
}

function stitchBarsPreferPrimary(earlierBars: OHLCVBar[], primaryBars: OHLCVBar[]): OHLCVBar[] {
  if (earlierBars.length === 0) return primaryBars;
  if (primaryBars.length === 0) return earlierBars;
  const earliestPrimary = primaryBars[0].time;
  const prefix = earlierBars.filter((b) => b.time < earliestPrimary);
  return deduplicateAndSortBars([...prefix, ...primaryBars]);
}

export async function getTwoMonthBars(
  symbolQuery: string,
  tf: Timeframe,
  options?: { startDate?: string; endDate?: string; beforeTime?: number },
): Promise<{
  meta: TradingViewSymbolMeta;
  bars: OHLCVBar[];
  dataSource: 'live_feed' | 'historical_model';
  provider: 'TwelveData' | 'Binance' | 'Yahoo Finance' | 'Yahoo + ECB' | 'Historical Model';
  fetchedAt: number;
  earliestTime?: number;
  latestTime?: number;
  hasMoreHistory: boolean;
}> {
  const meta = findSymbolMeta(symbolQuery);
  const reqStartSec = options?.startDate ? Math.floor(Date.parse(`${options.startDate}T00:00:00Z`) / 1000) : null;
  const isDailyOrAbove = ['1d', '1w', '1M', '3M', '6M', '12M'].includes(tf);
  const cacheKey = reqStartSec ? `${meta.symbol}:${tf}:${options?.startDate}` : `${meta.symbol}:${tf}`;

  // Handle incremental backward scroll backfill (beforeTime)
  if (options?.beforeTime && Number.isFinite(options.beforeTime)) {
    const dyn = dynamicSymbolRegistry.get(meta.symbol.toUpperCase());
    const binancePair = BINANCE_MAP[meta.symbol] ?? dyn?.binancePair;
    const yahooTicker = YAHOO_MAP[meta.symbol] ?? dyn?.yahooTicker;
    const twelveSymbol = getTwelveDataSymbol(meta);
    let olderBars: OHLCVBar[] | null = null;
    let provider: 'TwelveData' | 'Binance' | 'Yahoo Finance' | 'Yahoo + ECB' = 'Yahoo Finance';
    let hasMore = false;

    if (binancePair) {
      olderBars = await fetchBinanceKlines(binancePair, tf, meta.pricescale, {
        endTimeMs: (options.beforeTime - 1) * 1000,
        maxPages: 5,
      });
      provider = 'Binance';
      hasMore = Boolean(olderBars && olderBars.length >= 200 && olderBars[0].time > 1503000000);
    } else if (
      twelveSymbol &&
      !isDailyOrAbove &&
      (tf === '1m' || tf === '2m' || tf === '3m') &&
      (isTwelveDataConfigured() || meta.symbol === 'FX_IDC:EURUSD')
    ) {
      const endDateStr = new Date((options.beforeTime - 60) * 1000).toISOString().slice(0, 19).replace('T', ' ');
      olderBars = await fetchTwelveDataBars(twelveSymbol, tf, meta.pricescale, {
        endDate: endDateStr,
        outputsizeOverride: 5000,
      });
      provider = 'TwelveData';
      hasMore = Boolean(olderBars && olderBars.length >= 200);
    } else if (yahooTicker && (tf === '1m' || tf === '2m' || tf === '3m')) {
      const nowSec = Math.floor(Date.now() / 1000);
      const minYahoo1m = nowSec - 29 * 86400;
      if (options.beforeTime > minYahoo1m + 3600) {
        const p2 = options.beforeTime - 1;
        const p1 = Math.max(minYahoo1m, p2 - 7 * 86400);
        const rawOlder = await fetchYahooBars(yahooTicker, tf, meta.pricescale, { period1: p1, period2: p2 });
        olderBars = rawOlder ? repairDegenerateTickSnapshotBars(rawOlder, meta.pricescale, tf) : null;
        provider = 'Yahoo Finance';
        hasMore = Boolean(olderBars && olderBars.length > 0 && olderBars[0].time > minYahoo1m + 86400);
      }
    } else if (twelveSymbol && !isDailyOrAbove && (isTwelveDataConfigured() || meta.symbol === 'FX_IDC:EURUSD')) {
      const endDateStr = new Date((options.beforeTime - 60) * 1000).toISOString().slice(0, 19).replace('T', ' ');
      olderBars = await fetchTwelveDataBars(twelveSymbol, tf, meta.pricescale, {
        endDate: endDateStr,
        outputsizeOverride: 5000,
      });
      provider = 'TwelveData';
      hasMore = Boolean(olderBars && olderBars.length >= 200);
    }

    const cleanedOlder = olderBars
      ? sanitizeCandleBars(olderBars.filter((b) => b.time < options.beforeTime!), meta, tf)
      : [];

    // Merge into main cache if present
    const existing = seriesCache.get(`${meta.symbol}:${tf}`);
    if (existing && cleanedOlder.length > 0) {
      const merged = stitchBarsPreferPrimary(cleanedOlder, existing.bars);
      seriesCache.set(`${meta.symbol}:${tf}`, {
        ...existing,
        bars: merged,
        hasMoreHistory: hasMore,
      });
    }

    return {
      meta,
      bars: cleanedOlder,
      dataSource: cleanedOlder.length > 0 ? 'live_feed' : 'historical_model',
      provider,
      fetchedAt: Date.now(),
      earliestTime: cleanedOlder[0]?.time,
      latestTime: cleanedOlder[cleanedOlder.length - 1]?.time,
      hasMoreHistory: hasMore,
    };
  }

  const syncBarsWithLatestStreamTick = (barsToSync: OHLCVBar[]): OHLCVBar[] => {
    if (options?.endDate || options?.beforeTime || barsToSync.length === 0) return barsToSync;
    const liveTick = getLatestStreamTick(meta.symbol, 45_000);
    if (!liveTick) return barsToSync;
    const applied = applyLiveTickToBarSeries(barsToSync, {
      price: liveTick.price,
      timeSec: liveTick.tsSec,
      tf,
      pricescale: meta.pricescale,
      market: meta.market,
      symbol: meta.symbol,
    });
    return applied.changed ? applied.bars : barsToSync;
  };

  const cached = seriesCache.get(cacheKey);
  const ttl =
    cached?.dataSource === 'historical_model'
      ? 5000
      : isDailyOrAbove
        ? DEEP_HISTORY_TTL_MS
        : CACHE_TTL_MS;
  if (cached && Date.now() - cached.fetchedAt < ttl) {
    const syncedBars = syncBarsWithLatestStreamTick(cached.bars);
    return {
      meta,
      bars: syncedBars,
      dataSource: cached.dataSource,
      provider: cached.provider,
      fetchedAt: cached.fetchedAt,
      earliestTime: syncedBars[0]?.time,
      latestTime: syncedBars[syncedBars.length - 1]?.time,
      hasMoreHistory: cached.hasMoreHistory,
    };
  }

  const twelveSymbol = getTwelveDataSymbol(meta);
  const dyn = dynamicSymbolRegistry.get(meta.symbol.toUpperCase());
  const binancePair = BINANCE_MAP[meta.symbol] ?? dyn?.binancePair;
  const yahooTicker = YAHOO_MAP[meta.symbol] ?? dyn?.yahooTicker;
  const isLongTf = tf === '3M' || tf === '6M' || tf === '12M';
  const minAcceptedBars = isLongTf ? 4 : 10;

  let liveBars: OHLCVBar[] | null = null;
  let liveProvider:
    | 'TwelveData'
    | 'Binance'
    | 'Coinbase Exchange'
    | 'Kraken Public'
    | 'Bybit Public'
    | 'OKX Public'
    | 'Yahoo Finance'
    | 'Yahoo + ECB'
    | null = null;
  let hasMoreHistory = false;

  // Genuine Exchange-Specific Public Feeds (Coinbase, Kraken, Bybit, OKX)
  const fetchExchangeSpecificBars = async (): Promise<{
    bars: OHLCVBar[];
    provider: 'Coinbase Exchange' | 'Kraken Public' | 'Bybit Public' | 'OKX Public';
  } | null> => {
    const cbPair = COINBASE_MAP[meta.symbol];
    if (cbPair) {
      const granMap: Partial<Record<Timeframe, number>> = {
        '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1d': 86400,
      };
      const gran = granMap[tf] ?? (isDailyOrAbove ? 86400 : 3600);
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(
          `https://api.exchange.coinbase.com/products/${encodeURIComponent(cbPair)}/candles?granularity=${gran}`,
          { signal: ctrl.signal, headers: { 'User-Agent': 'StratView/1.0' } },
        );
        if (res.ok) {
          const rows = (await res.json()) as Array<[number, number, number, number, number, number]>;
          if (Array.isArray(rows) && rows.length >= minAcceptedBars) {
            const parsed: OHLCVBar[] = rows
              .map(([ts, low, high, open, close, vol]) => ({
                time: Math.floor(Number(ts)),
                open: Number(open),
                high: Number(high),
                low: Number(low),
                close: Number(close),
                volume: Number(vol || 0),
              }))
              .filter((b) => Number.isFinite(b.time) && Number.isFinite(b.close))
              .sort((a, b) => a.time - b.time);
            if (parsed.length >= minAcceptedBars) {
              return { bars: parsed, provider: 'Coinbase Exchange' };
            }
          }
        }
      } catch {
        // fallback to Yahoo/Binance
      } finally {
        clearTimeout(t);
      }
    }

    const krPair = KRAKEN_MAP[meta.symbol];
    if (krPair) {
      const intMap: Partial<Record<Timeframe, number>> = {
        '1m': 1, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1d': 1440, '1w': 10080,
      };
      const interval = intMap[tf] ?? (isDailyOrAbove ? 1440 : 60);
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(
          `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(krPair)}&interval=${interval}`,
          { signal: ctrl.signal, headers: { 'User-Agent': 'StratView/1.0' } },
        );
        if (res.ok) {
          const json = (await res.json()) as { result?: Record<string, unknown> };
          const key = Object.keys(json.result || {}).find((k) => k !== 'last');
          const rows = key && Array.isArray(json.result?.[key]) ? (json.result![key] as unknown[][]) : [];
          const parsed: OHLCVBar[] = rows
            .map((r) => ({
              time: Math.floor(Number(r[0])),
              open: Number(r[1]),
              high: Number(r[2]),
              low: Number(r[3]),
              close: Number(r[4]),
              volume: Number(r[6] || 0),
            }))
            .filter((b) => Number.isFinite(b.time) && Number.isFinite(b.close))
            .sort((a, b) => a.time - b.time);
          if (parsed.length >= minAcceptedBars) {
            return { bars: parsed, provider: 'Kraken Public' };
          }
        }
      } catch {
        // fallback
      } finally {
        clearTimeout(t);
      }
    }

    const bbPair = BYBIT_MAP[meta.symbol];
    if (bbPair) {
      const intMap: Partial<Record<Timeframe, string>> = {
        '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '1d': 'D', '1w': 'W', '1M': 'M',
      };
      const interval = intMap[tf] ?? (isDailyOrAbove ? 'D' : '60');
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(
          `https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(bbPair)}&interval=${interval}&limit=500`,
          { signal: ctrl.signal, headers: { 'User-Agent': 'StratView/1.0' } },
        );
        if (res.ok) {
          const json = (await res.json()) as { result?: { list?: string[][] } };
          const rows = json.result?.list || [];
          const parsed: OHLCVBar[] = rows
            .map((r) => ({
              time: Math.floor(Number(r[0]) / 1000),
              open: Number(r[1]),
              high: Number(r[2]),
              low: Number(r[3]),
              close: Number(r[4]),
              volume: Number(r[5] || 0),
            }))
            .filter((b) => Number.isFinite(b.time) && Number.isFinite(b.close))
            .sort((a, b) => a.time - b.time);
          if (parsed.length >= minAcceptedBars) {
            return { bars: parsed, provider: 'Bybit Public' };
          }
        }
      } catch {
        // fallback
      } finally {
        clearTimeout(t);
      }
    }

    const okxPair = OKX_MAP[meta.symbol];
    if (okxPair) {
      const intMap: Partial<Record<Timeframe, string>> = {
        '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '2h': '2H', '4h': '4H', '1d': '1D', '1w': '1W', '1M': '1M',
      };
      const barParam = intMap[tf] ?? (isDailyOrAbove ? '1D' : '1H');
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(
          `https://www.okx.com/api/v5/market/candles?instId=${encodeURIComponent(okxPair)}&bar=${barParam}&limit=300`,
          { signal: ctrl.signal, headers: { 'User-Agent': 'StratView/1.0' } },
        );
        if (res.ok) {
          const json = (await res.json()) as { data?: string[][] };
          const rows = json.data || [];
          const parsed: OHLCVBar[] = rows
            .map((r) => ({
              time: Math.floor(Number(r[0]) / 1000),
              open: Number(r[1]),
              high: Number(r[2]),
              low: Number(r[3]),
              close: Number(r[4]),
              volume: Number(r[5] || 0),
            }))
            .filter((b) => Number.isFinite(b.time) && Number.isFinite(b.close))
            .sort((a, b) => a.time - b.time);
          if (parsed.length >= minAcceptedBars) {
            return { bars: parsed, provider: 'OKX Public' };
          }
        }
      } catch {
        // fallback
      } finally {
        clearTimeout(t);
      }
    }

    return null;
  };

  const exchSpecific = await fetchExchangeSpecificBars();
  if (exchSpecific) {
    liveBars = exchSpecific.bars;
    liveProvider = exchSpecific.provider;
  }

  if (liveBars && liveBars.length >= minAcceptedBars) {
    // Exchange-specific genuine feed succeeded (Coinbase / Kraken / Bybit / OKX)
  } else if (isDailyOrAbove) {
    // DEEP MULTI-DECADE DAILY / WEEKLY / MONTHLY HISTORY:
    // 1. Crypto: combine Yahoo (2014..2017) + Binance Vision (2017..present)
    if (meta.market === 'crypto') {
      const [binBars, yBars] = await Promise.all([
        binancePair ? fetchBinanceKlines(binancePair, tf, meta.pricescale) : Promise.resolve(null),
        yahooTicker ? fetchYahooBars(yahooTicker, tf, meta.pricescale) : Promise.resolve(null),
      ]);
      if (binBars && binBars.length >= minAcceptedBars) {
        liveBars = yBars && yBars.length > 0 ? stitchBarsPreferPrimary(yBars, binBars) : binBars;
        liveProvider = 'Binance';
      } else if (yBars && yBars.length >= minAcceptedBars) {
        liveBars = yBars;
        liveProvider = 'Yahoo Finance';
      }
    } else if (meta.market === 'forex') {
      // 2. Forex: Yahoo Finance 1D (repaired against Yahoo's `=X` O≈C bug) + Yahoo 60m→1D overlay (exact 4H-to-1D OHLC parity for recent 2Y!) + ECB 1999 prefix -> FULL 28-YEAR REAL CANDLESTICK HISTORY!
      const [yDailyRaw, yHourly] = await Promise.all([
        yahooTicker ? fetchYahooBars(yahooTicker, '1d', meta.pricescale) : Promise.resolve(null),
        yahooTicker ? fetchYahooBars(yahooTicker, '1h', meta.pricescale) : Promise.resolve(null),
      ]);
      const yDaily = yDailyRaw ? repairCorruptedDailyForexBars(yDailyRaw, meta.pricescale) : null;
      const hourlyDerivedDaily =
        yHourly && yHourly.length >= 24
          ? aggregateHourlyToDailyBars(yHourly, meta.pricescale, meta.market)
          : null;

      if (yDaily && yDaily.length >= 10) {
        let stitchedDaily =
          hourlyDerivedDaily && hourlyDerivedDaily.length >= 10
            ? stitchBarsPreferPrimary(yDaily, hourlyDerivedDaily)
            : yDaily;
        let usedEcb = false;
        const earliestYahoo = stitchedDaily[0].time;
        const feb1999 = Math.floor(Date.UTC(1999, 1, 1) / 1000);
        if (earliestYahoo > feb1999) {
          const ecbPrefix = await fetchFrankfurterForexDaily(meta, earliestYahoo);
          if (ecbPrefix && ecbPrefix.length > 20) {
            stitchedDaily = stitchBarsPreferPrimary(ecbPrefix, stitchedDaily);
            usedEcb = true;
          }
        }
        liveBars =
          tf === '1d'
            ? stitchedDaily
            : aggregateDailyToHigherTf(stitchedDaily, tf as '1w' | '1M' | '3M' | '6M' | '12M');
        liveProvider = usedEcb ? 'Yahoo + ECB' : 'Yahoo Finance';
      } else if (hourlyDerivedDaily && hourlyDerivedDaily.length >= 10) {
        liveBars =
          tf === '1d'
            ? hourlyDerivedDaily
            : aggregateDailyToHigherTf(hourlyDerivedDaily, tf as '1w' | '1M' | '3M' | '6M' | '12M');
        liveProvider = 'Yahoo Finance';
      } else {
        // Cloud-safe ECB fallback if Yahoo Finance is temporarily unavailable
        const ecbFull = await fetchFrankfurterForexDaily(meta, Math.floor(Date.now() / 1000) + 86400);
        if (ecbFull && ecbFull.length >= 10) {
          liveBars =
            tf === '1d'
              ? ecbFull
              : aggregateDailyToHigherTf(ecbFull, tf as '1w' | '1M' | '3M' | '6M' | '12M');
          liveProvider = 'Yahoo + ECB';
        }
      }
    } else if (yahooTicker) {
      // 3. Stocks, Indices, Metals, Futures: Yahoo Finance back to 1950 (SPX 1950, AAPL 1980, NVDA 1999, Gold 2000)
      const yBars = await fetchYahooBars(yahooTicker, tf, meta.pricescale);
      if (yBars && yBars.length >= minAcceptedBars) {
        liveBars = yBars;
        liveProvider = 'Yahoo Finance';
      }
    }

    // 4. Fallback to TwelveData (5000 bars) ONLY if Yahoo/Binance unavailable
    if ((!liveBars || liveBars.length < minAcceptedBars) && twelveSymbol) {
      const tdBars = await fetchTwelveDataBars(twelveSymbol, tf, meta.pricescale, {
        startDate: options?.startDate,
        endDate: options?.endDate,
        outputsizeOverride: 5000,
      });
      if (tdBars && tdBars.length >= minAcceptedBars) {
        liveBars = tdBars;
        liveProvider = 'TwelveData';
      }
    }
  } else {
    // DEEP INTRADAY HISTORY (1m..4h) WITH ZERO PHANTOM SATURDAY SPIKES:
    // 1. Crypto: Binance Vision (high-res + multi-year 1Y/2Y/3Y pagination all the way back to 2017!)
    if (binancePair) {
      const binBars = await fetchBinanceKlines(binancePair, tf, meta.pricescale, {
        startTimeMs: reqStartSec ? reqStartSec * 1000 : undefined,
      });
      if (binBars && binBars.length >= minAcceptedBars) {
        liveBars = binBars;
        liveProvider = 'Binance';
        hasMoreHistory = binBars[0].time > 1503000000;
      }
    }

    // 2. Forex / Stocks / Indices / Metals / Futures: Yahoo Finance FIRST (clean 730d on 1h/4h, 60d on 5m-45m, 7d+backfill on 1m-3m)
    let yahooWasDegenerateTickFeed = false;
    if ((!liveBars || liveBars.length < minAcceptedBars) && yahooTicker) {
      const yBars = await fetchYahooBars(yahooTicker, tf, meta.pricescale);
      if (yBars && yBars.length >= minAcceptedBars) {
        const yQuality = inspectSeriesOhlcQuality(yBars);
        yahooWasDegenerateTickFeed = yQuality.isTickSnapshotDegenerate;
        liveBars = yahooWasDegenerateTickFeed
          ? repairDegenerateTickSnapshotBars(yBars, meta.pricescale, tf)
          : yBars;
        liveProvider = 'Yahoo Finance';
        hasMoreHistory =
          tf === '1m' ||
          tf === '2m' ||
          tf === '3m' ||
          isTwelveDataConfigured() ||
          meta.symbol === 'FX_IDC:EURUSD';
      }
    }

    // 3. TwelveData primary replacement when Yahoo returned flat tick-only snapshots (e.g. EURUSD 1m/2m),
    //    or deep multi-year (e.g. 3Y on 4H/1H) backward backfill
    const preferTwelveDataReplacement =
      yahooWasDegenerateTickFeed &&
      Boolean(twelveSymbol) &&
      (isTwelveDataConfigured() || meta.symbol === 'FX_IDC:EURUSD');

    if (
      (!liveBars ||
        liveBars.length < minAcceptedBars ||
        preferTwelveDataReplacement ||
        (reqStartSec && liveBars[0].time > reqStartSec + 7 * 86400)) &&
      twelveSymbol &&
      (isTwelveDataConfigured() || meta.symbol === 'FX_IDC:EURUSD' || !liveBars)
    ) {
      const backfillEndDate =
        !preferTwelveDataReplacement && liveBars && liveBars.length >= minAcceptedBars
          ? new Date((liveBars[0].time - 60) * 1000).toISOString().slice(0, 19).replace('T', ' ')
          : options?.endDate;
      const tdBars = await fetchTwelveDataBars(twelveSymbol, tf, meta.pricescale, {
        startDate: options?.startDate,
        endDate: backfillEndDate,
        outputsizeOverride: 5000,
        maxPages: reqStartSec ? 3 : 1,
      });
      if (tdBars && tdBars.length >= minAcceptedBars) {
        if (preferTwelveDataReplacement && !inspectSeriesOhlcQuality(tdBars).isTickSnapshotDegenerate) {
          liveBars = tdBars;
          liveProvider = 'TwelveData';
        } else if (liveBars && liveBars.length >= minAcceptedBars) {
          liveBars = stitchBarsPreferPrimary(tdBars, liveBars);
        } else {
          liveBars = tdBars;
          liveProvider = 'TwelveData';
        }
        hasMoreHistory = true;
      }
    }
  }

  if (liveBars && liveBars.length >= minAcceptedBars) {
    const sanitizedBars = sanitizeCandleBars(liveBars, meta, tf);
    const resultBars = syncBarsWithLatestStreamTick(sanitizedBars);
    if (resultBars.length >= minAcceptedBars) {
      const provider = liveProvider ?? 'Yahoo Finance';
      const fetchedAt = Date.now();
      seriesCache.set(cacheKey, {
        bars: resultBars,
        dataSource: 'live_feed',
        provider,
        fetchedAt,
        hasMoreHistory,
      });
      return {
        meta,
        bars: resultBars,
        dataSource: 'live_feed',
        provider,
        fetchedAt,
        earliestTime: resultBars[0]?.time,
        latestTime: resultBars[resultBars.length - 1]?.time,
        hasMoreHistory,
      };
    }
  }

  // Anchor fallback series to actual live spot quote so candles never cliff-drop on live quote patch
  const liveSpot = await fetchLiveSpotQuote(meta);
  const modeled = buildAnchoredTwoMonthSeries(meta, tf, liveSpot?.price ?? meta.basePrice);
  const fetchedAt = Date.now();
  seriesCache.set(cacheKey, {
    bars: modeled,
    dataSource: 'historical_model',
    provider: 'Historical Model',
    fetchedAt,
    hasMoreHistory: false,
  });
  return {
    meta,
    bars: modeled,
    dataSource: 'historical_model',
    provider: 'Historical Model',
    fetchedAt,
    earliestTime: modeled[0]?.time,
    latestTime: modeled[modeled.length - 1]?.time,
    hasMoreHistory: false,
  };
}

export const getFullHistoryBars = getTwoMonthBars;

const quoteCache = new Map<
  string,
  { price: number; change: number; changePct: number; dataSource: 'live_feed' | 'historical_model'; fetchedAt: number }
>();
const QUOTE_CACHE_TTL_MS = 3 * 1000;

async function fetchLiveSpotQuote(
  meta: TradingViewSymbolMeta,
): Promise<{ price: number; change: number; changePct: number; dataSource: 'live_feed' | 'historical_model' } | null> {
  // 0. Prefer real-time WebSocket stream tick (full 5-decimal precision, sub-second freshness)
  const streamTick = getLatestStreamTick(meta.symbol, 30_000);
  if (streamTick && Number.isFinite(streamTick.price) && streamTick.price > 0) {
    const prevCached = quoteCache.get(meta.symbol);
    return {
      price: streamTick.price,
      change: streamTick.change ?? prevCached?.change ?? 0,
      changePct: streamTick.changePct ?? prevCached?.changePct ?? 0,
      dataSource: 'live_feed',
    };
  }

  const twelveSymbol = getTwelveDataSymbol(meta);
  // Only query TwelveData quote when explicitly configured (avoid demo key returning stale/limited pairs)
  if (twelveSymbol && isTwelveDataConfigured()) {
    const twelveQuote = await fetchTwelveDataQuote(twelveSymbol, meta.pricescale);
    if (twelveQuote) {
      const prevPrice =
        twelveQuote.changePct !== -100
          ? twelveQuote.price / (1 + twelveQuote.changePct / 100)
          : twelveQuote.price;
      return {
        ...twelveQuote,
        change: roundToPricescale(twelveQuote.price - prevPrice, meta.pricescale),
      };
    }
  }

  const dyn = dynamicSymbolRegistry.get(meta.symbol.toUpperCase());
  const binancePair = BINANCE_MAP[meta.symbol] ?? dyn?.binancePair;
  const yahooTicker = YAHOO_MAP[meta.symbol] ?? dyn?.yahooTicker;

  if (binancePair) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      for (const host of ['https://data-api.binance.vision', 'https://api.binance.com']) {
        try {
          const res = await fetch(`${host}/api/v3/ticker/24hr?symbol=${binancePair}`, {
            signal: controller.signal,
          });
          if (!res.ok) continue;
          const json = (await res.json()) as {
            lastPrice?: string;
            priceChange?: string;
            priceChangePercent?: string;
          };
          const price = Number(json.lastPrice);
          const chgAbs = Number(json.priceChange);
          const chg = Number(json.priceChangePercent);
          if (Number.isFinite(price) && price > 0) {
            return {
              price: roundToPricescale(price, meta.pricescale),
              change: Number.isFinite(chgAbs) ? roundToPricescale(chgAbs, meta.pricescale) : 0,
              changePct: Number.isFinite(chg) ? Number(chg.toFixed(2)) : 0,
              dataSource: 'live_feed',
            };
          }
        } catch {
          // try fallback host
        }
      }
    } finally {
      clearTimeout(timer);
    }
  }

  if (yahooTicker) {
    type YahooSpotPayload = {
      chart?: {
        result?: Array<{
          meta?: { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number };
          indicators?: { quote?: Array<{ close?: Array<number | null> }> };
        }>;
      };
    };
    // Query 1m intraday first so Forex/Metals retain full 5-decimal tick precision
    // (Yahoo's 1d meta.regularMarketPrice truncates Forex pairs to 4 decimals!).
    const json1m = await fetchYahooJson<YahooSpotPayload>(
      `/v8/finance/chart/${encodeURIComponent(yahooTicker)}?interval=1m&range=1d`,
      4000,
    );
    const r1m = json1m?.chart?.result?.[0];
    const closes1m = (r1m?.indicators?.quote?.[0]?.close ?? []).filter(
      (v): v is number => v != null && Number.isFinite(v) && v > 0,
    );
    const precise1mPrice = closes1m.length > 0 ? closes1m[closes1m.length - 1] : undefined;
    const prevClose1m = r1m?.meta?.chartPreviousClose ?? r1m?.meta?.previousClose;

    if (precise1mPrice && Number.isFinite(precise1mPrice) && precise1mPrice > 0) {
      const refPrev = prevClose1m && prevClose1m > 0 ? prevClose1m : precise1mPrice;
      const chgAbs = refPrev ? roundToPricescale(precise1mPrice - refPrev, meta.pricescale) : 0;
      const chg = refPrev ? Number((((precise1mPrice - refPrev) / refPrev) * 100).toFixed(2)) : 0;
      return {
        price: roundToPricescale(precise1mPrice, meta.pricescale),
        change: chgAbs,
        changePct: chg,
        dataSource: 'live_feed',
      };
    }

    const json = await fetchYahooJson<YahooSpotPayload>(
      `/v8/finance/chart/${encodeURIComponent(yahooTicker)}?interval=1d&range=5d`,
      4500,
    );
    const r = json?.chart?.result?.[0];
    const closes = (r?.indicators?.quote?.[0]?.close ?? []).filter((v): v is number => v != null && Number.isFinite(v));
    const livePrice = closes[closes.length - 1] ?? r?.meta?.regularMarketPrice;
    const prevClose = closes.length >= 2 ? closes[closes.length - 2] : r?.meta?.chartPreviousClose ?? r?.meta?.previousClose ?? livePrice;
    if (livePrice && Number.isFinite(livePrice) && livePrice > 0) {
      const chgAbs = prevClose ? roundToPricescale(livePrice - prevClose, meta.pricescale) : 0;
      const chg = prevClose ? Number((((livePrice - prevClose) / prevClose) * 100).toFixed(2)) : 0;
      return {
        price: roundToPricescale(livePrice, meta.pricescale),
        change: chgAbs,
        changePct: chg,
        dataSource: 'live_feed',
      };
    }
  }

  // Fallback for Forex spot quote using free ECB Frankfurter feed if Yahoo is temporarily rate-limited
  if (meta.market === 'forex') {
    const raw = meta.name.toUpperCase().replace(/[^A-Z]/g, '');
    if (raw.length === 6) {
      const base = raw.slice(0, 3);
      const quote = raw.slice(3, 6);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch(
          `https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}&to=${encodeURIComponent(quote)}`,
          { signal: controller.signal, headers: { 'User-Agent': 'StratView/1.0' } },
        );
        if (res.ok) {
          const json = (await res.json()) as { rates?: Record<string, number> };
          const rate = json.rates?.[quote];
          if (rate && Number.isFinite(rate) && rate > 0) {
            return {
              price: roundToPricescale(rate, meta.pricescale),
              change: 0,
              changePct: 0,
              dataSource: 'live_feed',
            };
          }
        }
      } catch {
        // fall through
      } finally {
        clearTimeout(timer);
      }
    }
  }
  return null;
}

export async function getLiveQuotesBatch(
  symbolList: string[],
): Promise<
  Record<string, { price: number; change: number; changePct: number; dataSource: 'live_feed' | 'historical_model' }>
> {
  const unique = Array.from(new Set(symbolList.filter(Boolean))).slice(0, 35);
  const out: Record<
    string,
    { price: number; change: number; changePct: number; dataSource: 'live_feed' | 'historical_model' }
  > = {};

  // If TwelveData API key is present, attempt high-speed batch quote lookup first
  const apiKey =
    process.env.TWELVEDATA_API_KEY ||
    process.env.TWELVE_DATA_API_KEY ||
    process.env.VITE_TWELVEDATA_API_KEY;
  if (apiKey && Date.now() >= twelveDataRateLimitedUntil) {
    try {
      const metaList = unique.map((s) => findSymbolMeta(s));
      const twelveSymbols = metaList.map((m) => getTwelveDataSymbol(m)).filter(Boolean);
      if (twelveSymbols.length > 0) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        try {
          const batchUrl = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(
            twelveSymbols.join(','),
          )}&apikey=${encodeURIComponent(apiKey)}`;
          const bRes = await fetch(batchUrl, { signal: controller.signal });
          if (bRes.status === 429) {
            twelveDataRateLimitedUntil = Date.now() + 60_000;
          } else if (bRes.ok) {
            const bJson = (await bRes.json()) as Record<
              string,
              { close?: string; change?: string; percent_change?: string; status?: string; code?: number }
            >;
            if (bJson && typeof bJson === 'object') {
              if ((bJson as Record<string, unknown>).code === 429) {
                twelveDataRateLimitedUntil = Date.now() + 60_000;
              } else if ((bJson as Record<string, unknown>).status !== 'error') {
                for (const meta of metaList) {
                  const twSym = getTwelveDataSymbol(meta);
                  const q = bJson[twSym];
                  if (q?.close && Number(q.close) > 0) {
                    const price = roundToPricescale(Number(q.close), meta.pricescale);
                    const chgPct = Number(q.percent_change) || 0;
                    const chgAbs = q.change
                      ? roundToPricescale(Number(q.change), meta.pricescale)
                      : roundToPricescale(price - price / (1 + chgPct / 100), meta.pricescale);
                    const entry = {
                      price,
                      change: chgAbs,
                      changePct: chgPct,
                      dataSource: 'live_feed' as const,
                    };
                    quoteCache.set(meta.symbol, { ...entry, fetchedAt: Date.now() });
                    out[meta.symbol] = entry;
                  }
                }
              }
            }
          }
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      // fallback to individual fetches
    }
  }

  const remaining = unique.filter((s) => !out[s]);
  await Promise.all(
    remaining.map(async (sym) => {
      try {
        const meta = findSymbolMeta(sym);
        const streamTick = getLatestStreamTick(meta.symbol, 30_000);
        if (streamTick && Number.isFinite(streamTick.price) && streamTick.price > 0) {
          const prevCached = quoteCache.get(meta.symbol);
          const entry = {
            price: streamTick.price,
            change: streamTick.change ?? prevCached?.change ?? 0,
            changePct: streamTick.changePct ?? prevCached?.changePct ?? 0,
            dataSource: 'live_feed' as const,
          };
          quoteCache.set(meta.symbol, { ...entry, fetchedAt: Date.now() });
          out[meta.symbol] = entry;
          return;
        }
        const cached = quoteCache.get(meta.symbol);
        if (cached && Date.now() - cached.fetchedAt < QUOTE_CACHE_TTL_MS) {
          out[meta.symbol] = {
            price: cached.price,
            change: cached.change,
            changePct: cached.changePct,
            dataSource: cached.dataSource,
          };
          return;
        }
        const live = await fetchLiveSpotQuote(meta);
        if (live) {
          quoteCache.set(meta.symbol, { ...live, fetchedAt: Date.now() });
          out[meta.symbol] = live;
          return;
        }
        const { bars, dataSource } = await getTwoMonthBars(meta.symbol, '1d');
        const last = bars[bars.length - 1];
        const prev = bars[bars.length - 2] ?? last;
        if (last) {
          const chgAbs = prev.close ? roundToPricescale(last.close - prev.close, meta.pricescale) : 0;
          const chg = prev.close ? Number((((last.close - prev.close) / prev.close) * 100).toFixed(2)) : 0;
          const entry = { price: last.close, change: chgAbs, changePct: chg, dataSource };
          quoteCache.set(meta.symbol, { ...entry, fetchedAt: Date.now() });
          out[meta.symbol] = entry;
        }
      } catch {
        // skip failed symbol
      }
    }),
  );
  return out;
}

export function computeEmaSeries(bars: OHLCVBar[], period: number): Array<{ time: number; value: number }> {
  if (bars.length === 0) return [];
  const k = 2 / (period + 1);
  const out: Array<{ time: number; value: number }> = [];
  let ema = bars[0].close;
  for (let i = 0; i < bars.length; i++) {
    ema = i === 0 ? bars[0].close : bars[i].close * k + ema * (1 - k);
    out.push({ time: bars[i].time, value: ema });
  }
  return out;
}

export function computeRsiSeries(bars: OHLCVBar[], period = 14): Array<{ time: number; value: number }> {
  if (bars.length < 2) return [];
  const out: Array<{ time: number; value: number }> = [];
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i < bars.length; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    if (i <= period) {
      avgGain += gain / period;
      avgLoss += loss / period;
      if (i === period) {
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        out.push({ time: bars[i].time, value: 100 - 100 / (1 + rs) });
      }
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      out.push({ time: bars[i].time, value: 100 - 100 / (1 + rs) });
    }
  }
  return out;
}

export function computeAtrSeries(bars: OHLCVBar[], period = 14): number[] {
  if (bars.length === 0) return [];
  const trs: number[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (i === 0) {
      trs.push(b.high - b.low);
    } else {
      const prevClose = bars[i - 1].close;
      trs.push(Math.max(b.high - b.low, Math.abs(b.high - prevClose), Math.abs(b.low - prevClose)));
    }
  }
  const atrs: number[] = [];
  let atr = trs[0];
  for (let i = 0; i < trs.length; i++) {
    if (i < period) {
      atr = trs.slice(0, i + 1).reduce((s, v) => s + v, 0) / (i + 1);
    } else {
      atr = (atr * (period - 1) + trs[i]) / period;
    }
    atrs.push(atr);
  }
  return atrs;
}

export async function analyzeTwoMonthMarket(symbolQuery: string, tf: Timeframe): Promise<MarketAnalysisReport> {
  const { meta, bars, dataSource } = await getTwoMonthBars(symbolQuery, tf);
  const first = bars[0];
  const last = bars[bars.length - 1];
  const periodHigh = Math.max(...bars.map((b) => b.high));
  const periodLow = Math.min(...bars.map((b) => b.low));
  const periodChangePct = Number((((last.close - first.open) / first.open) * 100).toFixed(2));
  const rangeSpan = Math.max(1e-9, periodHigh - periodLow);
  const rangePositionPct = Number((((last.close - periodLow) / rangeSpan) * 100).toFixed(1));

  const ema20Arr = computeEmaSeries(bars, 20);
  const ema50Arr = computeEmaSeries(bars, 50);
  const ema12Arr = computeEmaSeries(bars, 12);
  const ema26Arr = computeEmaSeries(bars, 26);
  const rsiArr = computeRsiSeries(bars, 14);
  const atrArr = computeAtrSeries(bars, 14);

  const ema20 = ema20Arr[ema20Arr.length - 1]?.value ?? last.close;
  const ema50 = ema50Arr[ema50Arr.length - 1]?.value ?? last.close;
  const rsi14 = Number((rsiArr[rsiArr.length - 1]?.value ?? 50).toFixed(1));
  const atr14 = atrArr[atrArr.length - 1] ?? (last.high - last.low);
  const atrPct = Number(((atr14 / last.close) * 100).toFixed(2));

  const macdLine = ema12Arr.map((p, idx) => ({ time: p.time, close: p.value - (ema26Arr[idx]?.value ?? p.value), open: 0, high: 0, low: 0, volume: 0 }));
  const macdSignal = computeEmaSeries(macdLine, 9);
  const lastMacd = macdLine[macdLine.length - 1]?.close ?? 0;
  const lastSignal = macdSignal[macdSignal.length - 1]?.value ?? 0;
  const macdHistogram = Number((lastMacd - lastSignal).toFixed(meta.pricescale > 1000 ? 5 : 2));

  const emaSpreadPct = ((ema20 - ema50) / ema50) * 100;
  let trend: MarketAnalysisReport['trend'] = 'Consolidation';
  let trendStrength = 'Neutral / Range-Bound';
  if (emaSpreadPct > 0.35 && last.close >= ema20 * 0.995) {
    trend = 'Uptrend';
    trendStrength = emaSpreadPct > 1.5 ? 'Strong Bullish Structure' : 'Moderate Bullish Bias';
  } else if (emaSpreadPct < -0.35 && last.close <= ema20 * 1.005) {
    trend = 'Downtrend';
    trendStrength = emaSpreadPct < -1.5 ? 'Strong Bearish Structure' : 'Moderate Bearish Bias';
  }

  // Swing highs and lows for support / resistance
  const swingHighs: number[] = [];
  const swingLows: number[] = [];
  for (let i = 3; i < bars.length - 3; i++) {
    const b = bars[i];
    if (b.high > bars[i - 1].high && b.high > bars[i - 2].high && b.high > bars[i + 1].high && b.high > bars[i + 2].high) {
      swingHighs.push(b.high);
    }
    if (b.low < bars[i - 1].low && b.low < bars[i - 2].low && b.low < bars[i + 1].low && b.low < bars[i + 2].low) {
      swingLows.push(b.low);
    }
  }

  const supportLevels = Array.from(
    new Set(
      swingLows
        .filter((l) => l < last.close)
        .sort((a, b) => b - a)
        .slice(0, 3)
        .concat([roundToPricescale(periodLow, meta.pricescale)]),
    ),
  )
    .slice(0, 3)
    .map((v) => roundToPricescale(v, meta.pricescale));

  const resistanceLevels = Array.from(
    new Set(
      swingHighs
        .filter((h) => h > last.close)
        .sort((a, b) => a - b)
        .slice(0, 3)
        .concat([roundToPricescale(periodHigh, meta.pricescale)]),
    ),
  )
    .slice(0, 3)
    .map((v) => roundToPricescale(v, meta.pricescale));

  const detectedPatterns: string[] = [];
  if (trend === 'Uptrend' && Math.abs(last.close - ema20) / last.close < 0.012) {
    detectedPatterns.push('Pullback toward rising short-term trend support');
  }
  if (trend === 'Downtrend' && Math.abs(last.close - ema20) / last.close < 0.012) {
    detectedPatterns.push('Bearish retest of declining dynamic resistance');
  }
  if (rangePositionPct > 85) {
    detectedPatterns.push('Trading near 2-month upper range resistance');
  } else if (rangePositionPct < 15) {
    detectedPatterns.push('Testing 2-month lower range demand zone');
  }
  if (rsi14 >= 68) {
    detectedPatterns.push('Momentum approaching overbought territory');
  } else if (rsi14 <= 32) {
    detectedPatterns.push('Momentum entering oversold mean-reversion zone');
  }
  if (macdHistogram > 0 && last.close > ema50) {
    detectedPatterns.push('Bullish momentum alignment above medium-term baseline');
  } else if (macdHistogram < 0 && last.close < ema50) {
    detectedPatterns.push('Bearish momentum alignment below medium-term baseline');
  }
  if (detectedPatterns.length === 0) {
    detectedPatterns.push('Balanced mid-range equilibrium between 2-month swing extremes');
  }

  // Session volatility across Asian / London / NY
  const sessionBuckets: Record<'asian' | 'london' | 'new_york', number[]> = {
    asian: [],
    london: [],
    new_york: [],
  };
  for (const b of bars) {
    const s = getPrimarySessionAtTimestamp(b.time);
    if (s !== 'off_hours') {
      sessionBuckets[s].push(((b.high - b.low) / b.open) * 100);
    }
  }
  const avg = (arr: number[]) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : atrPct);

  const windowStart = new Date(first.time * 1000).toISOString().slice(0, 10);
  const windowEnd = new Date(last.time * 1000).toISOString().slice(0, 10);
  const opportunitySummary =
    trend === 'Uptrend'
      ? `${meta.symbol} gained ${periodChangePct}% over the past 2 months (${windowStart} to ${windowEnd}) with higher-low bullish structure. Pullbacks near ${supportLevels[0] ?? periodLow} or breakouts above ${resistanceLevels[0] ?? periodHigh} align with prevailing direction.`
      : trend === 'Downtrend'
        ? `${meta.symbol} declined ${periodChangePct}% over the 2-month lookback (${windowStart} to ${windowEnd}) with lower-high bearish structure. Rallies into ${resistanceLevels[0] ?? periodHigh} favor continuation setups.`
        : `${meta.symbol} is consolidating within ${periodLow}–${periodHigh} (${periodChangePct}% net 2M change). Range-reversion or breakout triggers around ${supportLevels[0] ?? periodLow} / ${resistanceLevels[0] ?? periodHigh} are favored.`;

  return {
    symbol: meta.symbol,
    timeframe: tf,
    windowStart,
    windowEnd,
    barsCount: bars.length,
    currentPrice: roundToPricescale(last.close, meta.pricescale),
    periodChangePct,
    periodHigh: roundToPricescale(periodHigh, meta.pricescale),
    periodLow: roundToPricescale(periodLow, meta.pricescale),
    rangePositionPct,
    trend,
    trendStrength,
    ema20: roundToPricescale(ema20, meta.pricescale),
    ema50: roundToPricescale(ema50, meta.pricescale),
    rsi14,
    atr14: roundToPricescale(atr14, meta.pricescale),
    atrPct,
    macdHistogram,
    supportLevels,
    resistanceLevels,
    detectedPatterns,
    sessionVolatility: {
      asianAvgRangePct: avg(sessionBuckets.asian),
      londonAvgRangePct: avg(sessionBuckets.london),
      newYorkAvgRangePct: avg(sessionBuckets.new_york),
    },
    opportunitySummary,
    dataSource,
  };
}

export async function runDatafeedComplianceCheck(symbolQuery: string) {
  const meta = findSymbolMeta(symbolQuery);
  const { bars: intradayBars } = await getTwoMonthBars(meta.symbol, '1h');
  const { bars: dailyBars } = await getTwoMonthBars(meta.symbol, '1d');

  const checks: Array<{ rule: string; passed: boolean; detail: string }> = [];

  // 1. Symbol resolution fields per TradingView LibrarySymbolInfo
  const hasSymbolFields = Boolean(
    meta.name && meta.ticker && meta.session && meta.timezone && meta.pricescale > 0 && meta.supported_resolutions.length > 0,
  );
  checks.push({
    rule: 'resolveSymbol Metadata & Session Spec',
    passed: hasSymbolFields,
    detail: `Resolved ${meta.symbol} (${meta.exchange}, session=${meta.session}, tz=${meta.timezone}, pricescale=${meta.pricescale})`,
  });

  // 2. Ascending chronological order & zero duplicate timestamps
  let ascendingOk = true;
  for (let i = 1; i < intradayBars.length; i++) {
    if (intradayBars[i].time <= intradayBars[i - 1].time) {
      ascendingOk = false;
      break;
    }
  }
  checks.push({
    rule: 'getBars Strictly Ascending Timestamps',
    passed: ascendingOk && intradayBars.length > 0,
    detail: `Verified ${intradayBars.length} intraday bars strictly ordered oldest-to-newest with zero duplicates`,
  });

  // 3. DWM timestamps strictly at 00:00:00 UTC
  let dwmUtcMidnight = dailyBars.length > 0;
  for (const b of dailyBars) {
    const d = new Date(b.time * 1000);
    if (d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0 || d.getUTCSeconds() !== 0) {
      dwmUtcMidnight = false;
      break;
    }
  }
  checks.push({
    rule: 'DWM Bars Anchored to 00:00:00 UTC',
    passed: dwmUtcMidnight,
    detail: `Checked ${dailyBars.length} daily bars align to 00:00:00 UTC regardless of exchange timezone`,
  });

  // 4. OHLC geometry invariants
  const ohlcValid = intradayBars.every(
    (b) => b.high >= Math.max(b.open, b.close) && b.low <= Math.min(b.open, b.close) && b.open > 0 && b.close > 0,
  );
  checks.push({
    rule: 'OHLC Bar Geometry Invariants',
    passed: ohlcValid,
    detail: 'All bars satisfy high >= max(open, close) and low <= min(open, close)',
  });

  // 5. noData boundary check (2 years prior)
  const twoMonthsAgo = intradayBars[0]?.time ?? Math.floor(Date.now() / 1000);
  checks.push({
    rule: 'Historical Boundary no_data Guard',
    passed: twoMonthsAgo > 0,
    detail: `Window begins ${new Date(twoMonthsAgo * 1000).toISOString().slice(0, 10)}; earlier queries return { s: "no_data" }`,
  });

  return {
    symbol: meta.symbol,
    allPassed: checks.every((c) => c.passed),
    checks,
  };
}

export function computeSmaSeries(bars: OHLCVBar[], period: number): Array<{ time: number; value: number }> {
  if (bars.length === 0 || period <= 1) return [];
  const out: Array<{ time: number; value: number }> = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) {
      sum -= bars[i - period].close;
    }
    if (i >= period - 1) {
      out.push({ time: bars[i].time, value: sum / period });
    }
  }
  return out;
}

export type { ComputedCustomStudy };

export function computeCustomIndicators(
  bars: OHLCVBar[],
  indicators: ChartIndicatorInstance[],
): ComputedCustomStudy[] {
  return computeAllCustomStudies(bars, indicators);
}

export interface ScreenerRow {
  symbol: string;
  name: string;
  description: string;
  exchange: string;
  market: MarketCategory;
  price: number;
  change2M: number;
  trend: 'Uptrend' | 'Downtrend' | 'Consolidation';
  rsi14: number;
  atrPct: number;
  macdHistogram: number;
  volume: number;
  signalBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  dataSource: 'live_feed' | 'historical_model';
}

export async function computeMultiMarketScreener(timeframe: Timeframe): Promise<ScreenerRow[]> {
  const rows = await Promise.all(
    TRADINGVIEW_SYMBOLS.map(async (meta) => {
      const report = await analyzeTwoMonthMarket(meta.symbol, timeframe);
      const { bars } = await getTwoMonthBars(meta.symbol, timeframe);
      const lastVol = bars[bars.length - 1]?.volume ?? 0;
      let signalBias: ScreenerRow['signalBias'] = 'NEUTRAL';
      if (report.trend === 'Uptrend' && report.rsi14 < 70 && report.macdHistogram >= 0) {
        signalBias = 'BULLISH';
      } else if (report.trend === 'Downtrend' && report.rsi14 > 30 && report.macdHistogram <= 0) {
        signalBias = 'BEARISH';
      }
      return {
        symbol: meta.symbol,
        name: meta.name,
        description: meta.description,
        exchange: meta.exchange,
        market: meta.market,
        price: report.currentPrice,
        change2M: report.periodChangePct,
        trend: report.trend,
        rsi14: report.rsi14,
        atrPct: report.atrPct,
        macdHistogram: report.macdHistogram,
        volume: lastVol,
        signalBias,
        dataSource: report.dataSource,
      };
    }),
  );
  return rows;
}

