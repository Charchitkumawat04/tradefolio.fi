import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { digest, stable } from './inputs.ts';
import type { AssetManifest } from './inputs.ts';
import { RULES } from './policy.ts';
import type { Asset } from './policy.ts';

interface LockIdentity {
  asset: Asset; configSha256: string; manifestSha256: string; dataDigests: AssetManifest;
  engineRevision: string; engineSourceSha256: string; harnessSha256: string;
}

export interface Lock extends LockIdentity {
  selectedRule: string | null; validationPassed: boolean; developmentEvidenceSha256: string;
  trainReportSha256: string; validationReportSha256: string;
}

export function validateAuthorization(lock: Lock | null, actual: LockIdentity, artifactState: string, artifactDigest: string) {
  if (!lock) throw new Error('Final refused: missing lock');
  if (!lock.validationPassed || !lock.selectedRule) throw new Error('Final refused: validation did not authorize final');
  const rule = RULES.find(candidate => candidate.id === lock.selectedRule);
  if (!rule || !actual.dataDigests.fit) throw new Error('Final refused: invalid selection or audit verdict');
  for (const field of Object.keys(actual) as (keyof LockIdentity)[]) {
    if (stable(lock[field]) !== stable(actual[field])) throw new Error(`Final refused: lock mismatch (${field})`);
  }
  if (artifactState !== 'PRE_FINAL' || lock.developmentEvidenceSha256 !== artifactDigest) {
    throw new Error('Final refused: overlay digest changed or final already published');
  }
  return { rule, lockDigest: digest(lock) };
}

export function reserveFinal(marker: string, lockDigest: string) {
  mkdirSync(dirname(marker), { recursive: true });
  try {
    writeFileSync(marker, `${lockDigest}\n`, { flag: 'wx' });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') throw new Error('Final refused: lock already consumed');
    throw error;
  }
}
