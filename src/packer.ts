/**
 * npm pack simulation.
 *
 * Determines which files would be included in the published package
 * by reading package.json `files` field and .npmignore / .gitignore.
 *
 * Assumption: We approximate npm's packing algorithm. The real algorithm
 * uses npm-packlist which handles edge cases we may miss. For most packages,
 * this is accurate enough. If false positives arise, revisit.
 */

import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, relative, resolve, basename, extname } from 'node:path';
import type { PackageJson } from './types.js';

/** Files npm always includes regardless of config */
const ALWAYS_INCLUDED = new Set([
  'package.json',
  'readme.md',
  'readme',
  'readme.txt',
  'readme.markdown',
  'changelog.md',
  'changelog',
  'changelog.txt',
  'changes.md',
  'changes',
  'history.md',
  'history',
  'license',
  'license.md',
  'license.txt',
  'licence',
  'licence.md',
  'licence.txt',
  'notice',
  'notice.md',
  'notice.txt',
]);

/** Files npm always excludes */
const ALWAYS_EXCLUDED_NAMES = new Set([
  '.git',
  '.gitignore',
  '.npmignore',
  '.npmrc',
  '.DS_Store',
  'node_modules',
  '.svn',
  'CVS',
  '.hg',
  '.lock-wscript',
  '.wafpickle-N',
  '.wafpickle-0',
  '.wafpickle-7',
  'npm-debug.log',
]);

const ALWAYS_EXCLUDED_PATTERNS = [
  /^\.git\//,
  /^node_modules\//,
  /^\.svn\//,
];

export interface PackResult {
  /** Relative file paths that would be packed */
  files: string[];
  /** Absolute root of the package */
  root: string;
  /** Parsed package.json */
  packageJson: PackageJson;
}

/**
 * Simulate npm pack: figure out which files would end up in the tarball.
 */
export function simulatePack(packageRoot: string): PackResult {
  const root = resolve(packageRoot);
  const pkgPath = join(root, 'package.json');

  if (!existsSync(pkgPath)) {
    throw new Error(`No package.json found at ${root}`);
  }

  const packageJson: PackageJson = JSON.parse(readFileSync(pkgPath, 'utf-8'));

  // Collect all files in the directory tree
  const allFiles = walkDir(root, root);

  let packed: string[];

  if (packageJson.files && Array.isArray(packageJson.files)) {
    // When `files` field exists, only those files (plus always-included) are packed
    packed = filterByFilesField(allFiles, packageJson.files, root);
  } else {
    // No `files` field — use .npmignore or fall back to .gitignore
    packed = filterByIgnoreFiles(allFiles, root);
  }

  // Always include certain files
  for (const file of allFiles) {
    const lower = file.toLowerCase();
    const base = basename(lower);
    if (ALWAYS_INCLUDED.has(base)) {
      if (!packed.includes(file)) {
        packed.push(file);
      }
    }
  }

  // Always exclude certain files
  packed = packed.filter(f => {
    const base = basename(f);
    if (ALWAYS_EXCLUDED_NAMES.has(base)) return false;
    for (const pat of ALWAYS_EXCLUDED_PATTERNS) {
      if (pat.test(f)) return false;
    }
    return true;
  });

  packed.sort();

  return { files: packed, root, packageJson };
}

/**
 * List contents of a .tgz file.
 * Uses node:zlib and node:stream to read tar headers without external deps.
 */
export async function listTgzContents(tgzPath: string): Promise<PackResult> {
  const { createGunzip } = await import('node:zlib');
  const { createReadStream } = await import('node:fs');
  const { pipeline } = await import('node:stream/promises');

  const files: string[] = [];
  const chunks: Buffer[] = [];

  // Read and decompress
  const gunzip = createGunzip();
  const input = createReadStream(tgzPath);

  await new Promise<void>((resolve, reject) => {
    gunzip.on('data', (chunk: Buffer) => chunks.push(chunk));
    gunzip.on('end', resolve);
    gunzip.on('error', reject);
    input.pipe(gunzip);
    input.on('error', reject);
  });

  const data = Buffer.concat(chunks);

  // Parse tar: 512-byte blocks. Header has name at offset 0 (100 bytes),
  // size at offset 124 (12 bytes, octal). Type at offset 156 (1 byte).
  let offset = 0;
  let packageJson: PackageJson = {};

  while (offset < data.length - 512) {
    const header = data.subarray(offset, offset + 512);

    // Check for end-of-archive (two zero blocks)
    if (header.every(b => b === 0)) break;

    // Read name — handle both standard and UStar long names
    let name = header.subarray(0, 100).toString('utf-8').replace(/\0+$/, '');

    // UStar prefix at offset 345
    const prefix = header.subarray(345, 500).toString('utf-8').replace(/\0+$/, '');
    if (prefix) name = prefix + '/' + name;

    // File size (octal string at offset 124, 12 bytes)
    const sizeStr = header.subarray(124, 136).toString('utf-8').replace(/\0+$/, '').trim();
    const size = parseInt(sizeStr, 8) || 0;

    // Type flag at offset 156
    const typeFlag = header[156];

    offset += 512; // past header

    // Strip the leading "package/" prefix that npm adds
    const stripped = name.replace(/^package\//, '');

    // Only include regular files (type '0' or '\0')
    if ((typeFlag === 48 || typeFlag === 0) && stripped) {
      files.push(stripped);

      // Extract package.json content
      if (stripped === 'package.json' && size > 0) {
        const content = data.subarray(offset, offset + size).toString('utf-8');
        try {
          packageJson = JSON.parse(content);
        } catch {
          // Assumption: if package.json is malformed in the tgz, we proceed without it
        }
      }
    }

    // Advance past file data (rounded up to 512-byte boundary)
    offset += Math.ceil(size / 512) * 512;
  }

  return { files, root: resolve(tgzPath, '..'), packageJson };
}

function walkDir(dir: string, root: string): string[] {
  const results: string[] = [];
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (ALWAYS_EXCLUDED_NAMES.has(entry)) continue;

    const fullPath = join(dir, entry);
    const relPath = relative(root, fullPath);

    let stat;
    try {
      stat = statSync(fullPath);
    } catch {
      continue;
    }

    if (stat.isDirectory()) {
      results.push(...walkDir(fullPath, root));
    } else if (stat.isFile()) {
      results.push(relPath);
    }
  }

  return results;
}

