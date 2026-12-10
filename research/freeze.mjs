import { existsSync } from 'node:fs';
import { freezeDevelopment, lockPath, MANIFEST, save } from './src/inputs.ts';
import { ASSETS } from './src/policy.ts';

if (ASSETS.some(asset => existsSync(lockPath(asset)))) throw new Error('Freeze must precede any evaluation lock');
const manifest = freezeDevelopment();
save(MANIFEST, manifest);
console.log('Froze train and validation inputs and digests; no sealed OHLC read');
