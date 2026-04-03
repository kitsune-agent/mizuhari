/**
 * Core type definitions for mizuhari.
 *
 * Every check module implements the Check interface and returns Finding[].
 * The scanner orchestrates checks; formatters render findings.
 */

export type Severity = 'critical' | 'high' | 'medium' | 'low';

export interface Finding {
  /** e.g. "secrets/api-key", "sourcemaps/file" */
  ruleId: string;
  /** Human-readable category label */
  category: string;
  severity: Severity;
  /** File path relative to package root */
  file: string;
  /** 1-based line number, if applicable */
  line?: number;
  /** 1-based column, if applicable */
  column?: number;
  /** Human-readable description of the finding */
  message: string;
  /** Optional snippet of the offending content (redacted as needed) */
  snippet?: string;
}

export interface CheckContext {
  /** Absolute path to the package root */
  packageRoot: string;
  /** Files that would be included in the npm pack (relative paths) */
  packedFiles: string[];
  /** Parsed package.json */
  packageJson: PackageJson;
  /** User config */
  config: MizuhariConfig;
}

export interface Check {
  name: string;
  description: string;
  run(ctx: CheckContext): Promise<Finding[]>;
}

export interface PackageJson {
  name?: string;
  version?: string;
  files?: string[];
  main?: string;
  bin?: string | Record<string, string>;
  [key: string]: unknown;
}

export interface MizuhariConfig {
  checks: string[];
  ignore: string[];
  thresholds: {
    /** In bytes */
    fileSize: number;
    /** In bytes */
    packageSize: number;
    severity: Severity;
  };
  secretPatterns: CustomSecretPattern[];
}

export interface CustomSecretPattern {
  name: string;
  pattern: string;
  severity: Severity;
}

export type OutputFormat = 'terminal' | 'json' | 'sarif';

export interface CliOptions {
  /** Target path (directory or .tgz) */
  target: string;
  /** CI mode — exit 1 on findings at or above threshold */
  ci: boolean;
  /** Which checks to run */
  checks: string[];
  /** Output format */
  format: OutputFormat;
  /** Minimum severity to report */
  minSeverity: Severity;
  /** Glob patterns to ignore */
  ignore: string[];
  /** Just list what would be packed */
  list: boolean;
}

/** Severity ordering for comparisons */
export const SEVERITY_ORDER: Record<Severity, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export const ALL_CHECKS = ['sourcemaps', 'secrets', 'debug', 'size', 'ignore', 'internal'] as const;

export function parseSize(s: string): number {
  const match = s.match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)$/i);
  if (!match) return parseInt(s, 10);
  const num = parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  const multipliers: Record<string, number> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };
  return Math.round(num * (multipliers[unit] ?? 1));
}

export function defaultConfig(): MizuhariConfig {
  return {
    checks: [...ALL_CHECKS],
    ignore: [],
    thresholds: {
      fileSize: 5 * 1024 * 1024,    // 5MB
      packageSize: 50 * 1024 * 1024, // 50MB
      severity: 'low',
    },
    secretPatterns: [],
  };
}

export function severityAtLeast(s: Severity, threshold: Severity): boolean {
  return SEVERITY_ORDER[s] >= SEVERITY_ORDER[threshold];
}
