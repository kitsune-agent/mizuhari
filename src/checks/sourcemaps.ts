import { readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import type { Check, CheckContext, Finding } from '../types.js';

const SOURCE_MAP_EXTENSIONS = new Set(['.map']);
const JS_CSS_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.css', '.jsx', '.tsx']);

/** Matches //# sourceMappingURL= or /*# sourceMappingURL= */
const SOURCEMAP_URL_RE = /(?:\/\/[#@]|\/\*[#@])\s*sourceMappingURL\s*=\s*(.+?)(?:\s*\*\/)?$/;

/** Matches inline base64 data URI source maps */
const INLINE_SOURCEMAP_RE = /sourceMappingURL\s*=\s*data:application\/json;base64,/;

export const sourcemapsCheck: Check = {
  name: 'sourcemaps',
  description: 'Detect source map files and sourceMappingURL references',

  async run(ctx: CheckContext): Promise<Finding[]> {
    const findings: Finding[] = [];

    for (const file of ctx.packedFiles) {
      const ext = extname(file).toLowerCase();

      // Check for .map files
      if (SOURCE_MAP_EXTENSIONS.has(ext)) {
        findings.push({
          ruleId: 'sourcemaps/file',
          category: 'Source Maps',
          severity: 'high',
          file,
          message: `Source map file included in package — exposes original source code`,
        });
        continue;
      }

      // Check JS/CSS files for sourceMappingURL references
      if (JS_CSS_EXTENSIONS.has(ext)) {
        let content: string;
        try {
          content = readFileSync(join(ctx.packageRoot, file), 'utf-8');
        } catch {
          continue;
        }

        const lines = content.split('\n');
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];

          if (INLINE_SOURCEMAP_RE.test(line)) {
            findings.push({
              ruleId: 'sourcemaps/inline',
              category: 'Source Maps',
              severity: 'high',
              file,
              line: i + 1,
              message: 'Inline source map (base64 data URI) — embeds original source',
            });
          } else if (SOURCEMAP_URL_RE.test(line)) {
            findings.push({
              ruleId: 'sourcemaps/url',
              category: 'Source Maps',
              severity: 'medium',
              file,
              line: i + 1,
              message: 'sourceMappingURL reference found — may expose source if map file is accessible',
            });
          }
        }
      }
    }

    return findings;
  },
};
