import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { parseSize, defaultConfig, severityAtLeast, SEVERITY_ORDER, ALL_CHECKS } from '../src/types.ts';

describe('parseSize', () => {
  it('parses bytes', () => {
    assert.equal(parseSize('100B'), 100);
  });

  it('parses kilobytes', () => {
    assert.equal(parseSize('1KB'), 1024);
  });

  it('parses megabytes', () => {
    assert.equal(parseSize('5MB'), 5 * 1024 * 1024);
  });

  it('parses gigabytes', () => {
    assert.equal(parseSize('1GB'), 1024 ** 3);
  });

  it('parses decimal values', () => {
    assert.equal(parseSize('1.5MB'), Math.round(1.5 * 1024 * 1024));
  });

  it('handles plain numbers', () => {
    assert.equal(parseSize('12345'), 12345);
  });

  it('is case-insensitive', () => {
    assert.equal(parseSize('5mb'), 5 * 1024 * 1024);
    assert.equal(parseSize('5Mb'), 5 * 1024 * 1024);
  });
});

describe('severityAtLeast', () => {
  it('critical >= critical', () => {
    assert.ok(severityAtLeast('critical', 'critical'));
  });

  it('high >= medium', () => {
    assert.ok(severityAtLeast('high', 'medium'));
  });

  it('low < medium', () => {
    assert.ok(!severityAtLeast('low', 'medium'));
  });

  it('medium >= low', () => {
    assert.ok(severityAtLeast('medium', 'low'));
  });

  it('low >= low', () => {
    assert.ok(severityAtLeast('low', 'low'));
  });
});

describe('defaultConfig', () => {
  it('returns all checks', () => {
    const config = defaultConfig();
    assert.deepEqual(config.checks, [...ALL_CHECKS]);
  });

  it('has 5MB file threshold', () => {
    const config = defaultConfig();
    assert.equal(config.thresholds.fileSize, 5 * 1024 * 1024);
  });

  it('has 50MB package threshold', () => {
    const config = defaultConfig();
    assert.equal(config.thresholds.packageSize, 50 * 1024 * 1024);
  });

  it('has low default severity', () => {
    const config = defaultConfig();
    assert.equal(config.thresholds.severity, 'low');
  });

  it('has empty ignore and secret patterns', () => {
    const config = defaultConfig();
    assert.deepEqual(config.ignore, []);
    assert.deepEqual(config.secretPatterns, []);
  });
});

describe('SEVERITY_ORDER', () => {
  it('orders severities correctly', () => {
    assert.ok(SEVERITY_ORDER['critical'] > SEVERITY_ORDER['high']);
    assert.ok(SEVERITY_ORDER['high'] > SEVERITY_ORDER['medium']);
    assert.ok(SEVERITY_ORDER['medium'] > SEVERITY_ORDER['low']);
  });
});

describe('ALL_CHECKS', () => {
  it('contains all 6 check names', () => {
    assert.equal(ALL_CHECKS.length, 6);
    assert.ok(ALL_CHECKS.includes('sourcemaps'));
    assert.ok(ALL_CHECKS.includes('secrets'));
    assert.ok(ALL_CHECKS.includes('debug'));
    assert.ok(ALL_CHECKS.includes('size'));
    assert.ok(ALL_CHECKS.includes('ignore'));
    assert.ok(ALL_CHECKS.includes('internal'));
  });
});
