import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolve, join } from 'node:path';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { sizeCheck } from '../../src/checks/size.ts';
import { defaultConfig } from '../../src/types.ts';
import type { CheckContext } from '../../src/types.ts';

const TMP_DIR = resolve(import.meta.dirname, '../fixtures/size-test');

function makeCtx(files: string[], thresholds?: { fileSize?: number; packageSize?: number }): CheckContext {
  const config = defaultConfig();
  if (thresholds?.fileSize) config.thresholds.fileSize = thresholds.fileSize;
  if (thresholds?.packageSize) config.thresholds.packageSize = thresholds.packageSize;
  return {
    packageRoot: TMP_DIR,
    packedFiles: files,
    packageJson: { name: 'size-test', version: '1.0.0' },
    config,
  };
}

describe('size check', () => {
  // Create test files of known sizes
  it('flags large files over threshold', async () => {
    // Create a file larger than 100 bytes
    const testFile = 'large.js';
    writeFileSync(join(TMP_DIR, testFile), 'x'.repeat(200));

    const findings = await sizeCheck.run(makeCtx([testFile], { fileSize: 100 }));
    const largeFile = findings.find(f => f.ruleId === 'size/large-file');
    assert.ok(largeFile, 'Should flag large file');
    assert.equal(largeFile.severity, 'high');

    rmSync(join(TMP_DIR, testFile));
  });

  it('flags total package size over threshold', async () => {
    const files = ['a.js', 'b.js'];
    for (const f of files) {
      writeFileSync(join(TMP_DIR, f), 'y'.repeat(100));
    }

    const findings = await sizeCheck.run(makeCtx(files, { packageSize: 150 }));
    const largePkg = findings.find(f => f.ruleId === 'size/large-package');
    assert.ok(largePkg, 'Should flag large package');

    for (const f of files) rmSync(join(TMP_DIR, f));
  });

  it('passes for files under threshold', async () => {
    const testFile = 'small.js';
    writeFileSync(join(TMP_DIR, testFile), 'x'.repeat(10));

    const findings = await sizeCheck.run(makeCtx([testFile], { fileSize: 1000 }));
    assert.equal(findings.filter(f => f.ruleId === 'size/large-file').length, 0);

    rmSync(join(TMP_DIR, testFile));
  });

  it('uses default thresholds (5MB file, 50MB package)', async () => {
    const testFile = 'tiny.js';
    writeFileSync(join(TMP_DIR, testFile), 'z');

    const findings = await sizeCheck.run(makeCtx([testFile]));
    assert.equal(findings.length, 0, 'Tiny file should not trigger default thresholds');

    rmSync(join(TMP_DIR, testFile));
  });

  it('handles missing files gracefully', async () => {
    const findings = await sizeCheck.run(makeCtx(['nonexistent.js']));
    assert.equal(findings.length, 0);
  });

  it('includes human-readable size in message', async () => {
    const testFile = 'medium.js';
    writeFileSync(join(TMP_DIR, testFile), 'x'.repeat(2000));

    const findings = await sizeCheck.run(makeCtx([testFile], { fileSize: 1000 }));
    assert.ok(findings[0].message.includes('KB') || findings[0].message.includes('B'));

    rmSync(join(TMP_DIR, testFile));
  });
});
