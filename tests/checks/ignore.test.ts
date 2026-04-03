import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { ignoreCheck } from '../../src/checks/ignore.ts';
import { defaultConfig } from '../../src/types.ts';
import type { CheckContext } from '../../src/types.ts';

const IGNORE_FIXTURES = resolve(import.meta.dirname, '../fixtures/ignore-test');

function makeCtx(root: string, hasFilesField = false): CheckContext {
  return {
    packageRoot: root,
    packedFiles: ['index.js'],
    packageJson: {
      name: 'test',
      version: '1.0.0',
      ...(hasFilesField ? { files: ['index.js'] } : {}),
    },
    config: defaultConfig(),
  };
}

describe('ignore coherence check', () => {
  it('detects gaps between .gitignore and .npmignore', async () => {
    const findings = await ignoreCheck.run(makeCtx(IGNORE_FIXTURES));
    const gaps = findings.filter(f => f.ruleId === 'ignore/gap');
    // .env, src/internal/, *.secret should be flagged (in .gitignore but not .npmignore)
    assert.ok(gaps.length >= 3, `Expected at least 3 gaps, got ${gaps.length}`);
  });

  it('flags missing .npmignore when .gitignore exists', async () => {
    // The leaky-package has no .npmignore and no files field
    const leakyRoot = resolve(import.meta.dirname, '../fixtures/leaky-package');
    const findings = await ignoreCheck.run(makeCtx(leakyRoot));
    const missing = findings.find(f => f.ruleId === 'ignore/missing-npmignore');
    assert.ok(missing, 'Should flag missing .npmignore');
    assert.equal(missing.severity, 'medium');
  });

  it('does not flag missing .npmignore when files field exists', async () => {
    const leakyRoot = resolve(import.meta.dirname, '../fixtures/leaky-package');
    const findings = await ignoreCheck.run(makeCtx(leakyRoot, true));
    const missing = findings.find(f => f.ruleId === 'ignore/missing-npmignore');
    assert.ok(!missing, 'Should not flag when files field exists');
  });

  it('excludes dist/ from gap warnings (commonly intentional)', async () => {
    const findings = await ignoreCheck.run(makeCtx(IGNORE_FIXTURES));
    const distGap = findings.find(f => f.file === 'dist');
    assert.ok(!distGap, 'dist/ should be excluded from gap warnings');
  });

  it('returns empty when no ignore files exist', async () => {
    const cleanRoot = resolve(import.meta.dirname, '../fixtures/clean-package');
    const findings = await ignoreCheck.run(makeCtx(cleanRoot, true));
    assert.equal(findings.length, 0);
  });

  it('all findings have medium severity', async () => {
    const findings = await ignoreCheck.run(makeCtx(IGNORE_FIXTURES));
    for (const f of findings) {
      assert.equal(f.severity, 'medium');
    }
  });
});
