import {
  TRADINGVIEW_BROKER_CATALOG,
  getBrokersForInstrument,
  isBrokerRegionEligible,
  type BrokerInstrumentMatch,
} from '../src/lib/brokerCatalog';
import type {
  BrokerProfile,
  BrokerProviderId,
  BrokerRegion,
  TradingViewSymbolMeta,
} from '../src/types/trading';

interface VerifiedBrokerConnection {
  brokerId: BrokerProviderId;
  environment: 'paper' | 'practice' | 'live';
  accountLabel: string;
  balance?: number;
  equity?: number;
  buyingPower?: number;
  currency?: string;
  verifiedAt: string;
  // Kept strictly server-side in memory; never returned to client
  credentials: Record<string, string>;
}

const ownerBrokerConnections = new Map<string, Map<BrokerProviderId, VerifiedBrokerConnection>>();

function getOwnerMap(ownerId: string): Map<BrokerProviderId, VerifiedBrokerConnection> {
  let map = ownerBrokerConnections.get(ownerId);
  if (!map) {
    map = new Map<BrokerProviderId, VerifiedBrokerConnection>();
    ownerBrokerConnections.set(ownerId, map);
  }
  return map;
}

export function listBrokerProfilesForOwner(
  ownerId: string,
  userRegion: BrokerRegion = 'GLOBAL',
): BrokerProfile[] {
  const verifiedMap = ownerBrokerConnections.get(ownerId);
  return TRADINGVIEW_BROKER_CATALOG.map((item) => {
    const regionEligible = isBrokerRegionEligible(item, userRegion);
    if (item.id === 'paper') {
      return {
        ...item,
        regionEligible: true,
        connected: true,
        statusDetail: 'Connected · Simulated execution using live market quotes',
      };
    }
    if (item.executionMode === 'data_only') {
      return {
        ...item,
        regionEligible,
        connected: true,
        statusDetail: regionEligible
          ? 'Live public market-data feed active · Order execution routes to Paper Trading'
          : `Public feed available · Direct execution restricted in ${userRegion}`,
      };
    }
    const verified = verifiedMap?.get(item.id);
    if (verified) {
      return {
        ...item,
        regionEligible,
        connected: true,
        environment: verified.environment,
        accountLabel: verified.accountLabel,
        balance: verified.balance,
        equity: verified.equity,
        buyingPower: verified.buyingPower,
        currency: verified.currency,
        statusDetail: `Authorized (${verified.environment.toUpperCase()}) · Verified via live broker API`,
      };
    }
    if (item.executionMode === 'partner_portal') {
      return {
        ...item,
        regionEligible,
        connected: false,
        statusDetail: regionEligible
          ? 'Affiliated TradingView broker · View live feed & trade via Paper or open broker account'
          : `International broker (${item.regions.filter((r) => r !== 'GLOBAL').join('/')}) · View live feed & trade via Paper`,
      };
    }
    return {
      ...item,
      regionEligible,
      connected: false,
      statusDetail: 'Not connected — authorize with your broker API credentials to verify account',
    };
  });
}

export function listBrokersForSymbol(
  ownerId: string,
  meta: Pick<TradingViewSymbolMeta, 'symbol' | 'name' | 'description' | 'market' | 'type'>,
  userRegion: BrokerRegion = 'GLOBAL',
  includeOtherRegions = true,
): BrokerInstrumentMatch[] {
  const profiles = listBrokerProfilesForOwner(ownerId, userRegion);
  return getBrokersForInstrument(meta, userRegion, profiles, {
    includeOtherRegions,
    includePaper: true,
  });
}

/**
 * Verifies real broker API credentials against the broker's official account endpoint.
 * Never fabricates a connection — throws an explicit error if credentials fail verification.
 */
