import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { secretsCheck } from '../../src/checks/secrets.ts';
import { defaultConfig } from '../../src/types.ts';
import type { CheckContext } from '../../src/types.ts';

const FIXTURES = resolve(import.meta.dirname, '../fixtures/leaky-package');

function makeCtx(files: string[], root = FIXTURES): CheckContext {
  return {
    packageRoot: root,
    packedFiles: files,
    packageJson: { name: 'test', version: '1.0.0' },
    config: defaultConfig(),
  };
}

describe('secrets check', () => {
  it('detects AWS access keys', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const aws = findings.filter(f => f.ruleId === 'secrets/aws-key');
    assert.ok(aws.length >= 1, 'Should detect AWS access key');
    assert.equal(aws[0].severity, 'critical');
  });

  it('detects AWS secret keys', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const aws = findings.filter(f => f.ruleId === 'secrets/aws-secret');
    assert.ok(aws.length >= 1, 'Should detect AWS secret key');
  });

  it('detects Stripe live keys', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const stripe = findings.filter(f => f.ruleId === 'secrets/stripe-live');
    assert.ok(stripe.length >= 1, 'Should detect Stripe live key');
    assert.equal(stripe[0].severity, 'critical');
  });

  it('detects OpenAI keys', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const openai = findings.filter(f => f.ruleId === 'secrets/openai-key');
    assert.ok(openai.length >= 1, 'Should detect OpenAI key');
  });

  it('detects GitHub PATs', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const gh = findings.filter(f => f.ruleId === 'secrets/github-pat');
    assert.ok(gh.length >= 1, 'Should detect GitHub PAT');
  });

  it('detects Google API keys', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const google = findings.filter(f => f.ruleId === 'secrets/google-api');
    assert.ok(google.length >= 1, 'Should detect Google API key');
  });

  it('detects Anthropic API keys', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const anthropic = findings.filter(f => f.ruleId === 'secrets/anthropic-key');
    assert.ok(anthropic.length >= 1, 'Should detect Anthropic key');
  });

  it('detects Slack bot tokens', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const slack = findings.filter(f => f.ruleId === 'secrets/slack-bot');
    assert.ok(slack.length >= 1, 'Should detect Slack bot token');
  });

  it('detects MongoDB connection strings', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const mongo = findings.filter(f => f.ruleId === 'secrets/connection-mongodb');
    assert.ok(mongo.length >= 1, 'Should detect MongoDB connection string');
  });

  it('detects RSA private keys', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/private.key']));
    const rsa = findings.filter(f => f.ruleId === 'secrets/private-key-rsa');
    assert.ok(rsa.length >= 1, 'Should detect RSA private key');
    assert.equal(rsa[0].severity, 'critical');
  });

  it('detects JWT tokens', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const jwt = findings.filter(f => f.ruleId === 'secrets/jwt');
    assert.ok(jwt.length >= 1, 'Should detect JWT token');
  });

  it('detects passwords in config', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const pwd = findings.filter(f => f.ruleId === 'secrets/password');
    assert.ok(pwd.length >= 1, 'Should detect password');
  });

  it('detects PostgreSQL connection strings in .env files', async () => {
    const findings = await secretsCheck.run(makeCtx(['.env']));
    const pg = findings.filter(f => f.ruleId === 'secrets/connection-postgres');
    assert.ok(pg.length >= 1, 'Should detect PostgreSQL connection string');
  });

  it('skips binary files', async () => {
    const findings = await secretsCheck.run(makeCtx(['image.png']));
    assert.equal(findings.length, 0);
  });

  it('supports custom secret patterns', async () => {
    const config = defaultConfig();
    config.secretPatterns = [
      { name: 'custom-token', pattern: 'SHOULD_NOT_BE_PACKED', severity: 'critical' },
    ];
    const ctx: CheckContext = {
      packageRoot: resolve(import.meta.dirname, '../fixtures/files-field-test'),
      packedFiles: ['secret.env'],
      packageJson: { name: 'test' },
      config,
    };
    const findings = await secretsCheck.run(ctx);
    assert.ok(findings.length >= 1, 'Should detect custom pattern');
  });

  it('redacts detected secrets', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const aws = findings.find(f => f.ruleId === 'secrets/aws-key');
    assert.ok(aws);
    assert.ok(aws.snippet, 'Should have redacted snippet');
    assert.ok(aws.snippet!.includes('...'), 'Snippet should be redacted');
  });

  it('reports correct file and line', async () => {
    const findings = await secretsCheck.run(makeCtx(['src/config.js']));
    const aws = findings.find(f => f.ruleId === 'secrets/aws-key');
    assert.ok(aws);
    assert.equal(aws.file, 'src/config.js');
    assert.ok(aws.line && aws.line > 0);
  });
});
