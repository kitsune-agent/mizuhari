import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { sourcemapsCheck } from '../../src/checks/sourcemaps.ts';
import { defaultConfig } from '../../src/types.ts';
import type { CheckContext } from '../../src/types.ts';

const FIXTURES = resolve(import.meta.dirname, '../fixtures/leaky-package');

function makeCtx(files: string[], root = FIXTURES): CheckContext {
  return {
    packageRoot: root,
    packedFiles: files,
    packageJson: { name: 'test', version: '1.0.0' },
    config: defaultConfig(),
  };
}

describe('sourcemaps check', () => {
  it('detects .map files', async () => {
    const findings = await sourcemapsCheck.run(makeCtx(['dist/index.js.map']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'sourcemaps/file');
    assert.equal(findings[0].severity, 'high');
  });

  it('detects sourceMappingURL comment in JS', async () => {
    const findings = await sourcemapsCheck.run(makeCtx(['dist/index.js']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'sourcemaps/url');
    assert.equal(findings[0].severity, 'medium');
  });

  it('detects inline base64 source maps', async () => {
    const findings = await sourcemapsCheck.run(makeCtx(['dist/inline.js']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'sourcemaps/inline');
    assert.equal(findings[0].severity, 'high');
  });

  it('detects sourceMappingURL in CSS', async () => {
    const findings = await sourcemapsCheck.run(makeCtx(['dist/style.css']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'sourcemaps/url');
  });

  it('returns empty for clean files', async () => {
    const cleanRoot = resolve(import.meta.dirname, '../fixtures/clean-package');
    const findings = await sourcemapsCheck.run(makeCtx([], cleanRoot));
    assert.equal(findings.length, 0);
  });

  it('ignores non-JS/CSS files', async () => {
    const findings = await sourcemapsCheck.run(makeCtx(['README.md']));
    assert.equal(findings.length, 0);
  });

  it('reports correct line numbers', async () => {
    const findings = await sourcemapsCheck.run(makeCtx(['dist/index.js']));
    assert.ok(findings[0].line);
    assert.equal(findings[0].line, 2); // sourceMappingURL is on line 2
  });

  it('detects multiple issues in same scan', async () => {
    const findings = await sourcemapsCheck.run(
      makeCtx(['dist/index.js.map', 'dist/index.js', 'dist/inline.js', 'dist/style.css'])
    );
    assert.ok(findings.length >= 4);
  });
});
