import assert from 'node:assert/strict';
import {
  alignTimeToTimeframeBucket,
  applyLiveTickToBarSeries,
  mergeAndSortBars,
  mergeRefreshedHistoryWithLiveBars,
  timeframeToStepSeconds,
} from '../src/lib/liveTickBarEngine';
import { decodeYahooPricingProtobuf } from '../server/liveTickStream';
import { ALL_TIMEFRAMES, type OHLCVBar, type Timeframe } from '../src/types/trading';

function encodeVarint(val: bigint): number[] {
  const bytes: number[] = [];
  let v = val;
  while (v >= 0x80n) {
    bytes.push(Number((v & 0x7fn) | 0x80n));
    v >>= 7n;
  }
  bytes.push(Number(v));
  return bytes;
}

function encodeSint64(n: number): number[] {
  const bn = BigInt(Math.trunc(n));
  const zz = (bn << 1n) ^ (bn >> 63n);
  return encodeVarint(zz < 0n ? 0n : zz);
}

function buildYahooProtoPayload(fields: {
  id: string;
  price: number;
  timeMs: number;
  changePercent?: number;
  change?: number;
}): string {
  const chunks: Buffer[] = [];
  // field 1: string id (wireType 2 -> tag 0x0a)
  const idBuf = Buffer.from(fields.id, 'utf8');
  chunks.push(Buffer.from([0x0a, ...encodeVarint(BigInt(idBuf.length))]), idBuf);
  // field 2: float32 price (wireType 5 -> tag 0x15)
  const priceBuf = Buffer.alloc(5);
  priceBuf[0] = 0x15;
  priceBuf.writeFloatLE(fields.price, 1);
  chunks.push(priceBuf);
  // field 3: sint64 timeMs (wireType 0 -> tag 0x18)
  chunks.push(Buffer.from([0x18, ...encodeSint64(fields.timeMs)]));
  if (typeof fields.changePercent === 'number') {
    const b = Buffer.alloc(5);
    b[0] = (8 << 3) | 5;
    b.writeFloatLE(fields.changePercent, 1);
    chunks.push(b);
  }
  if (typeof fields.change === 'number') {
    const b = Buffer.alloc(5);
    b[0] = (12 << 3) | 5;
    b.writeFloatLE(fields.change, 1);
    chunks.push(b);
  }
  return Buffer.concat(chunks).toString('base64');
}

