import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { debugCheck } from '../../src/checks/debug.ts';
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

describe('debug artifacts check', () => {
  it('detects .env files', async () => {
    const findings = await debugCheck.run(makeCtx(['.env']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/env-file');
    assert.equal(findings[0].severity, 'high');
  });

  it('detects .env.production', async () => {
    const findings = await debugCheck.run(makeCtx(['.env.production']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/env-file');
  });

  it('detects .env.local', async () => {
    const findings = await debugCheck.run(makeCtx(['.env.local']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/env-file');
  });

  it('detects .env.staging', async () => {
    const findings = await debugCheck.run(makeCtx(['.env.staging']));
    assert.equal(findings.length, 1);
  });

  it('detects .DS_Store', async () => {
    const findings = await debugCheck.run(makeCtx(['.DS_Store']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/junk-file');
    assert.equal(findings[0].severity, 'medium');
  });

  it('detects Thumbs.db', async () => {
    const findings = await debugCheck.run(makeCtx(['Thumbs.db']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/junk-file');
  });

  it('detects test directories', async () => {
    const findings = await debugCheck.run(makeCtx(['__tests__/foo.test.js']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/test-file');
  });

  it('detects test files by extension', async () => {
    const findings = await debugCheck.run(makeCtx(['utils.test.js']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/test-file');
  });

  it('detects spec files', async () => {
    const findings = await debugCheck.run(makeCtx(['utils.spec.ts']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/test-file');
  });

  it('detects node_modules in packed files', async () => {
    const findings = await debugCheck.run(makeCtx(['node_modules/foo/index.js']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/node-modules');
    assert.equal(findings[0].severity, 'high');
  });

  it('detects IDE config files', async () => {
    const findings = await debugCheck.run(makeCtx(['.vscode']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/config-file');
  });

  it('detects __mocks__ directories', async () => {
    const findings = await debugCheck.run(makeCtx(['__mocks__/db.js']));
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, 'debug/test-file');
  });

  it('returns empty for normal dist files', async () => {
    const findings = await debugCheck.run(makeCtx(['dist/index.js', 'dist/utils.js']));
    assert.equal(findings.length, 0);
  });

  it('detects multiple issues', async () => {
    const findings = await debugCheck.run(
      makeCtx(['.env', '.env.production', '.DS_Store', '__tests__/a.js'])
    );
    assert.ok(findings.length >= 4);
  });

  it('detects fixture directories', async () => {
    const findings = await debugCheck.run(makeCtx(['fixtures/data.json']));
    assert.equal(findings.length, 1);
  });

  it('detects snapshot directories', async () => {
    const findings = await debugCheck.run(makeCtx(['__snapshots__/comp.snap']));
    assert.equal(findings.length, 1);
  });
});
