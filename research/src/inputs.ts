import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ResearchBar } from './simulation.ts';
import { ASSETS, COINS, DEV_END, FOLDS, HOUR, VERSION } from './policy.ts';
import type { Asset, Fold } from './policy.ts';

export const CACHE = 'data/cache/a3/eval';
export const MANIFEST = 'research/manifest.json';
export const evidencePath = (asset: Asset) => `research/evidence/${asset.toLowerCase()}.json`;
export const lockPath = (asset: Asset) => `research/lock/${asset.toLowerCase()}.lock.json`;
export const configPath = (asset: Asset) => `research/config/${asset.toLowerCase()}.json`;
export const cachePath = (asset: Asset, name: string) => `${CACHE}/${asset.toLowerCase()}/${name}.json`;
const rawDir = (asset: Asset) => asset === 'SOL' ? 'data/raw/a3/aggregate' : `data/raw/a3/${COINS[asset]}/aggregate`;
export const receiptPath = (asset: Asset) => `${rawDir(asset)}/calls.jsonl`;
export const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

export function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const fields = value as Record<string, unknown>;
    return `{${Object.keys(fields).sort().map(key => `${JSON.stringify(key)}:${stable(fields[key])}`).join(',')}}`;
  }
  if (value === undefined || (typeof value === 'number' && !Number.isFinite(value))) throw new Error('Non-JSON value');
  return JSON.stringify(value);
}

