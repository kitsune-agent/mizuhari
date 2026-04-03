import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const CLI = resolve(import.meta.dirname, '../../dist/index.js');
const FIXTURES = resolve(import.meta.dirname, '../fixtures');

function run(args: string[]): { stdout: string; exitCode: number } {
  try {
    const stdout = execFileSync('node', [CLI, ...args], {
      encoding: 'utf-8',
      timeout: 10_000,
    });
    return { stdout, exitCode: 0 };
  } catch (err: any) {
    return { stdout: err.stdout ?? '', exitCode: err.status ?? 1 };
  }
}

describe('CLI integration', () => {
  it('shows help with --help', () => {
    const { stdout, exitCode } = run(['--help']);
    assert.equal(exitCode, 0);
    assert.ok(stdout.includes('mizuhari'));
    assert.ok(stdout.includes('USAGE'));
  });

  it('shows version with --version', () => {
    const { stdout, exitCode } = run(['--version']);
    assert.equal(exitCode, 0);
    assert.ok(stdout.includes('1.0.0'));
  });

  it('scans a directory', () => {
    const { stdout, exitCode } = run([`${FIXTURES}/clean-package`]);
    assert.equal(exitCode, 0);
    assert.ok(stdout.includes('clean-package'));
  });

  it('outputs JSON format', () => {
    const { stdout } = run([`${FIXTURES}/clean-package`, '--format', 'json']);
    const parsed = JSON.parse(stdout);
    assert.ok(parsed.package);
    assert.ok(Array.isArray(parsed.findings));
  });

  it('outputs SARIF format', () => {
    const { stdout } = run([`${FIXTURES}/clean-package`, '--format', 'sarif']);
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.version, '2.1.0');
  });

  it('lists packed files with --list', () => {
    const { stdout, exitCode } = run([`${FIXTURES}/leaky-package`, '--list']);
    assert.equal(exitCode, 0);
    assert.ok(stdout.includes('Files that would be packed'));
  });

  it('CI mode exits 0 for clean package', () => {
    const { exitCode } = run([`${FIXTURES}/clean-package`, '--ci', '--min-severity', 'high']);
    assert.equal(exitCode, 0);
  });

  it('CI mode exits 1 for leaky package', () => {
    const { exitCode } = run([`${FIXTURES}/leaky-package`, '--ci', '--min-severity', 'high']);
    assert.equal(exitCode, 1);
  });

  it('filters by check name', () => {
    const { stdout } = run([`${FIXTURES}/leaky-package`, '--format', 'json', '--check', 'sourcemaps']);
    const parsed = JSON.parse(stdout);
    for (const f of parsed.findings) {
      assert.ok(f.ruleId.startsWith('sourcemaps/'));
    }
  });

  it('filters by minimum severity', () => {
    const { stdout } = run([`${FIXTURES}/leaky-package`, '--format', 'json', '--min-severity', 'critical']);
    const parsed = JSON.parse(stdout);
    for (const f of parsed.findings) {
      assert.equal(f.severity, 'critical');
    }
  });

  it('applies ignore patterns', () => {
    const { stdout } = run([
      `${FIXTURES}/leaky-package`, '--format', 'json',
      '--ignore', 'src/**', '--ignore', 'dist/**',
    ]);
    const parsed = JSON.parse(stdout);
    for (const f of parsed.findings) {
      assert.ok(!f.file.startsWith('src/'), `Should ignore src/ files`);
      assert.ok(!f.file.startsWith('dist/'), `Should ignore dist/ files`);
    }
  });

  it('exits with error for nonexistent target', () => {
    const { exitCode } = run(['/nonexistent/path']);
    assert.notEqual(exitCode, 0);
  });

  it('exits with error for unknown option', () => {
    const { exitCode } = run(['--unknown-flag']);
    assert.notEqual(exitCode, 0);
  });
});
