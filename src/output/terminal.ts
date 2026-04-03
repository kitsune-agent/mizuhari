import type { Finding, Severity } from '../types.js';
import type { ScanResult } from '../scanner.js';

// ANSI color codes — no dependency needed
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[34m';
const CYAN = '\x1b[36m';
const WHITE = '\x1b[37m';
const BG_RED = '\x1b[41m';
const BG_YELLOW = '\x1b[43m';
const BG_BLUE = '\x1b[44m';

const SEVERITY_STYLES: Record<Severity, { icon: string; label: string; color: string }> = {
  critical: { icon: '\u{1F534}', label: 'CRITICAL', color: RED },
  high:     { icon: '\u{1F7E0}', label: 'HIGH    ', color: YELLOW },
  medium:   { icon: '\u{1F7E1}', label: 'MEDIUM  ', color: CYAN },
  low:      { icon: '\u{1F535}', label: 'LOW     ', color: BLUE },
};

export function formatTerminal(result: ScanResult): string {
  const lines: string[] = [];
  const version = '1.0.0';

  lines.push('');
  lines.push(`${BOLD}mizuhari${RESET} v${version} ${DIM}\u2014 Pre-publish leak detector${RESET}`);
  lines.push('');
  lines.push(`${DIM}Scanning:${RESET} ${result.packageName} (${result.packageRoot})`);
  lines.push(`${DIM}Pack size:${RESET} ${result.fileCount} files`);
  lines.push('');

  if (result.findings.length === 0) {
    lines.push(`${BOLD}\u2705 No issues found \u2014 safe to publish${RESET}`);
    lines.push('');
    return lines.join('\n');
  }

  for (const finding of result.findings) {
    const style = SEVERITY_STYLES[finding.severity];
    const location = finding.line ? `${finding.file}:${finding.line}` : finding.file;

    lines.push(
      `${style.icon} ${style.color}${BOLD}${style.label}${RESET}  ` +
      `${DIM}${finding.ruleId.padEnd(24)}${RESET} ${location}`
    );
    lines.push(`   ${finding.message}`);

    if (finding.snippet) {
      lines.push(`   ${DIM}${finding.snippet}${RESET}`);
    }

    lines.push('');
  }

  // Summary
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of result.findings) counts[f.severity]++;

  const parts: string[] = [];
  if (counts.critical) parts.push(`${counts.critical} critical`);
  if (counts.high) parts.push(`${counts.high} high`);
  if (counts.medium) parts.push(`${counts.medium} medium`);
  if (counts.low) parts.push(`${counts.low} low`);

  lines.push(`${'━'.repeat(50)}`);
  lines.push(`  ${parts.join(' \u00B7 ')}`);

  if (counts.critical > 0 || counts.high > 0) {
    lines.push(`  ${RED}${BOLD}\u26D4 DO NOT PUBLISH \u2014 fix critical/high issues first${RESET}`);
  } else if (counts.medium > 0) {
    lines.push(`  ${YELLOW}${BOLD}\u26A0\uFE0F  Review medium-severity issues before publishing${RESET}`);
  } else {
    lines.push(`  ${BLUE}${BOLD}\u2139\uFE0F  Low-severity issues found \u2014 review recommended${RESET}`);
  }

  lines.push('');

  return lines.join('\n');
}
