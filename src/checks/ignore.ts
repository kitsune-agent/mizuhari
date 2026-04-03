import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Check, CheckContext, Finding } from '../types.js';

export const ignoreCheck: Check = {
  name: 'ignore',
  description: 'Check coherence between .npmignore and .gitignore',

  async run(ctx: CheckContext): Promise<Finding[]> {
    const findings: Finding[] = [];

    const gitignorePath = join(ctx.packageRoot, '.gitignore');
    const npmignorePath = join(ctx.packageRoot, '.npmignore');

    const hasGitignore = existsSync(gitignorePath);
    const hasNpmignore = existsSync(npmignorePath);

    // If package.json has `files` field, .npmignore is less critical
    const hasFilesField = Array.isArray(ctx.packageJson.files);

    if (hasGitignore && !hasNpmignore && !hasFilesField) {
      findings.push({
        ruleId: 'ignore/missing-npmignore',
        category: 'Ignore Coherence',
        severity: 'medium',
        file: '.gitignore',
        message: 'No .npmignore found — npm falls back to .gitignore, but .gitignore may not exclude all build artifacts. Consider adding a `files` field to package.json or creating .npmignore.',
      });
    }

    if (hasGitignore && hasNpmignore) {
      const gitPatterns = parseIgnoreFile(readFileSync(gitignorePath, 'utf-8'));
      const npmPatterns = new Set(parseIgnoreFile(readFileSync(npmignorePath, 'utf-8')));

      // Find patterns in .gitignore that are missing from .npmignore
      // These are potential leak vectors — the file is git-ignored (likely sensitive)
      // but NOT npm-ignored (so it would ship in the package)
      const gaps = gitPatterns.filter(p => {
        // Skip negated patterns and common non-leak patterns
        if (p.startsWith('!')) return false;
        // dist/ is commonly in .gitignore but intentionally shipped
        if (p === 'dist' || p === 'dist/' || p === 'build' || p === 'build/') return false;
        return !npmPatterns.has(p);
      });

      for (const gap of gaps) {
        findings.push({
          ruleId: 'ignore/gap',
          category: 'Ignore Coherence',
          severity: 'medium',
          file: gap.replace(/\/$/, ''),
          message: `"${gap}" is in .gitignore but not .npmignore — may leak into published package`,
        });
      }
    }

    return findings;
  },
};

function parseIgnoreFile(content: string): string[] {
  return content
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'));
}