export async function connectBrokerForOwner(
  ownerId: string,
  brokerId: BrokerProviderId,
  creds: Record<string, string>,
): Promise<BrokerProfile> {
  const catalogDef = TRADINGVIEW_BROKER_CATALOG.find((b) => b.id === brokerId);
  if (!catalogDef) {
    throw new Error(`Unknown broker "${brokerId}".`);
  }

  if (brokerId === 'paper' || catalogDef.executionMode === 'data_only') {
    const profile = listBrokerProfilesForOwner(ownerId).find((b) => b.id === brokerId);
    if (!profile) throw new Error(`Unknown broker "${brokerId}".`);
    return profile;
  }

  if (brokerId === 'alpaca') {
    const apiKey = String(creds.apiKey || process.env.ALPACA_API_KEY || '').trim();
    const apiSecret = String(creds.apiSecret || process.env.ALPACA_API_SECRET || '').trim();
    const envRaw = String(creds.environment || 'paper').trim().toLowerCase();
    const env: 'paper' | 'live' = envRaw === 'live' ? 'live' : 'paper';
    if (!apiKey || !apiSecret) {
      throw new Error('Alpaca API Key ID and Secret Key are required to verify connection.');
    }
    const baseUrl = env === 'live' ? 'https://api.alpaca.markets' : 'https://paper-api.alpaca.markets';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${baseUrl}/v2/account`, {
        signal: controller.signal,
        headers: {
          'APCA-API-KEY-ID': apiKey,
          'APCA-API-SECRET-KEY': apiSecret,
        },
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Alpaca rejected credentials (HTTP ${res.status}): ${errText.slice(0, 160) || res.statusText}`);
      }
      const acct = (await res.json()) as {
        account_number?: string;
        cash?: string;
        equity?: string;
        buying_power?: string;
        currency?: string;
      };
      getOwnerMap(ownerId).set('alpaca', {
        brokerId: 'alpaca',
        environment: env,
        accountLabel: `Alpaca ${env.toUpperCase()} #${acct.account_number || 'Verified'}`,
        balance: Number(acct.cash || 0),
        equity: Number(acct.equity || 0),
        buyingPower: Number(acct.buying_power || 0),
        currency: acct.currency || 'USD',
        verifiedAt: new Date().toISOString(),
        credentials: { apiKey, apiSecret, environment: env },
      });
      return listBrokerProfilesForOwner(ownerId).find((b) => b.id === 'alpaca')!;
    } finally {
      clearTimeout(timer);
    }
  }

  if (brokerId === 'oanda') {
    const apiToken = String(creds.apiToken || process.env.OANDA_API_KEY || '').trim();
    const accountId = String(creds.accountId || process.env.OANDA_ACCOUNT_ID || '').trim();
    const envRaw = String(creds.environment || 'practice').trim().toLowerCase();
    const env: 'practice' | 'live' = envRaw === 'live' ? 'live' : 'practice';
    if (!apiToken || !accountId) {
      throw new Error('OANDA v20 Personal Access Token and Account ID are required.');
    }
    const baseUrl = env === 'live' ? 'https://api-fxtrade.oanda.com' : 'https://api-fxpractice.oanda.com';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${baseUrl}/v3/accounts/${encodeURIComponent(accountId)}/summary`, {
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiToken}`,
        },
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`OANDA rejected credentials (HTTP ${res.status}): ${errText.slice(0, 160) || res.statusText}`);
      }
      const data = (await res.json()) as {
        account?: {
          alias?: string;
          balance?: string;
          NAV?: string;
          marginAvailable?: string;
          currency?: string;
        };
      };
      const acct = data.account;
      getOwnerMap(ownerId).set('oanda', {
        brokerId: 'oanda',
        environment: env,
        accountLabel: acct?.alias ? `OANDA ${acct.alias} (${accountId})` : `OANDA ${accountId}`,
        balance: Number(acct?.balance || 0),
        equity: Number(acct?.NAV || acct?.balance || 0),
        buyingPower: Number(acct?.marginAvailable || 0),
        currency: acct?.currency || 'USD',
        verifiedAt: new Date().toISOString(),
        credentials: { apiToken, accountId, environment: env },
      });
      return listBrokerProfilesForOwner(ownerId).find((b) => b.id === 'oanda')!;
    } finally {
      clearTimeout(timer);
    }
  }

  if (brokerId === 'tradier') {
    const accessToken = String(creds.accessToken || process.env.TRADIER_ACCESS_TOKEN || '').trim();
    const envRaw = String(creds.environment || 'sandbox').trim().toLowerCase();
    const env: 'practice' | 'live' = envRaw === 'live' ? 'live' : 'practice';
    if (!accessToken) {
      throw new Error('Tradier Bearer Access Token is required to verify connection.');
    }
    const baseUrl = env === 'live' ? 'https://api.tradier.com' : 'https://sandbox.tradier.com';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${baseUrl}/v1/user/profile`, {
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Tradier rejected credentials (HTTP ${res.status}): ${errText.slice(0, 160) || res.statusText}`);
      }
      const data = (await res.json()) as { profile?: { name?: string; id?: string } };
      getOwnerMap(ownerId).set('tradier', {
        brokerId: 'tradier',
        environment: env,
        accountLabel: data.profile?.name ? `Tradier (${data.profile.name})` : `Tradier ${env.toUpperCase()}`,
        currency: 'USD',
        verifiedAt: new Date().toISOString(),
        credentials: { accessToken, environment: env },
      });
      return listBrokerProfilesForOwner(ownerId).find((b) => b.id === 'tradier')!;
    } finally {
      clearTimeout(timer);
    }
  }

  if (brokerId === 'tradestation') {
    const accessToken = String(creds.accessToken || process.env.TRADESTATION_ACCESS_TOKEN || '').trim();
    const envRaw = String(creds.environment || 'sim').trim().toLowerCase();
    const env: 'practice' | 'live' = envRaw === 'live' ? 'live' : 'practice';
    if (!accessToken) {
      throw new Error('TradeStation OAuth2 Bearer Access Token is required to verify connection.');
    }
    const baseUrl = env === 'live' ? 'https://api.tradestation.com' : 'https://sim-api.tradestation.com';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${baseUrl}/v3/brokerage/accounts`, {
        signal: controller.signal,
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`TradeStation rejected credentials (HTTP ${res.status}): ${errText.slice(0, 160) || res.statusText}`);
      }
      const data = (await res.json()) as { Accounts?: Array<{ AccountID?: string; Currency?: string }> };
      const firstAcct = data.Accounts?.[0];
      getOwnerMap(ownerId).set('tradestation', {
        brokerId: 'tradestation',
        environment: env,
        accountLabel: firstAcct?.AccountID ? `TradeStation #${firstAcct.AccountID}` : `TradeStation ${env.toUpperCase()}`,
        currency: firstAcct?.Currency || 'USD',
        verifiedAt: new Date().toISOString(),
        credentials: { accessToken, environment: env },
      });
      return listBrokerProfilesForOwner(ownerId).find((b) => b.id === 'tradestation')!;
    } finally {
      clearTimeout(timer);
    }
  }

  if (brokerId === 'tradovate') {
    const accessToken = String(creds.accessToken || process.env.TRADOVATE_ACCESS_TOKEN || '').trim();
    const envRaw = String(creds.environment || 'demo').trim().toLowerCase();
    const env: 'practice' | 'live' = envRaw === 'live' ? 'live' : 'practice';
    if (!accessToken) {
      throw new Error('Tradovate Bearer Access Token is required to verify connection.');
    }
    const baseUrl = env === 'live' ? 'https://live.tradovateapi.com' : 'https://demo.tradovateapi.com';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${baseUrl}/v1/account/list`, {
        signal: controller.signal,
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Tradovate rejected credentials (HTTP ${res.status}): ${errText.slice(0, 160) || res.statusText}`);
      }
      const accounts = (await res.json()) as Array<{ name?: string; id?: number }>;
      const first = Array.isArray(accounts) ? accounts[0] : undefined;
      getOwnerMap(ownerId).set('tradovate', {
        brokerId: 'tradovate',
        environment: env,
        accountLabel: first?.name ? `Tradovate ${first.name}` : `Tradovate ${env.toUpperCase()}`,
        currency: 'USD',
        verifiedAt: new Date().toISOString(),
        credentials: { accessToken, environment: env },
      });
      return listBrokerProfilesForOwner(ownerId).find((b) => b.id === 'tradovate')!;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(
    `${catalogDef.name} uses partner OAuth/portal onboarding rather than direct API keys. Open your ${catalogDef.name} portal or trade this asset via StratView Paper Trading using live quotes.`,
  );
}

export function disconnectBrokerForOwner(ownerId: string, brokerId: BrokerProviderId): BrokerProfile[] {
  ownerBrokerConnections.get(ownerId)?.delete(brokerId);
  return listBrokerProfilesForOwner(ownerId);
}
