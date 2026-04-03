import { readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import type { Check, CheckContext, Finding, Severity } from '../types.js';

interface SecretPattern {
  name: string;
  ruleId: string;
  pattern: RegExp;
  severity: Severity;
  /** Redact match to show only a prefix */
  redact?: (match: string) => string;
}

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.ico', '.woff', '.woff2', '.ttf', '.eot',
  '.zip', '.gz', '.tar', '.tgz', '.br', '.bz2',
  '.pdf', '.doc', '.docx',
  '.mp3', '.mp4', '.wav', '.webm',
  '.so', '.dylib', '.dll', '.exe', '.node',
]);

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB — skip huge files for perf

const PATTERNS: SecretPattern[] = [
  // AWS
  {
    name: 'AWS Access Key',
    ruleId: 'secrets/aws-key',
    pattern: /(?:^|[^A-Za-z0-9/+=])(AKIA[0-9A-Z]{16})(?:[^A-Za-z0-9/+=]|$)/,
    severity: 'critical',
    redact: m => m.slice(0, 8) + '...' + m.slice(-4),
  },
  {
    name: 'AWS Secret Key',
    ruleId: 'secrets/aws-secret',
    pattern: /(?:aws_secret_access_key|AWS_SECRET_ACCESS_KEY)\s*[=:]\s*['"]?([A-Za-z0-9/+=]{40})['"]?/,
    severity: 'critical',
    redact: m => m.slice(0, 8) + '...',
  },

  // Anthropic
  {
    name: 'Anthropic API Key',
    ruleId: 'secrets/anthropic-key',
    pattern: /(?:^|[^A-Za-z0-9_-])(sk-ant-[A-Za-z0-9_-]{20,})(?:[^A-Za-z0-9_-]|$)/,
    severity: 'critical',
    redact: m => m.slice(0, 10) + '...',
  },

  // OpenAI
  {
    name: 'OpenAI API Key',
    ruleId: 'secrets/openai-key',
    pattern: /(?:^|[^A-Za-z0-9_-])(sk-[A-Za-z0-9]{20,})(?:[^A-Za-z0-9_-]|$)/,
    severity: 'critical',
    redact: m => m.slice(0, 7) + '...',
  },

  // Stripe
  {
    name: 'Stripe Live Key',
    ruleId: 'secrets/stripe-live',
    pattern: /(?:^|[^A-Za-z0-9_])(sk_live_[A-Za-z0-9]{20,})(?:[^A-Za-z0-9_]|$)/,
    severity: 'critical',
    redact: m => m.slice(0, 12) + '...',
  },
  {
    name: 'Stripe Test Key',
    ruleId: 'secrets/stripe-test',
    pattern: /(?:^|[^A-Za-z0-9_])(sk_test_[A-Za-z0-9]{20,})(?:[^A-Za-z0-9_]|$)/,
    severity: 'high',
    redact: m => m.slice(0, 12) + '...',
  },

  // GitHub
  {
    name: 'GitHub Personal Access Token',
    ruleId: 'secrets/github-pat',
    pattern: /(?:^|[^A-Za-z0-9_])(ghp_[A-Za-z0-9]{36,})(?:[^A-Za-z0-9_]|$)/,
    severity: 'critical',
    redact: m => m.slice(0, 8) + '...',
  },
  {
    name: 'GitHub Fine-grained PAT',
    ruleId: 'secrets/github-fine-pat',
    pattern: /(?:^|[^A-Za-z0-9_])(github_pat_[A-Za-z0-9_]{20,})(?:[^A-Za-z0-9_]|$)/,
    severity: 'critical',
    redact: m => m.slice(0, 15) + '...',
  },

  // Google
  {
    name: 'Google API Key',
    ruleId: 'secrets/google-api',
    pattern: /(?:^|[^A-Za-z0-9_])(AIza[0-9A-Za-z_-]{35,})(?:[^A-Za-z0-9_-]|$)/,
    severity: 'critical',
    redact: m => m.slice(0, 8) + '...',
  },

  // Slack
  {
    name: 'Slack Bot Token',
    ruleId: 'secrets/slack-bot',
    pattern: /(?:^|[^A-Za-z0-9_-])(xoxb-[0-9]{10,}-[0-9A-Za-z-]+)(?:[^A-Za-z0-9_-]|$)/,
    severity: 'critical',
    redact: m => m.slice(0, 10) + '...',
  },
  {
    name: 'Slack User Token',
    ruleId: 'secrets/slack-user',
    pattern: /(?:^|[^A-Za-z0-9_-])(xoxp-[0-9]{10,}-[0-9A-Za-z-]+)(?:[^A-Za-z0-9_-]|$)/,
    severity: 'critical',
    redact: m => m.slice(0, 10) + '...',
  },

  // Private keys
  {
    name: 'RSA Private Key',
    ruleId: 'secrets/private-key-rsa',
    pattern: /-----BEGIN RSA PRIVATE KEY-----/,
    severity: 'critical',
  },
  {
    name: 'Private Key (Generic)',
    ruleId: 'secrets/private-key',
    pattern: /-----BEGIN (?:EC |DSA |OPENSSH )?PRIVATE KEY-----/,
    severity: 'critical',
  },
  {
    name: 'PGP Private Key',
    ruleId: 'secrets/private-key-pgp',
    pattern: /-----BEGIN PGP PRIVATE KEY BLOCK-----/,
    severity: 'critical',
  },
  {
    name: 'SSH Private Key',
    ruleId: 'secrets/ssh-key',
    pattern: /-----BEGIN OPENSSH PRIVATE KEY-----/,
    severity: 'critical',
  },

  // Connection strings
  {
    name: 'MongoDB Connection String',
    ruleId: 'secrets/connection-mongodb',
    pattern: /mongodb(?:\+srv)?:\/\/[^\s'"]{10,}/,
    severity: 'critical',
    redact: m => m.split('@')[0].slice(0, 20) + '...@***',
  },
  {
    name: 'PostgreSQL Connection String',
    ruleId: 'secrets/connection-postgres',
    pattern: /postgres(?:ql)?:\/\/[^\s'"]{10,}/,
    severity: 'critical',
    redact: m => m.split('@')[0].slice(0, 20) + '...@***',
  },
  {
    name: 'MySQL Connection String',
    ruleId: 'secrets/connection-mysql',
    pattern: /mysql:\/\/[^\s'"]{10,}/,
    severity: 'critical',
    redact: m => m.split('@')[0].slice(0, 20) + '...@***',
  },

  // JWT — long base64 with two dots
  {
    name: 'JWT Token',
    ruleId: 'secrets/jwt',
    pattern: /(?:^|[^A-Za-z0-9_.-])(eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})(?:[^A-Za-z0-9_.-]|$)/,
    severity: 'high',
    redact: m => m.slice(0, 20) + '...',
  },

  // Generic password in config
  {
    name: 'Password in Config',
    ruleId: 'secrets/password',
    pattern: /(?:password|passwd|pwd)\s*[=:]\s*['"]([^'"]{8,})['"](?:\s|$|,|;)/i,
    severity: 'high',
    redact: () => '***',
  },
];

export const secretsCheck: Check = {
  name: 'secrets',
  description: 'Scan for API keys, tokens, passwords, private keys, and connection strings',

  async run(ctx: CheckContext): Promise<Finding[]> {
    const findings: Finding[] = [];

    // Combine built-in patterns with user-configured custom patterns
    const allPatterns: SecretPattern[] = [
      ...PATTERNS,
      ...ctx.config.secretPatterns.map(cp => ({
        name: cp.name,
        ruleId: `secrets/custom-${cp.name}`,
        pattern: new RegExp(cp.pattern),
        severity: cp.severity,
      })),
    ];

    for (const file of ctx.packedFiles) {
      const ext = extname(file).toLowerCase();
      if (BINARY_EXTENSIONS.has(ext)) continue;

      let content: string;
      try {
        const fullPath = join(ctx.packageRoot, file);
        // Skip huge files for performance
        const { statSync } = await import('node:fs');
        const stat = statSync(fullPath);
        if (stat.size > MAX_FILE_SIZE) continue;

        content = readFileSync(fullPath, 'utf-8');
      } catch {
        continue;
      }

      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        for (const pat of allPatterns) {
          const match = pat.pattern.exec(line);
          if (match) {
            const captured = match[1] ?? match[0];
            const snippet = pat.redact ? pat.redact(captured) : undefined;

            findings.push({
              ruleId: pat.ruleId,
              category: 'Secrets',
              severity: pat.severity,
              file,
              line: i + 1,
              message: `${pat.name} found${snippet ? ': ' + snippet : ''}`,
              snippet,
            });

            // Only report first match per pattern per line to reduce noise
            break;
          }
        }
      }
    }

    return findings;
  },
};
