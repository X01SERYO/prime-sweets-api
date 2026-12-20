import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const RETAIL_SALES_IMPORT = ['@/contexts/', 'retail-sales'].join('');

function sourceFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...sourceFiles(full));
      continue;
    }
    if (full.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files;
}

test('source files do not import the removed retail-sales context', () => {
  const root = path.resolve(process.cwd(), 'src');
  const hits = sourceFiles(root).filter((file) => readFileSync(file, 'utf8').includes(RETAIL_SALES_IMPORT));
  assert.deepEqual(hits, []);
});
