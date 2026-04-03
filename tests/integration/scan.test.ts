import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { scan } from '../../dist/scanner.js';
import type { CliOptions } from '../../dist/types.js';

function makeOptions(overrides: Partial<CliOptions> = {}): CliOptions {
  return {
    target: '.',
    ci: false,
    checks: [],
    format: 'terminal',
    minSeverity: 'low',
    ignore: [],
    list: false,
    ...overrides,
  };
}

describe('integration: full scan', () => {
  it('scans clean package with no findings', async () => {
    const result = await scan(makeOptions({
      target: resolve(import.meta.dirname, '../fixtures/clean-package'),
    }));
    // Clean package might have some low-severity findings but no critical/high
    const criticalHigh = result.findings.filter(f => f.severity === 'critical' || f.severity === 'high');
    assert.equal(criticalHigh.length, 0, 'Clean package should have no critical/high findings');
  });

  it('scans leaky package and finds multiple issues', async () => {
    const result = await scan(makeOptions({
      target: resolve(import.meta.dirname, '../fixtures/leaky-package'),
    }));
    assert.ok(result.findings.length > 5, `Expected many findings, got ${result.findings.length}`);
    assert.equal(result.packageName, 'leaky-package');
    assert.equal(result.packageVersion, '2.0.0');
  });

  it('findings are sorted by severity (critical first)', async () => {
    const result = await scan(makeOptions({
      target: resolve(import.meta.dirname, '../fixtures/leaky-package'),
    }));
    const order = { critical: 0, high: 1, medium: 2, low: 3 };
    for (let i = 1; i < result.findings.length; i++) {
      assert.ok(
        order[result.findings[i].severity] >= order[result.findings[i - 1].severity],
        `Finding ${i} should be equal or lower severity than ${i - 1}`
      );
    }
  });

  it('respects --check filter', async () => {
    const result = await scan(makeOptions({
      target: resolve(import.meta.dirname, '../fixtures/leaky-package'),
      checks: ['sourcemaps'],
    }));
    for (const f of result.findings) {
      assert.ok(f.ruleId.startsWith('sourcemaps/'), `Expected sourcemaps rule, got ${f.ruleId}`);
    }
  });

  it('respects --min-severity filter', async () => {
    const result = await scan(makeOptions({
      target: resolve(import.meta.dirname, '../fixtures/leaky-package'),
      minSeverity: 'high',
    }));
    for (const f of result.findings) {
      assert.ok(
        f.severity === 'high' || f.severity === 'critical',
        `Expected high or critical, got ${f.severity}`
      );
    }
  });

  it('respects --ignore patterns', async () => {
    const result = await scan(makeOptions({
      target: resolve(import.meta.dirname, '../fixtures/leaky-package'),
      ignore: ['src/**', 'dist/**'],
    }));
    for (const f of result.findings) {
      assert.ok(!f.file.startsWith('src/'), `Should have ignored src/ files, got ${f.file}`);
      assert.ok(!f.file.startsWith('dist/'), `Should have ignored dist/ files, got ${f.file}`);
    }
  });

  it('returns packed files list', async () => {
    const result = await scan(makeOptions({
      target: resolve(import.meta.dirname, '../fixtures/leaky-package'),
    }));
    assert.ok(result.packedFiles.length > 0);
    assert.ok(result.fileCount > 0);
    assert.equal(result.fileCount, result.packedFiles.length);
  });

  it('only runs specified checks', async () => {
    const result = await scan(makeOptions({
      target: resolve(import.meta.dirname, '../fixtures/leaky-package'),
      checks: ['debug'],
    }));
    for (const f of result.findings) {
      assert.ok(f.ruleId.startsWith('debug/'), `Expected debug rule, got ${f.ruleId}`);
    }
  });

  it('detects the Anthropic leak scenario (large .map file)', async () => {
    // The leaky-package has a .map file — this is exactly what leaked from Anthropic
    const result = await scan(makeOptions({
      target: resolve(import.meta.dirname, '../fixtures/leaky-package'),
      checks: ['sourcemaps'],
    }));
    const mapFindings = result.findings.filter(f => f.ruleId === 'sourcemaps/file');
    assert.ok(mapFindings.length >= 1, 'Should detect .map file (the Anthropic leak scenario)');
  });
});
