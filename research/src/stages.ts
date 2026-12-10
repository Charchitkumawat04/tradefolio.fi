import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { cachePath, configPath, digest, evidencePath, fileDigest, fingerprints, git, loadConfig, loadDevelopment, lockPath,
  MANIFEST, readAuthorizedFinal, readJson, receiptPath, save, stable } from './inputs.ts';
import type { Manifest } from './inputs.ts';
import { finalArtifact, indicatorTables, overlays } from './artifacts.ts';
import type { AssetArtifact } from './artifacts.ts';
import { activeEvaluation } from './inference.ts';
import { DEV_END, FOLDS, RULES, SCENARIOS, SEED, VERSION } from './policy.ts';
import type { Asset, Rule } from './policy.ts';
import { reserveFinal, validateAuthorization } from './seal.ts';
import type { Lock } from './seal.ts';
import { dataset, simulate } from './simulation.ts';

type Stage = 'train' | 'validation' | 'final';
type Summary = ReturnType<typeof simulate>['summary'];
interface TrainRow { rule: string; fold: string; scenario: string; splitDigest: string; summary: Summary }
interface TrainReport { stage: 'train'; asset: Asset; configSha256: string; manifestSha256: string;
  fingerprints: ReturnType<typeof fingerprints>; ranking: { rule: string; score: number | null; counts: number[] }[];
  selected: string | null; scenarios: TrainRow[] }

export function rank(training: { rule: string; fold: string; scenario: string; summary: Pick<Summary, 'closedCount' | 'meanReturn'> }[]) {
  const records = RULES.map(rule => {
    const epochs = FOLDS.slice(0, 3).map(fold => training.find(row => row.rule === rule.id && row.fold === fold.name && row.scenario === 'base'));
    if (epochs.some(epoch => !epoch)) throw new Error(`Missing training epoch for ${rule.id}`);
    const counts = epochs.map(epoch => epoch!.summary.closedCount);
    const values = epochs.map(epoch => epoch!.summary.meanReturn);
    const score = counts.every(count => count >= 25) && values.every(value => value !== null)
      ? (values as number[]).sort((left, right) => left - right)[1]! : null;
    return { rule: rule.id, score, counts };
  });
  return records.sort((left, right) => (right.score ?? -Infinity) - (left.score ?? -Infinity)
    || (left.rule < right.rule ? -1 : left.rule > right.rule ? 1 : 0));
}

function cwdLog(asset: Asset, row: Record<string, unknown>) {
  const path = `${dirname(cachePath(asset, 'train'))}/activity.jsonl`;
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, `${JSON.stringify({ time: new Date().toISOString(), ...row })}\n`);
}

