import type { Finding, Severity } from '../types.js';
import type { ScanResult } from '../scanner.js';

/**
 * Generate SARIF 2.1.0 output for GitHub Code Scanning.
 * Spec: https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html
 */

const SEVERITY_TO_SARIF_LEVEL: Record<Severity, string> = {
  critical: 'error',
  high: 'error',
  medium: 'warning',
  low: 'note',
};

export function formatSarif(result: ScanResult): string {
  // Collect unique rules
  const ruleMap = new Map<string, { id: string; description: string; severity: Severity }>();
  for (const f of result.findings) {
    if (!ruleMap.has(f.ruleId)) {
      ruleMap.set(f.ruleId, {
        id: f.ruleId,
        description: f.category,
        severity: f.severity,
      });
    }
  }

  const rules = Array.from(ruleMap.values()).map(r => ({
    id: r.id,
    shortDescription: { text: r.description },
    defaultConfiguration: {
      level: SEVERITY_TO_SARIF_LEVEL[r.severity],
    },
  }));

  const results = result.findings.map(f => ({
    ruleId: f.ruleId,
    level: SEVERITY_TO_SARIF_LEVEL[f.severity],
    message: { text: f.message },
    locations: [
      {
        physicalLocation: {
          artifactLocation: {
            uri: f.file,
            uriBaseId: '%SRCROOT%',
          },
          region: f.line ? { startLine: f.line, startColumn: f.column ?? 1 } : undefined,
        },
      },
    ],
  }));

  const sarif = {
    $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'mizuhari',
            version: '1.0.0',
            informationUri: 'https://github.com/kitsune-agent/mizuhari',
            rules,
          },
        },
        results,
      },
    ],
  };

  return JSON.stringify(sarif, null, 2);
}