async function main() {
  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${name}:`, err instanceof Error ? err.stack || err.message : err);
    }
  }

  console.log('\n=== Real-Time Live Tick, Bar Alignment & All-Timeframe Rollover Suite ===');

  await test('(1) mergeAndSortBars merges Yahoo unaligned live snapshot into active candle without losing OHLC', () => {
    const bucket = 1798578000; // 21:00:00Z
    const raw: OHLCVBar[] = [
      { time: bucket, open: 1.06293, high: 1.06315, low: 1.06281, close: 1.06293, volume: 0 },
      // Yahoo live trailing snapshot aligned to same bucket
      { time: bucket, open: 1.06275, high: 1.06275, low: 1.06275, close: 1.06275, volume: 0 },
    ];
    const merged = mergeAndSortBars(raw);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].open, 1.06293, 'Must preserve opening price of active candle');
    assert.equal(merged[0].high, 1.06315, 'Must preserve high of active candle');
    assert.equal(merged[0].low, 1.06275, 'Must expand low to include live tick');
    assert.equal(merged[0].close, 1.06275, 'Must update close to live tick');
  });

  await test('(2) applyLiveTickToBarSeries updates live candle in-place and rolls over across ALL 17 timeframes', () => {
    const baseSec = Math.floor(Date.UTC(2026, 11, 29, 12, 0, 0) / 1000); // Tuesday 12:00 UTC

    for (const tf of ALL_TIMEFRAMES as Timeframe[]) {
      const bucket0 = alignTimeToTimeframeBucket(baseSec, tf, 'forex');
      const bars: OHLCVBar[] = [
        {
          time: bucket0,
          open: 1.0625,
          high: 1.0626,
          low: 1.0624,
          close: 1.06255,
          volume: 0,
        },
      ];

      // In-bucket tick (15 seconds into active bar) -> updates close & high in-place (no rollover)
      const r1 = applyLiveTickToBarSeries(bars, {
        price: 1.06268,
        timeSec: bucket0 + 15,
        tf,
        pricescale: 100000,
        market: 'forex',
        symbol: 'FX_IDC:EURUSD',
      });
      assert.equal(r1.changed, true, `[${tf}] in-bucket tick must mark changed`);
      assert.equal(r1.rolledOver, false, `[${tf}] in-bucket tick must NOT roll over`);
      assert.equal(r1.bars.length, 1, `[${tf}] bar count must remain 1`);
      assert.equal(r1.bars[0].close, 1.06268);
      assert.equal(r1.bars[0].high, 1.06268);
      assert.equal(r1.bars[0].low, 1.0624);

      // Next-bucket tick -> rolls over into a new candle cleanly!
      const step = timeframeToStepSeconds(tf);
      // Advance safely into next calendar bucket (for 1M/3M/6M/12M add 32 days per month)
      const nextTickSec =
        tf === '1M'
          ? bucket0 + 35 * 86400
          : tf === '3M'
            ? bucket0 + 100 * 86400
            : tf === '6M'
              ? bucket0 + 195 * 86400
              : tf === '12M'
                ? bucket0 + 380 * 86400
                : bucket0 + step + 10;
      const expectedNextBucket = alignTimeToTimeframeBucket(nextTickSec, tf, 'forex');

      const r2 = applyLiveTickToBarSeries(r1.bars, {
        price: 1.06273,
        timeSec: nextTickSec,
        tf,
        pricescale: 100000,
        market: 'forex',
        symbol: 'FX_IDC:EURUSD',
      });
      assert.equal(r2.changed, true, `[${tf}] next-bucket tick must mark changed`);
      assert.equal(r2.rolledOver, true, `[${tf}] next-bucket tick must roll over`);
      assert.equal(r2.bars.length, 2, `[${tf}] must append new candle`);
      assert.equal(r2.bars[1].time, expectedNextBucket, `[${tf}] new candle must be canonically aligned`);
      assert.equal(r2.bars[1].open, 1.06268, `[${tf}] contiguous rollover open must equal prior close`);
      assert.equal(r2.bars[1].close, 1.06273);
      assert.equal(r2.bars[1].high, 1.06273);
      assert.equal(r2.bars[1].low, 1.06268);
    }
  });

  await test('(3) applyLiveTickToBarSeries preserves 5-decimal pipette ticks and rejects stale/spike ticks', () => {
    const t0 = Math.floor(Date.UTC(2026, 11, 29, 14, 24, 0) / 1000);
    const bars: OHLCVBar[] = [
      { time: t0, open: 1.0625, high: 1.06255, low: 1.06248, close: 1.06251, volume: 0 },
    ];

    // 1-pipette tick (+0.00001) must register immediately
    const pipetteTick = applyLiveTickToBarSeries(bars, {
      price: 1.06252,
      timeSec: t0 + 12,
      tf: '1m',
      pricescale: 100000,
      market: 'forex',
      symbol: 'FX_IDC:EURUSD',
    });
    assert.equal(pipetteTick.changed, true);
    assert.equal(pipetteTick.bars[0].close, 1.06252);

    // Out-of-order stale tick earlier than active bucket is ignored
    const staleTick = applyLiveTickToBarSeries(pipetteTick.bars, {
      price: 1.0624,
      timeSec: t0 - 60,
      tf: '1m',
      pricescale: 100000,
      market: 'forex',
      symbol: 'FX_IDC:EURUSD',
    });
    assert.equal(staleTick.changed, false);

    // Huge cross-provider spike (>1.5% on FX) flags needsHistoryRefetch instead of creating giant wick
    const spikeTick = applyLiveTickToBarSeries(pipetteTick.bars, {
      price: 1.12,
      timeSec: t0 + 20,
      tf: '1m',
      pricescale: 100000,
      market: 'forex',
      symbol: 'FX_IDC:EURUSD',
    });
    assert.equal(spikeTick.changed, false);
    assert.equal(spikeTick.needsHistoryRefetch, true);
  });

  await test('(4) mergeRefreshedHistoryWithLiveBars never wipes out live ticks or rolled-over candles', () => {
    const nowBucket = alignTimeToTimeframeBucket(Math.floor(Date.now() / 1000), '1m', 'forex');
    const existing: OHLCVBar[] = [
      { time: nowBucket - 180, open: 1.0621, high: 1.0622, low: 1.062, close: 1.06215, volume: 0 }, // scrolled-back history
      { time: nowBucket - 120, open: 1.06215, high: 1.0623, low: 1.0621, close: 1.06225, volume: 0 },
      { time: nowBucket - 60, open: 1.06225, high: 1.0624, low: 1.0622, close: 1.06235, volume: 0 },
      { time: nowBucket, open: 1.06235, high: 1.06255, low: 1.0623, close: 1.06252, volume: 0 }, // live rolled-over candle
    ];
    // Lagging REST history only goes up to nowBucket - 60 (like TwelveData 1m!)
    const incomingLagging: OHLCVBar[] = [
      { time: nowBucket - 120, open: 1.06215, high: 1.0623, low: 1.0621, close: 1.06225, volume: 0 },
      { time: nowBucket - 60, open: 1.06225, high: 1.06242, low: 1.0622, close: 1.06235, volume: 0 },
    ];

    const merged = mergeRefreshedHistoryWithLiveBars(existing, incomingLagging, '1m');
    assert.equal(merged.length, 4, 'Must preserve both earlier scrolled history AND live rolled-over bar');
    assert.equal(merged[0].time, nowBucket - 180);
    assert.equal(merged[merged.length - 1].time, nowBucket);
    assert.equal(merged[merged.length - 1].close, 1.06252);

    // Same-bucket REST refresh preserves live intrabar high/low & fresher close
    const incomingSameBucket: OHLCVBar[] = [
      { time: nowBucket - 120, open: 1.06215, high: 1.0623, low: 1.0621, close: 1.06225, volume: 0 },
      { time: nowBucket - 60, open: 1.06225, high: 1.06242, low: 1.0622, close: 1.06235, volume: 0 },
      { time: nowBucket, open: 1.06235, high: 1.0624, low: 1.06234, close: 1.06238, volume: 0 },
    ];
    const mergedSame = mergeRefreshedHistoryWithLiveBars(existing, incomingSameBucket, '1m');
    assert.equal(mergedSame[mergedSame.length - 1].close, 1.06252);
    assert.equal(mergedSame[mergedSame.length - 1].high, 1.06255);
    assert.equal(mergedSame[mergedSame.length - 1].low, 1.0623);
  });

  await test('(5) decodeYahooPricingProtobuf decodes 5-decimal Forex ticks cleanly', () => {
    const b64 = buildYahooProtoPayload({
      id: 'EURUSD=X',
      price: 1.06252,
      timeMs: 1798580402000,
      changePercent: -0.42,
      change: -0.00449,
    });
    const decoded = decodeYahooPricingProtobuf(b64);
    assert.ok(decoded);
    assert.equal(decoded.id, 'EURUSD=X');
    assert.ok(Math.abs((decoded.price ?? 0) - 1.06252) < 1e-5);
    assert.equal(decoded.timeMs, 1798580402000);
    assert.ok(Math.abs((decoded.changePercent ?? 0) - -0.42) < 1e-3);
  });

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
