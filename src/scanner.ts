/**
 * Scanner orchestrator.
 *
 * Loads the appropriate check modules, runs them against the packed files,
 * and collects findings. Applies user config for filtering and ignore patterns.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { simulatePack, listTgzContents } from './packer.js';
import { sourcemapsCheck } from './checks/sourcemaps.js';
import { secretsCheck } from './checks/secrets.js';
import { debugCheck } from './checks/debug.js';
import { sizeCheck } from './checks/size.js';
import { ignoreCheck } from './checks/ignore.js';
import { internalCheck } from './checks/internal.js';
import type { Check, CheckContext, Finding, MizuhariConfig, CliOptions, PackageJson } from './types.js';
import { defaultConfig, parseSize, severityAtLeast } from './types.js';

const ALL_CHECK_MODULES: Record<string, Check> = {
  sourcemaps: sourcemapsCheck,
  secrets: secretsCheck,
  debug: debugCheck,
  size: sizeCheck,
  ignore: ignoreCheck,
  internal: internalCheck,
};

export interface ScanResult {
  findings: Finding[];
  packageName: string;
  packageVersion: string;
  fileCount: number;
  packedFiles: string[];
  packageRoot: string;
}

export async function scan(options: CliOptions): Promise<ScanResult> {
  const target = resolve(options.target);
  const isTgz = target.endsWith('.tgz') || target.endsWith('.tar.gz');

  let packedFiles: string[];
  let packageRoot: string;
  let packageJson: PackageJson;

  if (isTgz) {
    const result = await listTgzContents(target);
    packedFiles = result.files;
    packageRoot = result.root;
    packageJson = result.packageJson;
  } else {
    const result = simulatePack(target);
    packedFiles = result.files;
    packageRoot = result.root;
    packageJson = result.packageJson;
  }

  // Load config from .mizuharirc.json if present
  const config = loadConfig(packageRoot, options);

  // Apply ignore patterns from config and CLI
  const allIgnores = [...config.ignore, ...options.ignore];
  if (allIgnores.length > 0) {
    packedFiles = packedFiles.filter(f => !matchesAnyPattern(f, allIgnores));
  }

  // Select checks to run
  const checksToRun = (options.checks.length > 0 ? options.checks : config.checks)
    .filter(name => ALL_CHECK_MODULES[name])
    .map(name => ALL_CHECK_MODULES[name]);

  const ctx: CheckContext = {
    packageRoot,
    packedFiles,
    packageJson,
    config,
  };

  // Run all checks
  const allFindings: Finding[] = [];
  for (const check of checksToRun) {
    const findings = await check.run(ctx);
    allFindings.push(...findings);
  }

  // Filter by minimum severity
  const minSeverity = options.minSeverity || config.thresholds.severity;
  const filtered = allFindings.filter(f => severityAtLeast(f.severity, minSeverity));

  // Sort: critical first, then high, medium, low
  filtered.sort((a, b) => {
    const order = { critical: 0, high: 1, medium: 2, low: 3 };
    return order[a.severity] - order[b.severity];
  });

  return {
    findings: filtered,
    packageName: packageJson.name ?? '(unknown)',
    packageVersion: packageJson.version ?? '0.0.0',
    fileCount: packedFiles.length,
    packedFiles,
    packageRoot,
  };
}

function loadConfig(packageRoot: string, options: CliOptions): MizuhariConfig {
  const config = defaultConfig();

  const configPath = join(packageRoot, '.mizuharirc.json');
  if (existsSync(configPath)) {
    try {
      const userConfig = JSON.parse(readFileSync(configPath, 'utf-8'));

      if (Array.isArray(userConfig.checks)) config.checks = userConfig.checks;
      if (Array.isArray(userConfig.ignore)) config.ignore = userConfig.ignore;
      if (userConfig.thresholds) {
        if (userConfig.thresholds.fileSize) {
          config.thresholds.fileSize = parseSize(String(userConfig.thresholds.fileSize));
        }
        if (userConfig.thresholds.packageSize) {
          config.thresholds.packageSize = parseSize(String(userConfig.thresholds.packageSize));
        }
        if (userConfig.thresholds.severity) {
          config.thresholds.severity = userConfig.thresholds.severity;
        }
      }
      if (Array.isArray(userConfig.secretPatterns)) {
        config.secretPatterns = userConfig.secretPatterns;
      }
    } catch {
      // Assumption: malformed config is user error; we proceed with defaults
      // and let them figure it out. Could warn, but keeping output clean.
    }
  }

  return config;
}

function matchesAnyPattern(filePath: string, patterns: string[]): boolean {
  for (const pattern of patterns) {
    const p = pattern.replace(/^\.\//, '').replace(/\/$/, '');

    // Direct match
    if (filePath === p) return true;
    if (filePath.startsWith(p + '/')) return true;

    // Simple glob
    if (p.includes('*')) {
      let regex = p
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*/g, '{{GLOBSTAR}}')
        .replace(/\*/g, '[^/]*')
        .replace(/\{\{GLOBSTAR\}\}/g, '.*');
      try {
        if (new RegExp('^' + regex + '$').test(filePath)) return true;
      } catch {
        // Invalid pattern, skip
      }
    }
  }
  return false;
}
