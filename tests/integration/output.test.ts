import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { formatTerminal } from '../../src/output/terminal.ts';
import { formatJson } from '../../src/output/json.ts';
import { formatSarif } from '../../src/output/sarif.ts';
import type { ScanResult } from '../../src/scanner.ts';

const MOCK_RESULT: ScanResult = {
  findings: [
    {
      ruleId: 'secrets/aws-key',
      category: 'Secrets',
      severity: 'critical',
      file: 'src/config.js',
      line: 5,
      message: 'AWS access key found: AKIA...XXXX',
      snippet: 'AKIA...XXXX',
    },
    {
      ruleId: 'sourcemaps/file',
      category: 'Source Maps',
      severity: 'high',
      file: 'dist/index.js.map',
      message: 'Source map file — exposes original source',
    },
    {
      ruleId: 'ignore/gap',
      category: 'Ignore Coherence',
      severity: 'medium',
      file: '.env',
      message: 'In .gitignore but not .npmignore',
    },
    {
      ruleId: 'internal/todo',
      category: 'Internal Leaks',
      severity: 'low',
      file: 'src/utils.js',
      line: 42,
      message: 'TODO comment in production code',
      snippet: '// TODO: fix this later',
    },
  ],
  packageName: 'test-pkg',
  packageVersion: '1.0.0',
  fileCount: 10,
  packedFiles: [],
  packageRoot: '/tmp/test',
};

const EMPTY_RESULT: ScanResult = {
  findings: [],
  packageName: 'clean-pkg',
  packageVersion: '1.0.0',
  fileCount: 5,
  packedFiles: [],
  packageRoot: '/tmp/clean',
};

describe('terminal output', () => {
  it('includes package name', () => {
    const output = formatTerminal(MOCK_RESULT);
    assert.ok(output.includes('test-pkg'));
  });

  it('includes severity labels', () => {
    const output = formatTerminal(MOCK_RESULT);
    assert.ok(output.includes('CRITICAL'));
    assert.ok(output.includes('HIGH'));
    assert.ok(output.includes('MEDIUM'));
    assert.ok(output.includes('LOW'));
  });

  it('includes rule IDs', () => {
    const output = formatTerminal(MOCK_RESULT);
    assert.ok(output.includes('secrets/aws-key'));
    assert.ok(output.includes('sourcemaps/file'));
  });

  it('includes DO NOT PUBLISH warning for critical findings', () => {
    const output = formatTerminal(MOCK_RESULT);
    assert.ok(output.includes('DO NOT PUBLISH'));
  });

  it('shows safe to publish for clean results', () => {
    const output = formatTerminal(EMPTY_RESULT);
    assert.ok(output.includes('No issues found'));
  });

  it('includes summary counts', () => {
    const output = formatTerminal(MOCK_RESULT);
    assert.ok(output.includes('1 critical'));
    assert.ok(output.includes('1 high'));
    assert.ok(output.includes('1 medium'));
    assert.ok(output.includes('1 low'));
  });

  it('shows file locations', () => {
    const output = formatTerminal(MOCK_RESULT);
    assert.ok(output.includes('src/config.js:5'));
    assert.ok(output.includes('dist/index.js.map'));
  });
});

describe('JSON output', () => {
  it('produces valid JSON', () => {
    const output = formatJson(MOCK_RESULT);
    const parsed = JSON.parse(output);
    assert.ok(parsed);
  });

  it('includes package info', () => {
    const parsed = JSON.parse(formatJson(MOCK_RESULT));
    assert.equal(parsed.package.name, 'test-pkg');
    assert.equal(parsed.package.version, '1.0.0');
  });

  it('includes all findings', () => {
    const parsed = JSON.parse(formatJson(MOCK_RESULT));
    assert.equal(parsed.findings.length, 4);
  });

  it('includes summary counts', () => {
    const parsed = JSON.parse(formatJson(MOCK_RESULT));
    assert.equal(parsed.summary.critical, 1);
    assert.equal(parsed.summary.high, 1);
    assert.equal(parsed.summary.medium, 1);
    assert.equal(parsed.summary.low, 1);
    assert.equal(parsed.summary.total, 4);
  });

  it('nullifies missing fields', () => {
    const parsed = JSON.parse(formatJson(MOCK_RESULT));
    // The high-severity finding has no line number
    const sourcemap = parsed.findings.find((f: any) => f.ruleId === 'sourcemaps/file');
    assert.equal(sourcemap.line, null);
    assert.equal(sourcemap.snippet, null);
  });
});

describe('SARIF output', () => {
  it('produces valid SARIF 2.1.0', () => {
    const output = formatSarif(MOCK_RESULT);
    const parsed = JSON.parse(output);
    assert.equal(parsed.version, '2.1.0');
    assert.ok(parsed.$schema);
  });

  it('includes tool info', () => {
    const parsed = JSON.parse(formatSarif(MOCK_RESULT));
    assert.equal(parsed.runs[0].tool.driver.name, 'mizuhari');
    assert.equal(parsed.runs[0].tool.driver.version, '1.0.0');
  });

  it('maps findings to results', () => {
    const parsed = JSON.parse(formatSarif(MOCK_RESULT));
    assert.equal(parsed.runs[0].results.length, 4);
  });

  it('maps severity to SARIF levels', () => {
    const parsed = JSON.parse(formatSarif(MOCK_RESULT));
    const results = parsed.runs[0].results;
    const critical = results.find((r: any) => r.ruleId === 'secrets/aws-key');
    assert.equal(critical.level, 'error');
    const low = results.find((r: any) => r.ruleId === 'internal/todo');
    assert.equal(low.level, 'note');
  });

  it('includes artifact locations', () => {
    const parsed = JSON.parse(formatSarif(MOCK_RESULT));
    const result = parsed.runs[0].results[0];
    assert.equal(result.locations[0].physicalLocation.artifactLocation.uri, 'src/config.js');
  });

  it('includes rules', () => {
    const parsed = JSON.parse(formatSarif(MOCK_RESULT));
    const rules = parsed.runs[0].tool.driver.rules;
    assert.ok(rules.length > 0);
    assert.ok(rules.some((r: any) => r.id === 'secrets/aws-key'));
  });

  it('includes line numbers in region', () => {
    const parsed = JSON.parse(formatSarif(MOCK_RESULT));
    const result = parsed.runs[0].results[0];
    assert.equal(result.locations[0].physicalLocation.region.startLine, 5);
  });
});
