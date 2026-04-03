import { statSync } from 'node:fs';
import { join } from 'node:path';
import type { Check, CheckContext, Finding } from '../types.js';

export const sizeCheck: Check = {
  name: 'size',
  description: 'Flag oversized files and packages',

  async run(ctx: CheckContext): Promise<Finding[]> {
    const findings: Finding[] = [];
    const { fileSize: maxFile, packageSize: maxPackage } = ctx.config.thresholds;

    let totalSize = 0;

    for (const file of ctx.packedFiles) {
      let size: number;
      try {
        size = statSync(join(ctx.packageRoot, file)).size;
      } catch {
        continue;
      }

      totalSize += size;

      if (size > maxFile) {
        findings.push({
          ruleId: 'size/large-file',
          category: 'Size',
          severity: 'high',
          file,
          message: `File is ${formatBytes(size)} (threshold: ${formatBytes(maxFile)})`,
        });
      }
    }

    if (totalSize > maxPackage) {
      findings.push({
        ruleId: 'size/large-package',
        category: 'Size',
        severity: 'high',
        file: '(package total)',
        message: `Total package size is ${formatBytes(totalSize)} (threshold: ${formatBytes(maxPackage)})`,
      });
    }

    return findings;
  },
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}
