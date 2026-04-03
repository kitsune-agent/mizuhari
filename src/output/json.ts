import type { ScanResult } from '../scanner.js';

export function formatJson(result: ScanResult): string {
  return JSON.stringify({
    package: {
      name: result.packageName,
      version: result.packageVersion,
      fileCount: result.fileCount,
      root: result.packageRoot,
    },
    findings: result.findings.map(f => ({
      ruleId: f.ruleId,
      category: f.category,
      severity: f.severity,
      file: f.file,
      line: f.line ?? null,
      column: f.column ?? null,
      message: f.message,
      snippet: f.snippet ?? null,
    })),
    summary: {
      total: result.findings.length,
      critical: result.findings.filter(f => f.severity === 'critical').length,
      high: result.findings.filter(f => f.severity === 'high').length,
      medium: result.findings.filter(f => f.severity === 'medium').length,
      low: result.findings.filter(f => f.severity === 'low').length,
    },
  }, null, 2);
}
