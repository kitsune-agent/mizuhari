import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { simulatePack } from '../src/packer.ts';

describe('packer (npm pack simulation)', () => {
  it('reads package.json and returns files', () => {
    const root = resolve(import.meta.dirname, 'fixtures/leaky-package');
    const result = simulatePack(root);
    assert.ok(result.files.length > 0, 'Should find files');
    assert.equal(result.packageJson.name, 'leaky-package');
    assert.equal(result.packageJson.version, '2.0.0');
  });

  it('respects files field in package.json', () => {
    const root = resolve(import.meta.dirname, 'fixtures/files-field-test');
    const result = simulatePack(root);
    // Should include dist/ contents and always-included files (package.json)
    const hasDist = result.files.some(f => f.startsWith('dist/'));
    assert.ok(hasDist, 'Should include dist/ directory');
    // secret.env should NOT be included (not in files field)
    const hasSecret = result.files.some(f => f === 'secret.env');
    assert.ok(!hasSecret, 'Should not include files outside files field');
  });

  it('always includes package.json', () => {
    const root = resolve(import.meta.dirname, 'fixtures/files-field-test');
    const result = simulatePack(root);
    assert.ok(result.files.includes('package.json'), 'Should always include package.json');
  });

  it('throws for missing package.json', () => {
    const root = resolve(import.meta.dirname, 'fixtures/no-package');
    assert.throws(() => simulatePack(root), /No package\.json found/);
  });

  it('uses .gitignore fallback when no .npmignore', () => {
    const root = resolve(import.meta.dirname, 'fixtures/leaky-package');
    const result = simulatePack(root);
    // Without .npmignore and without files field, everything is included
    // (leaky-package has no .gitignore or .npmignore)
    assert.ok(result.files.length > 0);
  });

  it('respects .npmignore over .gitignore', () => {
    const root = resolve(import.meta.dirname, 'fixtures/ignore-test');
    const result = simulatePack(root);
    // .npmignore only excludes node_modules/ and coverage/
    // Other .gitignore entries should still be packed
    assert.ok(result.files.includes('index.js'));
  });

  it('sorts files alphabetically', () => {
    const root = resolve(import.meta.dirname, 'fixtures/leaky-package');
    const result = simulatePack(root);
    const sorted = [...result.files].sort();
    assert.deepEqual(result.files, sorted);
  });

  it('returns absolute root path', () => {
    const root = resolve(import.meta.dirname, 'fixtures/leaky-package');
    const result = simulatePack(root);
    assert.ok(result.root.startsWith('/'), 'Root should be absolute');
  });
});
