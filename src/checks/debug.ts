import { basename } from 'node:path';
import type { Check, CheckContext, Finding } from '../types.js';

/** Files that should never be in a published package */
const ENV_FILES = new Set([
  '.env',
  '.env.local',
  '.env.development',
  '.env.production',
  '.env.staging',
  '.env.test',
]);

const JUNK_FILES = new Set([
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini',
]);

const DEBUG_CONFIG_FILES = new Set([
  '.vscode',
  '.idea',
  '.editorconfig',
  '.eslintcache',
  '.stylelintcache',
  'tsconfig.tsbuildinfo',
  '.parcel-cache',
  '.turbo',
  '.next',
  '.nuxt',
]);

const TEST_DIR_PATTERNS = [
  /^__tests__\//,
  /\/__tests__\//,
  /^__mocks__\//,
  /\/__mocks__\//,
  /^test\//,
  /^tests\//,
  /\.test\.[jt]sx?$/,
  /\.spec\.[jt]sx?$/,
  /^__snapshots__\//,
  /\/__snapshots__\//,
  /^fixtures?\//,
  /\/fixtures?\//,
];

export const debugCheck: Check = {
  name: 'debug',
  description: 'Detect debug artifacts, env files, junk files, and test fixtures',

  async run(ctx: CheckContext): Promise<Finding[]> {
    const findings: Finding[] = [];

    for (const file of ctx.packedFiles) {
      const base = basename(file);

      // .env files — high severity
      if (ENV_FILES.has(base) || /^\.env\./.test(base)) {
        findings.push({
          ruleId: 'debug/env-file',
          category: 'Debug Artifacts',
          severity: 'high',
          file,
          message: 'Environment file included in package — likely contains secrets or config',
        });
        continue;
      }

      // OS junk files
      if (JUNK_FILES.has(base)) {
        findings.push({
          ruleId: 'debug/junk-file',
          category: 'Debug Artifacts',
          severity: 'medium',
          file,
          message: `OS-generated junk file (${base}) included in package`,
        });
        continue;
      }

      // IDE/debug config
      if (DEBUG_CONFIG_FILES.has(base)) {
        findings.push({
          ruleId: 'debug/config-file',
          category: 'Debug Artifacts',
          severity: 'medium',
          file,
          message: `Development config/cache file (${base}) included in package`,
        });
        continue;
      }

      // node_modules somehow packed
      if (file.startsWith('node_modules/') || file.includes('/node_modules/')) {
        findings.push({
          ruleId: 'debug/node-modules',
          category: 'Debug Artifacts',
          severity: 'high',
          file,
          message: 'node_modules directory included in package',
        });
        continue;
      }

      // Test files/directories
      for (const pat of TEST_DIR_PATTERNS) {
        if (pat.test(file)) {
          findings.push({
            ruleId: 'debug/test-file',
            category: 'Debug Artifacts',
            severity: 'medium',
            file,
            message: 'Test file or fixture included in package',
          });
          break;
        }
      }
    }

    return findings;
  },
};
