import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { internalCheck } from '../../src/checks/internal.ts';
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

describe('internal leak check', () => {
  it('detects TODO comments', async () => {
    const findings = await internalCheck.run(makeCtx(['src/config.js']));
    const todos = findings.filter(f => f.ruleId === 'internal/todo');
    assert.ok(todos.length >= 1, 'Should detect TODO');
    assert.equal(todos[0].severity, 'low');
  });

  it('detects FIXME comments', async () => {
    const findings = await internalCheck.run(makeCtx(['src/config.js']));
    const fixmes = findings.filter(f => f.ruleId === 'internal/todo' && f.message.includes('FIXME'));
    assert.ok(fixmes.length >= 1, 'Should detect FIXME');
  });

  it('detects XXX comments', async () => {
    const findings = await internalCheck.run(makeCtx(['src/config.js']));
    const xxx = findings.filter(f => f.ruleId === 'internal/todo' && f.message.includes('XXX'));
    assert.ok(xxx.length >= 1, 'Should detect XXX');
  });

  it('detects console.log statements', async () => {
    const findings = await internalCheck.run(makeCtx(['src/config.js']));
    const logs = findings.filter(f => f.ruleId === 'internal/console');
    assert.ok(logs.length >= 1, 'Should detect console.log');
  });

  it('detects console.debug statements', async () => {
    const findings = await internalCheck.run(makeCtx(['src/config.js']));
    const debugs = findings.filter(f => f.ruleId === 'internal/console');
    assert.ok(debugs.length >= 1, 'Should detect console.debug');
  });

  it('detects localhost URLs', async () => {
    const findings = await internalCheck.run(makeCtx(['src/config.js']));
    const urls = findings.filter(f => f.ruleId === 'internal/url' && f.message.includes('localhost'));
    assert.ok(urls.length >= 1, 'Should detect localhost URL');
    assert.equal(urls[0].severity, 'medium');
  });

  it('detects staging URLs', async () => {
    const findings = await internalCheck.run(makeCtx(['src/config.js']));
    const urls = findings.filter(f => f.ruleId === 'internal/url' && f.message.includes('staging'));
    assert.ok(urls.length >= 1, 'Should detect staging URL');
  });

  it('ignores non-code files', async () => {
    const findings = await internalCheck.run(makeCtx(['README.md', 'data.json']));
    assert.equal(findings.length, 0);
  });

  it('provides snippets', async () => {
    const findings = await internalCheck.run(makeCtx(['src/config.js']));
    const withSnippet = findings.filter(f => f.snippet);
    assert.ok(withSnippet.length > 0, 'Should provide snippets');
  });

  it('reports correct line numbers', async () => {
    const findings = await internalCheck.run(makeCtx(['src/config.js']));
    for (const f of findings) {
      assert.ok(f.line && f.line > 0, `Finding ${f.ruleId} should have a line number`);
    }
  });
});
