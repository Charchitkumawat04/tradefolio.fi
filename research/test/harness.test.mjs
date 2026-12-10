import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { circularBlockBootstrap, mulberry32 } from '../../packages/engine/dist/index.js';
import { CACHE, digest, loadDevelopment, readSafePrefix, stable } from '../src/inputs.ts';
import { circularDraws } from '../src/inference.ts';
import { DEV_END, eligible, FOLDS, HOUR, RULES, SCENARIOS, SEED } from '../src/policy.ts';
import { reserveFinal, validateAuthorization } from '../src/seal.ts';
import { attempt, dataset, decisionIndices, opportunities, simulate } from '../src/simulation.ts';
import { rank } from '../src/stages.ts';

const origin = Math.floor(1600000000 / HOUR) * HOUR;
const fixture = (length = 130, broken = [], embargo = 25) => {
  const bars = Array.from({ length }, (_, index) => ({
    closeTs: origin + index * HOUR, openTs: origin + (index - 1) * HOUR,
    o: 10000 + 200 * index, h: 10180 + 200 * index, l: 9950 + 200 * index, c: 10100 + 200 * index,
    v: null, valid: !broken.includes(index), present: !broken.includes(index),
  }));
  return dataset(bars, { name: 'synthetic', from: origin, to: origin + length * HOUR, embargo });
};
const bucket = (run) => {
  mkdirSync(CACHE, { recursive: true });
  const directory = mkdtempSync(join(CACHE, 'test-'));
  const file = join(directory, 'fixture.json');
  try { return run(file); }
  finally { unlinkSync(file); rmdirSync(directory); }
};

test('common fold sizes, chronological splits and validation cutoff', () => {
  assert.deepEqual(FOLDS.map(fold => (fold.to - fold.from) / HOUR), [10723, 8760, 13176, 13128, 12656]);
  assert.equal(FOLDS[3].to, DEV_END);
  for (let index = 1; index < FOLDS.length; index++) assert.equal(FOLDS[index - 1].to, FOLDS[index].from);
  assert.throws(() => loadDevelopment('SOL', FOLDS[4], {}), /not permitted/);
});

test('purge, embargo and per-fold warmup accept exact boundaries', () => {
  const data = fixture();
  const fold = data.fold;
  assert.equal(eligible(fold, origin + 24 * HOUR, 24), false);
  assert.equal(eligible(fold, origin + 25 * HOUR, 24), true);
  assert.equal(eligible(fold, origin + 70 * HOUR, 72), false);
  assert.equal(eligible(fold, origin + 72 * HOUR, 72), true);
  assert.equal(eligible(fold, fold.to - 26 * HOUR, 24), true);
  assert.equal(eligible(fold, fold.to - 25 * HOUR, 24), false);
});

test('sealed mixed-file prefix never parses anything after the last development row', () => bucket(file => {
  writeFileSync(file, '[[1000,1,2,1,2],[2000,2,3,2,3],THIS MUST NOT BE READ');
  assert.deepEqual(readSafePrefix(file, 2000), [[1000, 1, 2, 1, 2], [2000, 2, 3, 2, 3]]);
}));

test('missing boundary hour rejects instead of parsing any next-row prices', () => bucket(file => {
  writeFileSync(file, '[[1000,1,2,1,2],[3000,THIS MUST NOT BE READ');
  assert.throws(() => readSafePrefix(file, 2000), /stopped before reading its OHLC values/);
}));

test('breakout uses prior high and restarts after a gap; overlay skips embargo', () => {
  const rule = RULES[0];
  const data = fixture(130, [30]);
  const decisions = decisionIndices(data, rule);
  assert.deepEqual(decisions.filter(index => index < 55), [25, 26, 27, 28, 29]);
  assert.equal(decisions.includes(55), true);
  assert.equal(decisionIndices(data, rule, 'overlay').includes(24), true);
  const adjusted = data.bars.map((bar, index) => index === 25 ? { ...bar, c: data.bars[24].h, l: data.bars[24].h } : bar);
  assert.equal(decisionIndices(dataset(adjusted, data.fold), rule).includes(25), false);
});

test('reservations block through decision +25h despite early exits', () => {
  const data = fixture();
  assert.deepEqual(opportunities(data, 24), [25, 51, 77, 103]);
  const result = simulate(data, RULES[0], SCENARIOS[0]);
  assert.deepEqual(result.trades.map(trade => (trade.decisionTs - origin) / HOUR), [25, 51, 77, 103]);
  assert.equal(result.trades[0].entryTs, origin + 26 * HOUR);
  assert.ok(result.trades[0].exitTs < origin + 51 * HOUR);
});

