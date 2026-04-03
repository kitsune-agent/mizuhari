import { readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import type { Check, CheckContext, Finding } from '../types.js';

const CODE_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.mts', '.cts',
  '.vue', '.svelte',
]);

const TODO_RE = /\b(TODO|HACK|FIXME|XXX)\b/;
const CONSOLE_DEBUG_RE = /\bconsole\s*\.\s*(log|debug|trace|dir|table)\s*\(/;
const INTERNAL_URL_RE = /(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|0\.0\.0\.0|(?:\w+\.)?internal\.\w+|(?:\w+\.)?staging\.\w+|(?:\w+\.)?dev\.\w+)(?::\d+)?/;

// Skip minified files — they often contain third-party code with harmless matches
const MAX_LINE_LENGTH_FOR_SCAN = 1000;

export const internalCheck: Check = {
  name: 'internal',
  description: 'Detect TODO/FIXME comments, console.log statements, and internal URLs',

  async run(ctx: CheckContext): Promise<Finding[]> {
    const findings: Finding[] = [];

    for (const file of ctx.packedFiles) {
      const ext = extname(file).toLowerCase();
      if (!CODE_EXTENSIONS.has(ext)) continue;

      let content: string;
      try {
        content = readFileSync(join(ctx.packageRoot, file), 'utf-8');
      } catch {
        continue;
      }

      const lines = content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Skip likely-minified lines
        if (line.length > MAX_LINE_LENGTH_FOR_SCAN) continue;

        // TODO/FIXME/HACK/XXX comments
        const todoMatch = TODO_RE.exec(line);
        if (todoMatch) {
          findings.push({
            ruleId: 'internal/todo',
            category: 'Internal Leaks',
            severity: 'low',
            file,
            line: i + 1,
            message: `${todoMatch[1]} comment in production code`,
            snippet: line.trim().slice(0, 120),
          });
        }

        // console.log/debug/trace
        if (CONSOLE_DEBUG_RE.test(line)) {
          findings.push({
            ruleId: 'internal/console',
            category: 'Internal Leaks',
            severity: 'low',
            file,
            line: i + 1,
            message: 'console.log/debug statement in production code',
            snippet: line.trim().slice(0, 120),
          });
        }

        // Internal/staging URLs
        const urlMatch = INTERNAL_URL_RE.exec(line);
        if (urlMatch) {
          findings.push({
            ruleId: 'internal/url',
            category: 'Internal Leaks',
            severity: 'medium',
            file,
            line: i + 1,
            message: `Internal/staging URL found: ${urlMatch[0]}`,
            snippet: line.trim().slice(0, 120),
          });
        }
      }
    }

    return findings;
  },
};
