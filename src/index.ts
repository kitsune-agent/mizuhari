#!/usr/bin/env node

/**
 * mizuhari (水張り) — Pre-publish leak detector for npm packages.
 *
 * Named after the Japanese technique of flooding rice paddies to find
 * embankment leaks. Scans npm packages before publish to find things
 * that should never ship.
 */

import { resolve, extname } from 'node:path';
import { existsSync } from 'node:fs';
import { scan } from './scanner.js';
import { formatTerminal } from './output/terminal.js';
import { formatJson } from './output/json.js';
import { formatSarif } from './output/sarif.js';
import type { CliOptions, OutputFormat, Severity } from './types.js';
import { ALL_CHECKS, SEVERITY_ORDER } from './types.js';

const VERSION = '1.0.0';

const HELP = `
mizuhari v${VERSION} — Pre-publish leak detector for npm packages

USAGE
  mizuhari [target] [options]

TARGET
  Directory path      Scan a package directory (default: .)
  .tgz file path      Scan a packed tarball

OPTIONS
  --ci                CI mode — exit 1 on findings at or above threshold
  --check <names>     Comma-separated list of checks to run
                      Available: ${ALL_CHECKS.join(', ')}
  --format <fmt>      Output format: terminal (default), json, sarif
  --min-severity <s>  Minimum severity to report: low, medium, high, critical
  --ignore <pattern>  Glob pattern to ignore (can be repeated)
  --list              Show what would be packed and exit
  --help, -h          Show this help
  --version, -v       Show version

EXAMPLES
  mizuhari                          Scan current directory
  mizuhari ./dist                   Scan specific directory
  mizuhari my-pkg-1.0.0.tgz        Scan a tarball
  mizuhari --ci --min-severity high CI mode, only fail on high+
  mizuhari --format sarif           SARIF output for GitHub Code Scanning
  mizuhari --check sourcemaps,secrets  Run only specific checks
`.trim();

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    target: '.',
    ci: false,
    checks: [],
    format: 'terminal',
    minSeverity: 'low',
    ignore: [],
    list: false,
  };

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];

    switch (arg) {
      case '--help':
      case '-h':
        console.log(HELP);
        process.exit(0);
        break;

      case '--version':
      case '-v':
        console.log(VERSION);
        process.exit(0);
        break;

      case '--ci':
        options.ci = true;
        break;

      case '--list':
        options.list = true;
        break;

      case '--check':
        i++;
        if (argv[i]) {
          options.checks = argv[i].split(',').map(s => s.trim());
        }
        break;

      case '--format':
        i++;
        if (argv[i] && ['terminal', 'json', 'sarif'].includes(argv[i])) {
          options.format = argv[i] as OutputFormat;
        }
        break;

      case '--min-severity':
        i++;
        if (argv[i] && argv[i] in SEVERITY_ORDER) {
          options.minSeverity = argv[i] as Severity;
        }
        break;

      case '--ignore':
        i++;
        if (argv[i]) {
          options.ignore.push(argv[i]);
        }
        break;

      default:
        // Positional argument = target
        if (!arg.startsWith('-')) {
          options.target = arg;
        } else {
          console.error(`Unknown option: ${arg}`);
          console.error('Run mizuhari --help for usage');
          process.exit(1);
        }
    }

    i++;
  }

  return options;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));

  // Validate target exists
  const target = resolve(options.target);
  if (!existsSync(target)) {
    console.error(`Target not found: ${target}`);
    process.exit(1);
  }

  // List mode — just show packed files
  if (options.list) {
    const { simulatePack, listTgzContents } = await import('./packer.js');
    const isTgz = target.endsWith('.tgz') || target.endsWith('.tar.gz');
    const result = isTgz ? await listTgzContents(target) : simulatePack(target);

    console.log(`Files that would be packed (${result.files.length}):\n`);
    for (const file of result.files) {
      console.log(`  ${file}`);
    }
    return;
  }

  const result = await scan(options);

  // Format output
  let output: string;
  switch (options.format) {
    case 'json':
      output = formatJson(result);
      break;
    case 'sarif':
      output = formatSarif(result);
      break;
    default:
      output = formatTerminal(result);
  }

  console.log(output);

  // CI mode exit code
  if (options.ci) {
    const threshold = options.minSeverity || 'high';
    const hasFailures = result.findings.some(f => {
      const order = SEVERITY_ORDER;
      return order[f.severity] >= order[threshold];
    });

    if (hasFailures) {
      process.exit(1);
    }
  }
}

main().catch(err => {
  console.error('mizuhari: unexpected error:', err.message);
  process.exit(2);
});