/**
 * Filter files using the package.json `files` whitelist.
 * Entries can be files or directories; directories include all contents.
 */
function filterByFilesField(allFiles: string[], filesField: string[], root: string): string[] {
  const result: string[] = [];

  for (const file of allFiles) {
    if (matchesFilesField(file, filesField, root)) {
      result.push(file);
    }
  }

  return result;
}

function matchesFilesField(filePath: string, filesField: string[], root: string): boolean {
  for (const pattern of filesField) {
    const clean = pattern.replace(/^\.\//, '').replace(/\/$/, '');

    // Direct file match
    if (filePath === clean) return true;

    // Directory match — if the pattern is a directory, include everything inside
    if (filePath.startsWith(clean + '/')) return true;

    // Glob-like matching for simple patterns (*.js, etc.)
    if (clean.includes('*')) {
      if (simpleGlobMatch(filePath, clean)) return true;
    }

    // Check if pattern refers to a directory on disk
    const fullPattern = join(root, clean);
    try {
      if (statSync(fullPattern).isDirectory() && filePath.startsWith(clean + '/')) {
        return true;
      }
    } catch {
      // Not a directory, that's fine
    }
  }

  return false;
}

/**
 * Filter using .npmignore or .gitignore (npm's fallback behavior).
 * When .npmignore exists, .gitignore is NOT used (npm behavior).
 */
function filterByIgnoreFiles(allFiles: string[], root: string): string[] {
  const npmignorePath = join(root, '.npmignore');
  const gitignorePath = join(root, '.gitignore');

  let ignorePatterns: string[] = [];

  if (existsSync(npmignorePath)) {
    ignorePatterns = parseIgnoreFile(readFileSync(npmignorePath, 'utf-8'));
  } else if (existsSync(gitignorePath)) {
    ignorePatterns = parseIgnoreFile(readFileSync(gitignorePath, 'utf-8'));
  }

  return allFiles.filter(f => !isIgnored(f, ignorePatterns));
}

function parseIgnoreFile(content: string): string[] {
  return content
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'));
}

function isIgnored(filePath: string, patterns: string[]): boolean {
  for (const pattern of patterns) {
    const negated = pattern.startsWith('!');
    const clean = negated ? pattern.slice(1) : pattern;
    const p = clean.replace(/^\.\//, '').replace(/\/$/, '');

    const matches = filePath === p
      || filePath.startsWith(p + '/')
      || simpleGlobMatch(filePath, p)
      || simpleGlobMatch(basename(filePath), p);

    if (matches) {
      // Negated patterns un-ignore
      if (negated) return false;
      return true;
    }
  }

  return false;
}

/**
 * Simple glob matching supporting * and ** patterns.
 * Could use a library, but zero-deps means we roll our own.
 * Handles: *.js, **\/*.map, src/**, etc.
 */
function simpleGlobMatch(str: string, pattern: string): boolean {
  // Convert glob to regex
  let regex = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')  // escape special regex chars (not * and ?)
    .replace(/\*\*/g, '{{GLOBSTAR}}')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/\{\{GLOBSTAR\}\}/g, '.*');

  regex = '^' + regex + '$';

  try {
    return new RegExp(regex).test(str);
  } catch {
    return false;
  }
}

/**
 * Read .npmignore patterns (exported for the ignore coherence check).
 */
export function readIgnoreFile(filePath: string): string[] {
  if (!existsSync(filePath)) return [];
  return parseIgnoreFile(readFileSync(filePath, 'utf-8'));
}
