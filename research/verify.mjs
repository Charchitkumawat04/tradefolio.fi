import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { cachePath, configPath, digest, evidencePath, fingerprints, loadConfig, loadDevelopment, lockPath, MANIFEST, readJson } from './src/inputs.ts';
import { ASSETS, DEV_END, FOLDS, HORIZON, RANDOM_SCHEDULES, REPLICATES, RULES, SCENARIOS } from './src/policy.ts';

const manifest = readJson(MANIFEST);
const sources = fingerprints();
for (const asset of ASSETS) {
  const input = manifest.assets[asset];
  const lock = readJson(lockPath(asset));
  if (!input.fit) {
    assert.equal(lock.validationPassed, false);
    continue;
  }
  const training = readJson(cachePath(asset, 'train'));
  const validation = readJson(cachePath(asset, 'validation'));
  const indicators = readJson(`research/evidence/${asset.toLowerCase()}.indicators.json`);
  const evidence = readJson(evidencePath(asset));
  assert.equal(lock.configSha256, digest(loadConfig(asset, configPath(asset))));
  assert.equal(lock.manifestSha256, digest(manifest));
  assert.deepEqual(lock.dataDigests, input);
  for (const key of Object.keys(sources)) assert.equal(lock[key], sources[key]);
  assert.equal(lock.trainReportSha256, digest(training));
  assert.equal(lock.validationReportSha256, digest(validation));
  assert.equal(lock.developmentEvidenceSha256, digest(evidence));
  assert.equal(lock.selectedRule, training.selected);
  assert.equal(lock.validationPassed, validation.status === 'PASS');
  assert.equal(evidence.state, 'PRE_FINAL');
  assert.ok(readdirSync(dirname(cachePath(asset, 'train'))).every(name => !name.startsWith('final')));
  const cases = training.scenarios.map(row => `${row.rule}/${row.fold}/${row.scenario}`).sort();
  const expectedCases = RULES.flatMap(rule => FOLDS.slice(0, 3).flatMap(fold => SCENARIOS.map(scenario =>
    `${rule.id}/${fold.name}/${scenario.id}`))).sort();
  assert.deepEqual(cases, expectedCases);
  for (const fold of FOLDS.slice(0, 4)) {
    const bars = loadDevelopment(asset, fold, input);
    assert.equal(bars[0].closeTs, fold.from);
    assert.ok(bars.at(-1).closeTs < fold.to && bars.at(-1).closeTs < DEV_END);
  }
  if (validation.selected) {
    assert.equal(validation.selected, training.selected);
    if (validation.controls.random.reason === null) {
      assert.equal(validation.controls.random.schedules, RANDOM_SCHEDULES);
      assert.equal(validation.controls.random.countPerSchedule, validation.candidate[0].summary.closedCount);
      assert.equal(validation.controls.random.exposureHours, validation.candidate[0].summary.exposureHours);
    }
    for (const interval of validation.inference) assert.ok(interval.candidate.validDraws <= REPLICATES);
  }
  assert.equal(indicators.period_to_ts, DEV_END);
  assert.equal(Object.keys(indicators.indicators).length, 6);
  for (const { n, quantiles } of Object.values(indicators.indicators)) {
    assert.ok(n > 0);
    assert.equal(quantiles.length, 101);
    assert.ok(quantiles.every((value, index) => Number.isFinite(value) && (!index || value >= quantiles[index - 1])));
  }
  assert.deepEqual(evidence.rules.map(row => row.rule_id), RULES.map(rule => rule.id));
  for (const record of evidence.rules) {
    assert.equal(record.evidence, null);
    assert.ok(['NO_EDGE', 'INSUFFICIENT_EVIDENCE', 'PENDING'].includes(record.evidence_grade));
    assert.ok(record.past_triggers.every(({ trigger_close_ts: stamp, outcome }, index) => stamp >= FOLDS[0].from && stamp < DEV_END
      && (!index || stamp > record.past_triggers[index - 1].trigger_close_ts)
      && ['TP', 'SL', 'TIMEOUT', 'GAP', 'NO_FILL', 'UNRESOLVED'].includes(outcome)));
    const band = record.forward_band;
    if (!band) continue;
    assert.equal(band.period_to_ts, DEV_END);
    assert.ok(band.n > 0 && band.n <= record.past_triggers.length);
    assert.deepEqual(band.offsets_h, Array.from({ length: HORIZON + 1 }, (_, index) => index));
    for (const values of [band.p10, band.p50, band.p90]) {
      assert.equal(values.length, HORIZON + 1);
      assert.equal(values[0], 0);
      assert.ok(values.every(Number.isFinite));
    }
    assert.ok(band.p10.every((value, index) => value <= band.p50[index] && band.p50[index] <= band.p90[index]));
  }
  console.log(`${asset}: verified ${cases.length} train scenarios, 4 split digests, validation lock, 8 overlays and 6 indicator tables`);
}
