import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { ASSETS } from './src/policy.ts';

try {
  const { values: { asset, stage, config } } = parseArgs({ options: {
    asset: { type: 'string' }, stage: { type: 'string' }, config: { type: 'string' },
  } });
  if (!ASSETS.includes(asset) || !['train', 'validation', 'final'].includes(stage) || !config) {
    throw new Error('Usage: node research/run.mjs --asset SOL|BTC|ETH --stage train|validation|final --config research/config/<asset>.json');
  }
  execFileSync('npm', ['--prefix', 'packages/engine', 'run', 'build'], { stdio: 'inherit' });
  const { run } = await import('./src/stages.ts');
  run(stage, asset, config);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
