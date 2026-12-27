#!/usr/bin/env node
/* Automated scan defense: static lint + secret scanning gate.
 *
 * Fails the build (exit 1) on:
 *   - hardcoded credentials: private-key blocks, provider tokens
 *     (GitHub/AWS/Slack), credential assignments with literal
 *     values, URLs carrying embedded credentials;
 *   - exposed endpoints: RPC/bind on 0.0.0.0 or ::, rpcallowip
 *     open to the world, wildcard CSP connect-src, plaintext ws://
 *     to a non-loopback host in shipped code;
 *   - static-lint sinks in shipped code: eval, Function constructor,
 *     innerHTML assignment, document.write, shell:true spawns.
 *
 * Scope: repo text files. Binaries (zip/png/webp), .git, and the
 * generated single-file portal copies are skipped (the portal is
 * generated from tools/build-website.mjs, which IS scanned, and
 * website/check-site.mjs asserts the output). Test fixtures that
 * must name a forbidden shape to prove refusal are allowlisted
 * per-file+rule below with reasons — never blanket-skipped.
 *
 * Usage: node tools/security-scan.mjs [root]   (default repo root)
 * Pre-commit: git config core.hooksPath .githooks
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist']);
const SKIP_FILES = new Set([
  'website/index.html', 'docs/index.html', // generated; generator scanned
]);
const TEXT_EXT = /\.(js|mjs|cjs|json|md|html|sh|bat|txt|yml|yaml|toml|conf|cfg|ini|env)$/i;
const NO_EXT_OK = /(^|\/)(pre-commit|LICENSE|README)$/;

// Per-file+rule allowlist: refusal-vector fixtures and pattern
// definitions that must name the forbidden shape to test/scan it.
const ALLOW = [
  { file: 'tests/run.mjs', rule: 'exposed-rpc-bind',
    why: 'refusal vectors proving starter rejects public RPC bind' },
  { file: 'tools/security-scan.mjs', rule: '*',
    why: 'scanner pattern definitions (regex sources, no literals)' },
  { file: 'src/telemetry.js', rule: 'credential-pattern',
    why: 'forbidden-value regex definition in telemetry validator' },
  { file: 'website/check-site.mjs', rule: 'credential-pattern',
    why: 'portal secret-scan regex definition' },
  { file: 'tests/run.mjs', rule: 'credential-pattern',
    why: 'portal secret-scan regex definition' },
  { file: 'tools/daemon-regtest-init.mjs', rule: 'exposed-rpc-bind',
    why: 'simulation refusal vector: non-loopback bind must reject' },
  { file: 'tools/rc-super-stress.mjs', rule: 'exposed-rpc-bind',
    why: 'red-team refusal vector: public bind must reject' },
  { file: 'tools/rc-super-stress.mjs', rule: 'url-embedded-credential',
    why: 'red-team refusal vector: credential URL must reject' },
  { file: 'tests/kat-domains.mjs', rule: 'url-embedded-credential',
    why: 'refusal vector: domain records validator must reject a credential-embedded URL (example.com fixture)' },
  { file: 'KATLAS-VISITING-2026-12-26.md', rule: 'url-embedded-credential',
    why: 'design doc naming the same refused URL shape in prose (example.com, no real credential)' },
];

const PLACEHOLDER = /^(<[^>]*>|x+|\*+|redacted|example|placeholder|changeme|your[-_].*|sim[-_].*|test[-_].*|relay\.invalid.*)$/i;

const RULES = [
  { id: 'private-key-block',
    re: /-{5}BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-{5}/ },
  { id: 'provider-token',
    re: /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9]{32,})\b/ },
  { id: 'credential-pattern',
    re: /\b(?:ghp_|github_pat_|AKIA[0-9A-Z]{16}|-{5}BEGIN)/ },
  { id: 'hardcoded-credential',
    // name = 'literal' / name: "literal", value >= 8 chars, then
    // placeholder-filtered in scanText.
    re: /\b(?:password|passwd|secret|api[_-]?key|auth[_-]?token|access[_-]?token|private[_-]?key|mnemonic|seed[_-]?phrase)\b\s*[:=]\s*(['"`])([^'"`\s]{8,})\1/gi,
    valueGroup: 2 },
  { id: 'url-embedded-credential',
    re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/@:]+:[^\s/@]+@/i },
  { id: 'exposed-rpc-bind',
    re: /(?:rpcbind|rpcallowip|bind|listen)\s*[=:]\s*['"]?(?:0\.0\.0\.0|\[?::\]?)(?:\/0)?\b|-rpcbind=0\.0\.0\.0|-rpcallowip=0\.0\.0\.0/ },
  { id: 'wildcard-connect-src',
    re: /connect-src[^;"']*(?:\*|https?:(?![a-z])|wss?:(?![a-z]))/,
    codeOnly: true },
  { id: 'plaintext-ws-endpoint',
    // ws:// to anything that is not loopback (wss placeholder
    // relay.invalid is fail-closed by design and allowed).
    re: /\bws:\/\/(?!127\.0\.0\.1|localhost|\[::1\])[a-z0-9.-]+/i,
    codeOnly: true },
  { id: 'lint-eval', re: /\beval\s*\(/, codeOnly: true },
  { id: 'lint-function-ctor', re: /\bnew\s+Function\s*\(/, codeOnly: true },
  { id: 'lint-innerhtml-assign', re: /\.innerHTML\s*=(?!=)/, codeOnly: true },
  { id: 'lint-document-write', re: /\bdocument\.write\s*\(/, codeOnly: true },
  { id: 'lint-shell-true', re: /\bshell\s*:\s*true\b/, codeOnly: true },
];

// Shipped code only for lint sinks: src modules, the portal
// generator (its output is the single-file portal), and the
// inscription page. Legacy prototypes and test/tool fixtures are
// still secret/endpoint scanned, just not lint-sink scanned.
function isCodeFile(rel) {
  return rel.startsWith('src/') || rel === 'tools/build-website.mjs' ||
    rel === 'website/inscription.html';
}

function allowed(rel, rule) {
  return ALLOW.some((a) => a.file === rel && (a.rule === '*' || a.rule === rule));
}

// Scan one file's text. Returns [{file, rule, line}] — never echoes
// the matched secret itself into logs/reports.
export function scanText(rel, text) {
  const findings = [];
  const lines = String(text).split('\n');
  for (const rule of RULES) {
    if (rule.codeOnly && !isCodeFile(rel)) continue;
    if (allowed(rel, rule.id)) continue;
    lines.forEach((line, i) => {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(line)) !== null) {
        if (rule.valueGroup && PLACEHOLDER.test(m[rule.valueGroup])) continue;
        // Comments naming a sink to forbid it are not the sink.
        if (rule.codeOnly && /^\s*(?:\/\/|\*|#)/.test(line)) continue;
        findings.push({ file: rel, rule: rule.id, line: i + 1 });
        if (!rule.re.global) break;
      }
    });
  }
  return findings;
}

export function scanTree(root) {
  const findings = [];
  let scanned = 0;
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const rel = relative(root, full).split(sep).join('/');
      const st = statSync(full);
      if (st.isDirectory()) {
        if (!SKIP_DIRS.has(name)) walk(full);
        continue;
      }
      if (SKIP_FILES.has(rel)) continue;
      if (!TEXT_EXT.test(name) && !NO_EXT_OK.test(rel)) continue;
      if (st.size > 2_000_000) continue;
      scanned++;
      findings.push(...scanText(rel, readFileSync(full, 'utf8')));
    }
  };
  walk(root);
  return { findings, scanned };
}

const isMain = process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(process.argv[2] ||
    join(fileURLToPath(new URL('.', import.meta.url)), '..'));
  const { findings, scanned } = scanTree(root);
  if (findings.length) {
    console.error(`security-scan FAIL: ${findings.length} finding(s) in ${scanned} files`);
    for (const f of findings)
      console.error(`  ${f.file}:${f.line} [${f.rule}]`);
    console.error('Remove the credential/endpoint/sink; never commit it. ' +
      'If a secret was ever committed, rotate it — deletion is not enough.');
    process.exit(1);
  }
  console.log(`security-scan PASS: ${scanned} files, 0 findings`);
}