test('entry gap cancels rather than rolling forward', () => {
  const data = fixture(130, [27]);
  const result = attempt(data, 25, RULES[0], SCENARIOS[0]);
  assert.equal(result.status, 'NO_FILL');
  assert.equal(result.reason, 'MISSING_ENTRY_BAR');
});

test('in-position gap exits at next valid open and no recovery exists past its fold', () => {
  const bumped = fixture(130, [28, 29]);
  const bars = bumped.bars.map((bar, index) => index === 27 ? { ...bar, h: bar.o + 70, c: bar.o + 20 } : bar);
  const trade = attempt(dataset(bars, bumped.fold), 25, RULES[1], SCENARIOS[0]);
  assert.equal(trade.exitReason, 'GAP');
  assert.equal(trade.exitTs, origin + 29 * HOUR);
  const clipped = bars.slice(0, 30);
  assert.equal(attempt(dataset(clipped, { ...bumped.fold, to: origin + 30 * HOUR }), 25, RULES[1], SCENARIOS[0]).status, 'UNRESOLVED');
});

test('a target-first sensitivity cannot change frozen primary tie behavior', () => {
  const data = fixture();
  const bars = data.bars.map((bar, index) => index === 27 ? { ...bar, h: bar.o + 600, l: bar.o - 600 } : bar);
  const adjusted = dataset(bars, data.fold);
  assert.equal(attempt(adjusted, 25, RULES[0], SCENARIOS[0]).exitReason, 'SL');
  assert.equal(attempt(adjusted, 25, RULES[0], SCENARIOS[3]).exitReason, 'TP');
});

test('rank is median base expectancy, rejects under-count folds and ties by ASCII ID', () => {
  const scores = RULES.flatMap((rule, ruleIndex) => FOLDS.slice(0, 3).map((fold, epoch) => ({
    rule: rule.id, fold: fold.name, scenario: 'base',
    summary: { closedCount: ruleIndex === 2 && epoch === 0 ? 24 : 25, meanReturn: ruleIndex === 2 ? 5 : [1, 3, 2][epoch] },
  })));
  const ranking = rank(scores);
  assert.deepEqual(ranking[0], { rule: 'B24-1', score: 2, counts: [25, 25, 25] });
  assert.equal(ranking.at(-1).rule, 'B72-1');
  assert.equal(ranking.at(-1).score, null);
});

test('aligned draws match engine bootstrap for the seed and remain paired', () => {
  const inputs = [{ returns: [1, 3, 0, -1, 2], counts: [1, 1, 0, 1, 1] }, { returns: [2, 6, 0, -2, 4], counts: [1, 1, 0, 1, 1] }];
  const observed = circularDraws(inputs, 2, 25, mulberry32(SEED));
  const expected = circularBlockBootstrap(inputs, { blockLength: 2, replicates: 25, seed: SEED }).map(result => result.draws);
  assert.deepEqual(observed, expected);
  assert.deepEqual(circularDraws(inputs, 2, 25, mulberry32(SEED)), observed);
  assert.notDeepEqual(circularDraws(inputs, 2, 25, mulberry32(SEED + 1)), observed);
});

test('canonical lock JSON sorts keys without changing digest on insertion order', () => {
  assert.equal(stable({ z: 1, a: [2] }), '{"a":[2],"z":1}');
  assert.equal(digest({ z: 1, a: [2] }), digest({ a: [2], z: 1 }));
});

test('authorization refuses absent, failed, mismatched, and published locks', () => {
  const identity = { asset: 'SOL', configSha256: 'config', manifestSha256: 'manifest', dataDigests: { fit: true },
    engineRevision: 'revision', engineSourceSha256: 'engine', harnessSha256: 'harness' };
  const lock = { ...identity, selectedRule: 'B24-1', validationPassed: true, developmentEvidenceSha256: 'artifact' };
  assert.throws(() => validateAuthorization(null, identity, 'PRE_FINAL', 'artifact'), /missing lock/);
  assert.throws(() => validateAuthorization({ ...lock, validationPassed: false }, identity, 'PRE_FINAL', 'artifact'), /did not authorize/);
  assert.throws(() => validateAuthorization(lock, { ...identity, manifestSha256: 'changed' }, 'PRE_FINAL', 'artifact'), /manifestSha256/);
  assert.throws(() => validateAuthorization(lock, identity, 'FINAL', 'artifact'), /already published/);
  assert.throws(() => validateAuthorization(lock, identity, 'PRE_FINAL', 'changed'), /digest changed/);
  assert.equal(validateAuthorization(lock, identity, 'PRE_FINAL', 'artifact').rule.id, 'B24-1');
});

test('an exclusive marker consumes the same lock once', () => bucket(file => {
  reserveFinal(file, 'test-lock-digest');
  assert.throws(() => reserveFinal(file, 'test-lock-digest'), /already consumed/);
}));
