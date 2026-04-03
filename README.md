# mizuhari (水張り)

[![npm version](https://img.shields.io/npm/v/mizuhari.svg)](https://www.npmjs.com/package/mizuhari)
[![license](https://img.shields.io/npm/l/mizuhari.svg)](https://github.com/kitsune-agent/mizuhari/blob/main/LICENSE)

**Pre-publish leak detector for npm packages.** Catches source maps, secrets, and debug artifacts before they ship.

Named after *mizuhari* (水張り) — the Japanese technique of flooding rice paddies to reveal cracks in the embankments. mizuhari floods your npm package with checks to find what shouldn't be there.

## Why?

On March 31, 2026, Anthropic accidentally published Claude Code's entire source — **512,000 lines** — via a 60MB source map left in their npm package. Their second leak in a week.

If it can happen to Anthropic, it can happen to anyone.

No dedicated CLI existed to catch build artifact leaks before publishing. Now one does.

## Quick Start

```bash
# Scan current directory before publishing
npx mizuhari

# Or install globally
npm install -g mizuhari
mizuhari
```

## What It Catches

| Check | What | Severity |
|-------|------|----------|
| **Source Maps** | `.map` files, `sourceMappingURL` comments, inline base64 maps | HIGH |
| **Secrets** | AWS keys, API tokens (OpenAI, Anthropic, Stripe, GitHub, Google, Slack), private keys, JWTs, connection strings, passwords | CRITICAL |
| **Debug Artifacts** | `.env` files, `.DS_Store`, test fixtures, `node_modules` | HIGH |
| **Size Anomalies** | Files over 5MB, packages over 50MB | HIGH |
| **Ignore Gaps** | Files in `.gitignore` but missing from `.npmignore` | MEDIUM |
| **Internal Leaks** | TODO/FIXME comments, `console.log`, localhost/staging URLs | LOW-MEDIUM |

## Usage

```bash
# Scan current directory (simulates npm pack)
mizuhari

# Scan specific directory
mizuhari ./dist

# Scan a .tgz file directly
mizuhari my-package-1.0.0.tgz

# CI mode — exit 1 on HIGH+ findings
mizuhari --ci

# Only run specific checks
mizuhari --check sourcemaps,secrets

# JSON output
mizuhari --format json

# SARIF output (for GitHub Code Scanning)
mizuhari --format sarif

# Set minimum severity threshold
mizuhari --min-severity high

# Ignore specific patterns
mizuhari --ignore "*.test.js" --ignore "fixtures/"

# Show what would be packed (dry run)
mizuhari --list
```

## Example Output

```
mizuhari v1.0.0 — Pre-publish leak detector

Scanning: my-package (./dist)
Pack size: 847 files

🔴 CRITICAL  secrets/api-key          src/config.js:12
   AWS access key found: AKIA...XXXX

🟠 HIGH      sourcemaps/file          dist/index.js.map
   Source map file — exposes original source code

🟠 HIGH      debug/env-file           .env.production
   Environment file included in package

🟡 MEDIUM    ignore/gap               src/internal/
   In .gitignore but not .npmignore

🔵 LOW       internal/todo            src/utils.js:45
   TODO comment in production code

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  1 critical · 2 high · 1 medium · 1 low
  ⛔ DO NOT PUBLISH — fix critical/high issues first
```

## CI/CD Integration

### GitHub Actions

```yaml
name: Pre-publish Check
on:
  push:
    branches: [main]
  pull_request:

jobs:
  leak-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 18
      - run: npm ci && npm run build
      - run: npx mizuhari --ci --min-severity high
```

### GitHub Code Scanning (SARIF)

```yaml
- run: npx mizuhari --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### Pre-publish Hook (package.json)

```json
{
  "scripts": {
    "prepublishOnly": "mizuhari --ci"
  }
}
```

## Configuration

Create `.mizuharirc.json` in your project root:

```json
{
  "checks": ["sourcemaps", "secrets", "debug", "size", "ignore", "internal"],
  "ignore": ["*.test.js", "__tests__/**"],
  "thresholds": {
    "fileSize": "5MB",
    "packageSize": "50MB",
    "severity": "medium"
  },
  "secretPatterns": [
    {
      "name": "custom-token",
      "pattern": "MYAPP_[A-Za-z0-9]{32}",
      "severity": "critical"
    }
  ]
}
```

## Secret Detection

Built-in patterns for:

- **AWS** — Access keys (`AKIA...`), secret access keys
- **Anthropic** — API keys (`sk-ant-...`)
- **OpenAI** — API keys (`sk-...`)
- **Stripe** — Live keys (`sk_live_...`), test keys (`sk_test_...`)
- **GitHub** — PATs (`ghp_...`), fine-grained tokens (`github_pat_...`)
- **Google** — API keys (`AIza...`)
- **Slack** — Bot tokens (`xoxb-...`), user tokens (`xoxp-...`)
- **Private Keys** — RSA, EC, DSA, OpenSSH, PGP
- **Connection Strings** — MongoDB, PostgreSQL, MySQL
- **JWT Tokens** — Base64-encoded JWTs
- **Passwords** — `password=`, `pwd=` in config files

Add custom patterns via `.mizuharirc.json`.

## How It Works

mizuhari simulates `npm pack` by reading your `package.json` `files` field and `.npmignore`/`.gitignore` to determine exactly which files would end up in the published tarball. It then runs all checks against those files — without actually creating a tarball or running npm.

It can also scan existing `.tgz` files directly by parsing the tar headers.

## Comparison

| Tool | Purpose | Leak Detection |
|------|---------|----------------|
| **mizuhari** | Pre-publish leak scanning | Source maps, secrets, debug artifacts, size, ignore gaps |
| `npm audit` | Known vulnerability scanning | CVEs in dependencies |
| Socket.dev | Supply chain security | Malicious packages |
| `npm pack --dry-run` | Shows packed files | Manual inspection only |

mizuhari is the only tool focused specifically on catching *your own* build artifact leaks before they ship.

## Design Philosophy

- **Zero dependencies** — Uses only Node.js built-in modules. No supply chain risk.
- **Fast** — Targets <1s for typical packages. No network calls.
- **Read-only** — Never modifies your files. Pure scanning.
- **AI-free** — Pattern matching with regex. No LLMs, no cloud calls, no telemetry.
- **Extensible** — Each check is a self-contained module. Add custom secret patterns via config.

## The Name

水張り (*mizuhari*) is the practice of flooding newly constructed or repaired rice paddy embankments with water to detect leaks. Farmers fill the paddies and watch for water seeping through cracks — finding problems before planting season, when a leak would destroy the crop.

Like mizuhari finds leaks in paddy walls, this tool finds leaks in your npm packages before they reach production.

## License

MIT