function task<T>(asset: Asset, metadata: Record<string, unknown>, callback: () => T): T {
  cwdLog(asset, { ...metadata, status: 'STARTED' });
  try {
    const result = callback();
    cwdLog(asset, { ...metadata, status: 'COMPLETE' });
    return result;
  } catch (error) {
    cwdLog(asset, { ...metadata, status: 'FAILED', error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

function committed(path: string) {
  try {
    if (!git('show', `HEAD:${path}`).equals(readFileSync(path))) throw new Error('content differs');
  } catch {
    throw new Error(`Final refused: commit the exact locked file ${path} before running`);
  }
}

const sameFingerprints = (left: TrainReport['fingerprints'], right: TrainReport['fingerprints']) => stable(left) === stable(right);

export function run(stage: Stage, asset: Asset, suppliedConfigPath: string) {
  const config = loadConfig(asset, suppliedConfigPath);
  const manifest = readJson<Manifest>(MANIFEST);
  if (manifest.version !== VERSION) throw new Error('Unsupported manifest version');
  const entry = manifest.assets[asset];
  if (!entry) throw new Error('Asset is not in the manifest');
  const hashes = fingerprints();
  const configSha256 = digest(config);
  const manifestSha256 = digest(manifest);
  const lockFile = lockPath(asset);
  const context = { asset, version: VERSION, seed: SEED, stage, configSha256, manifestSha256 };
  const identity = { asset, configSha256, manifestSha256, dataDigests: entry, ...hashes };

  if (!entry.fit) {
    if (stage === 'final') throw new Error('Final refused: asset failed the source audit');
    save(cachePath(asset, stage), { ...context, status: 'INSUFFICIENT_EVIDENCE', reason: 'NOT_FIT' });
    if (stage === 'validation') save(lockFile, { ...identity, selectedRule: null, validationPassed: false,
      developmentEvidenceSha256: '', trainReportSha256: '', validationReportSha256: '' } satisfies Lock);
    console.log(`${asset}: INSUFFICIENT_EVIDENCE (audit NOT FIT)`);
    return;
  }

  if (stage === 'train') {
    if (existsSync(lockFile)) throw new Error('Training refused: asset already locked');
    const scenarios: TrainRow[] = [];
    const logs = [];
    for (const fold of FOLDS.slice(0, 3)) {
      const data = dataset(loadDevelopment(asset, fold, entry), fold);
      for (const rule of RULES) {
        for (const scenario of SCENARIOS) {
          const splitDigest = entry.development[fold.name]!;
          const meta = { ...context, fold: fold.name, rule: rule.id, scenario, splitDigest };
          const evaluation = task(asset, meta, () => simulate(data, rule, scenario));
          scenarios.push({ rule: rule.id, fold: fold.name, scenario: scenario.id, splitDigest, summary: evaluation.summary });
          logs.push({ ...meta, attempts: evaluation.attempts, trades: evaluation.trades });
        }
      }
    }
    const ranking = rank(scenarios);
    const selected = ranking.find(row => row.score !== null)?.rule ?? null;
    save(cachePath(asset, 'train-events'), logs, true);
    save(cachePath(asset, 'train'), { ...context, stage, fingerprints: hashes, ranking, selected, scenarios } satisfies TrainReport);
    console.log(`${asset}: ${selected ?? 'INSUFFICIENT_EVIDENCE'} selected on train`);
    return;
  }

  if (stage === 'validation') {
    if (existsSync(lockFile)) throw new Error('Validation refused: asset already locked');
    const training = readJson<TrainReport>(cachePath(asset, 'train'));
    if (training.stage !== 'train' || training.asset !== asset || training.configSha256 !== configSha256
      || training.manifestSha256 !== manifestSha256 || !sameFingerprints(training.fingerprints, hashes)) {
      throw new Error('Training report no longer matches these inputs');
    }
    const ranking = rank(training.scenarios);
    if (stable(ranking) !== stable(training.ranking) || training.selected !== (ranking.find(row => row.score !== null)?.rule ?? null)) {
      throw new Error('Training selection does not match the fixed ranking rule');
    }
    const selected = RULES.find(rule => rule.id === training.selected) ?? null;
    const fold = FOLDS[3]!;
    const validation = loadDevelopment(asset, fold, entry);
    const valData = dataset(validation, fold);
    const evaluation = selected ? task(asset, { ...context, rule: selected.id, fold: fold.name,
      splitDigest: entry.development[fold.name], scenarios: SCENARIOS, purpose: 'selection_gate' }, () => activeEvaluation(valData, selected)) : null;
    const report = evaluation === null ? { ...context, selected: null, status: 'INSUFFICIENT_EVIDENCE', reason: 'NO_RULE_ELIGIBLE' } : (() => {
      const { events, finalGate, ...result } = evaluation;
      save(cachePath(asset, 'validation-events'), events, true);
      return { ...context, selected: selected!.id, status: result.validationGate.pass ? 'PASS' : 'FAIL', ...result };
    })();
    const development = [...FOLDS.slice(0, 3).flatMap(part => loadDevelopment(asset, part, entry)), ...validation];
    const descriptions = task(asset, { ...context, rules: RULES.map(rule => rule.id), fold: 'train_validation',
      splitDigests: entry.development, scenario: SCENARIOS[0], purpose: 'descriptive_overlays_only' }, () =>
      overlays(asset, development, entry.development, selected, evaluation?.validationGate ?? null));
    const indicatorPath = `research/evidence/${asset.toLowerCase()}.indicators.json`;
    save(cachePath(asset, 'validation'), report);
    save(evidencePath(asset), descriptions, true);
    save(indicatorPath, indicatorTables(asset, development, FOLDS[0]!.from, DEV_END), true);
    save(lockFile, { ...identity, selectedRule: training.selected, validationPassed: evaluation?.validationGate.pass ?? false,
      developmentEvidenceSha256: digest(descriptions), trainReportSha256: digest(training), validationReportSha256: digest(report) } satisfies Lock);
    console.log(`${asset}: ${report.status}; locked ${training.selected ?? 'no rule'}${evaluation?.validationGate.pass ? '' : ' (final ineligible)'}`);
    return;
  }

  if (!existsSync(lockFile)) throw new Error('Final refused: missing lock');
  const lock = readJson<Lock>(lockFile);
  if (!lock.validationPassed) throw new Error('Final refused: validation did not authorize final');
  const prior = readJson<AssetArtifact>(evidencePath(asset));
  const { rule, lockDigest } = validateAuthorization(lock, identity, prior.state, digest(prior));
  for (const path of [lockFile, MANIFEST, configPath(asset), evidencePath(asset)]) committed(path);
  if (fileDigest(receiptPath(asset)) !== entry.receiptsSha256) throw new Error('Final refused: audited receipts changed');
  const marker = cachePath(asset, `final-consumed-${lockDigest}`);
  reserveFinal(marker, lockDigest);
  task(asset, { ...context, rule: rule.id, lockDigest }, () => {
    const source = readAuthorizedFinal(asset, entry);
    const evaluation = activeEvaluation(dataset(source.bars, FOLDS[4]!), rule);
    const { events, validationGate, ...result } = evaluation;
    save(cachePath(asset, 'final-events'), events, true);
    save(cachePath(asset, 'final'), { ...context, lockDigest, splitDigest: source.splitDigest, rule: rule.id, ...result });
    save(evidencePath(asset), finalArtifact(prior, asset, rule, source.splitDigest, evaluation), true);
    console.log(`${asset}: locked evaluation complete`);
  });
}
