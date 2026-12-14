#!/usr/bin/env node
/**
 * Verify that every `t(english, chinese)` call in src/ carries a complete
 * bilingual pair.
 *
 * The UI resolves copy with `t(english, chinese)`. A missing or empty argument
 * silently renders an untranslated or blank string, and `tsc` cannot catch an
 * empty literal. This script parses every `src/**\/*.{ts,tsx}` file with the
 * TypeScript parser (no regex heuristics over comments/strings) and reports:
 *
 *   - `t()` calls that do not pass both the English and Chinese arguments;
 *   - empty or whitespace-only literal arguments;
 *   - calls with more than two arguments.
 *
 * Spread calls such as `t(...pair)` are the supported way to resolve a dynamic
 * `[english, chinese]` tuple and are allowed.
 *
 * Usage: node scripts/check-i18n.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(ROOT, 'src');

function collectSourceFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(?:ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

function unwrap(expression) {
  let current = expression;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isTypeAssertionExpression(current) ||
    ts.isNonNullExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

/** Text of a plain string/template literal, or null when the value is dynamic. */
function literalText(expression) {
  const node = unwrap(expression);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
}

function analyzeCall(node, sourceFile, relativeFile, issues) {
  const args = node.arguments;
  const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  const snippet = node.getText(sourceFile).replace(/\s+/g, ' ').slice(0, 90);
  const loc = { file: relativeFile, line: position.line + 1, column: position.character + 1 };
  const report = (message) => issues.push({ ...loc, message, snippet });

  // `t(...pair)` resolves a dynamic [english, chinese] tuple; nothing static to check.
  if (args.length === 1 && ts.isSpreadElement(args[0])) return;

  if (args.length === 0) {
    report('t() called without English/Chinese arguments');
    return;
  }
  if (args.length === 1) {
    const literal = literalText(args[0]);
    if (literal !== null || ts.isTemplateExpression(unwrap(args[0]))) {
      report('missing Chinese translation: t() was called with only the English argument');
    } else {
      report('t() expects two arguments (english, chinese)');
    }
    return;
  }
  if (args.length > 2) {
    report(`t() received ${args.length} arguments; expected (english, chinese)`);
  }

  const [englishArg, chineseArg] = args;
  const english = literalText(englishArg);
  const chinese = literalText(chineseArg);
  if (english !== null && english.trim() === '') {
    report('empty English translation string');
  }
  if (chinese !== null && chinese.trim() === '') {
    report('empty Chinese translation string');
  }
}

function main() {
  const files = collectSourceFiles(SRC_DIR);
  const issues = [];
  let calls = 0;

  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const relativeFile = path.relative(ROOT, file);
    const sourceFile = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );

    const visit = (node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 't'
      ) {
        calls += 1;
        analyzeCall(node, sourceFile, relativeFile, issues);
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }

  issues.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column);

  if (issues.length > 0) {
    console.error(
      `[i18n] Found ${issues.length} translation issue(s) across ${files.length} files (${calls} t() calls):`,
    );
    for (const issue of issues) {
      console.error(`  ✗ ${issue.file}:${issue.line}:${issue.column} ${issue.message}`);
      console.error(`      ${issue.snippet}`);
    }
    console.error(
      "\nEvery t() call needs both an English and a Chinese string: t('English', '中文').",
    );
    process.exit(1);
  }

  console.log(
    `[i18n] OK: ${calls} t() calls in ${files.length} files all have complete EN/ZH pairs.`,
  );
}

main();