export const digest = (value: unknown) => sha256(`${stable(value)}\n`);
export const fileDigest = (path: string) => sha256(readFileSync(path));
export function readJson<T = any>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function save(path: string, value: unknown, compact = false) {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, `${compact ? stable(value) : JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
  renameSync(temporary, path);
}

export const AUDIT: Record<Asset, { fit: boolean; fullCanonicalSha256: string }> = {
  SOL: { fit: true, fullCanonicalSha256: '99355b35d3c889c4383b6fbd45edfb5a168ae29a8664f29a90b7f08eb700795a' },
  BTC: { fit: true, fullCanonicalSha256: '79a006d11d151d09930ed8ea2c0fc6d1291a3a3871f89f0a92da3c8c552364e3' },
  ETH: { fit: true, fullCanonicalSha256: '28992a4a8b9af6913aeed9ba8369654808816a2ab1f252c96d2c3f2fb31bf2a1' },
};

type Row = [close: number, open: number, high: number, low: number, closePrice: number];
type Receipt = {
  name: string; status: number; sha256: string; path: string;
  params: { from: number; to: number; vs_currency: string; interval: string };
};
export interface AssetManifest {
  fit: boolean;
  fullCanonicalSha256: string;
  receiptsSha256: string;
  development: Record<string, string>;
}
export interface Manifest { version: string; assets: Record<Asset, AssetManifest> }
export interface Config { asset: Asset; version: string }
export function loadConfig(asset: Asset, path: string): Config {
  const config: unknown = readJson(path);
  if (stable(config) !== stable({ asset, version: VERSION })) throw new Error('Config differs from fixed asset protocol');
  return config as Config;
}

export function readSafePrefix(path: string, lastCloseMs: number): unknown[] {
  const descriptor = openSync(path, 'r');
  const byte = Buffer.alloc(1);
  const rows: unknown[] = [];
  const next = () => readSync(descriptor, byte, 0, 1, null) ? String.fromCharCode(byte[0]!) : '';
  const token = () => {
    let char = next();
    while (char && /\s/.test(char)) char = next();
    return char;
  };
  try {
    if (token() !== '[') throw new Error('Expected a provider array');
    let previous = -1;
    for (let start = token(); start; start = token()) {
      if (start === ']') break;
      if (start === ',') continue;
      if (start !== '[') throw new Error('Expected an OHLC row');
      let stamp = '';
      for (let char = token(); char !== ','; char = next()) {
        if (!char || !/[0-9\s]/.test(char) || stamp.length > 24) throw new Error('Invalid OHLC timestamp');
        stamp += char;
      }
      const time = Number(stamp);
      if (!stamp.trim() || !Number.isSafeInteger(time) || time <= previous || time > lastCloseMs) {
        throw new Error('Missing audited boundary hour or unordered page; stopped before reading its OHLC values');
      }
      previous = time;
      let row = `[${stamp},`;
      for (let char = next(); char !== ']'; char = next()) {
        if (!char || !/[0-9.,+eE\s-]/.test(char) || row.length > 512) throw new Error('Invalid OHLC row');
        row += char;
      }
      rows.push(JSON.parse(`${row}]`));
      if (time === lastCloseMs) return rows;
    }
    throw new Error('Audited boundary hour not found');
  } finally {
    closeSync(descriptor);
  }
}

function receipts(asset: Asset, expected: string): Receipt[] {
  const body = readFileSync(receiptPath(asset));
  if (sha256(body) !== expected) throw new Error('Snapshot receipt digest changed');
  const records = body.toString('utf8').trim().split('\n').map(line => JSON.parse(line) as Receipt)
    .filter(record => record.status === 200).sort((left, right) => left.params.from - right.params.from);
  if (!records.length || new Set(records.map(record => record.name)).size !== records.length || records.some(record =>
    !/^page_\d{3}$/.test(record.name) || !/^[a-f0-9]{64}$/.test(record.sha256)
    || record.path !== `/coins/${COINS[asset]}/ohlc/range` || record.params.interval !== 'hourly'
    || record.params.vs_currency !== 'usd' || !Number.isSafeInteger(record.params.from)
    || !Number.isSafeInteger(record.params.to) || record.params.from > record.params.to)) throw new Error('Invalid receipts');
  return records;
}

function validateRow(candidate: unknown, receipt: Receipt): Row {
  if (!Array.isArray(candidate) || candidate.length !== 5 || !candidate.every(Number.isFinite)
    || !Number.isSafeInteger(candidate[0]) || candidate[0] % (HOUR * 1000) !== 0) throw new Error('Malformed or off-grid OHLC');
  const [millis, open, high, low, close] = candidate as Row;
  const label = millis / 1000;
  if (label < receipt.params.from || label > receipt.params.to || low <= 0 || low > Math.min(open, close)
    || high < Math.max(open, close)) throw new Error('Invalid audited OHLC or request coverage');
  return [label, open, high, low, close];
}

function readSnapshot(asset: Asset, from: number, to: number, receiptsSha256: string, sealedAccess: boolean): Row[] {
  if (!sealedAccess && to > DEV_END) throw new Error('Development reader refuses sealed dates');
  const result = new Map<number, Row>();
  const last = to - HOUR;
  for (const receipt of receipts(asset, receiptsSha256)) {
    if (receipt.params.to < from || receipt.params.from > last) continue;
    const path = `${rawDir(asset)}/${receipt.name}.json`;
    let page: unknown;
    if (sealedAccess || receipt.params.to <= last) {
      const body = readFileSync(path);
      if (sha256(body) !== receipt.sha256) throw new Error(`Snapshot body digest changed: ${receipt.name}`);
      page = JSON.parse(body.toString('utf8'));
    } else {
      page = readSafePrefix(path, last * 1000);
    }
    if (!Array.isArray(page)) throw new Error('Expected an OHLC array');
    let previous = -1;
    for (const candidate of page) {
      const row = validateRow(candidate, receipt);
      const [label] = row;
      if (label <= previous) throw new Error('Audited page must be strictly chronological');
      previous = label;
      if (label < from || label > last) continue;
      const overlap = result.get(label);
      if (overlap && row.some((value, index) => value !== overlap[index])) throw new Error('Conflicting OHLC overlap');
      result.set(label, row);
    }
  }
  const rows = [...result.values()].sort((left, right) => left[0] - right[0]);
  if (rows[0]?.[0] !== from || rows.at(-1)?.[0] !== last) throw new Error('Audited input is missing a split endpoint');
  return rows;
}

function grid(rows: Row[], fold: Fold): ResearchBar[] {
  const observed = new Map(rows.map(row => [row[0], row]));
  return Array.from({ length: (fold.to - fold.from) / HOUR }, (_, index) => {
    const closeTs = fold.from + index * HOUR;
    const row = observed.get(closeTs);
    const [, open, high, low, close] = row ?? [closeTs, 1, 1, 1, 1];
    const [o, h, l, c] = [open, high, low, close].map(price => Math.round(price * 1_000_000)) as [number, number, number, number];
    return { openTs: closeTs - HOUR, closeTs, o, h, l, c, v: null, present: !!row,
      valid: !!row && !(o === h && h === l && l === c) };
  });
}

export function freezeDevelopment(): Manifest {
  const assets = {} as Record<Asset, AssetManifest>;
  const snapshots: { path: string; rows: Row[] }[] = [];
  for (const asset of ASSETS) {
    const { fit, fullCanonicalSha256 } = AUDIT[asset];
    const receiptsSha256 = fileDigest(receiptPath(asset));
    const development: Record<string, string> = {};
    if (fit) {
      const rows = readSnapshot(asset, FOLDS[0]!.from, DEV_END, receiptsSha256, false);
      for (const fold of FOLDS.slice(0, 4)) {
        const split = rows.filter(row => row[0] >= fold.from && row[0] < fold.to);
        development[fold.name] = digest(split);
        snapshots.push({ path: cachePath(asset, `input-${fold.name}`), rows: split });
      }
    }
    assets[asset] = { fit, fullCanonicalSha256, receiptsSha256, development };
  }
  const manifest = { version: VERSION, assets };
  if (existsSync(MANIFEST) && stable(readJson(MANIFEST)) !== stable(manifest)) throw new Error('Existing manifest differs');
  for (const snapshot of snapshots) save(snapshot.path, snapshot.rows, true);
  return manifest;
}

export function loadDevelopment(asset: Asset, fold: Fold, manifest: AssetManifest): ResearchBar[] {
  if (fold.from < FOLDS[0]!.from || fold.to > DEV_END || !FOLDS.slice(0, 4).some(allowed => stable(fold) === stable(allowed))) {
    throw new Error('Development fold not permitted');
  }
  const rows = readJson<Row[]>(cachePath(asset, `input-${fold.name}`));
  if (digest(rows) !== manifest.development[fold.name]
    || rows.some(row => row[0] < fold.from || row[0] >= fold.to)) throw new Error('Development input digest or range mismatch');
  return grid(rows, fold);
}

export function readAuthorizedFinal(asset: Asset, manifest: AssetManifest): { bars: ResearchBar[]; splitDigest: string } {
  const fold = FOLDS[4]!;
  const rows = readSnapshot(asset, fold.from, fold.to, manifest.receiptsSha256, true);
  return { bars: grid(rows, fold), splitDigest: digest(rows) };
}

export function git(...args: string[]): Buffer {
  return execFileSync('git', ['--no-optional-locks', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
}

export function fingerprints() {
  const select = (directory: string) => readdirSync(directory).filter(name => name.endsWith('.ts'))
    .sort().map(name => join(directory, name));
  const fingerprint = (paths: string[]) => digest(paths.sort().map(path => [path, fileDigest(path)]));
  return {
    engineRevision: git('log', '-1', '--format=%H', '--', 'packages/engine').toString().trim(),
    engineSourceSha256: fingerprint([...select('packages/engine/src'), 'packages/engine/tsconfig.build.json',
      'packages/engine/tsconfig.json', 'packages/engine/package.json', 'packages/engine/package-lock.json']),
    harnessSha256: fingerprint([...select('research/src'), 'research/run.mjs', 'research/freeze.mjs']),
  };
}
