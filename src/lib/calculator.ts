import type { ComputeEngine, Expression } from '@cortex-js/compute-engine';

/**
 * Exact-arithmetic evaluation and equation solving for the calculator tool.
 *
 * The Compute Engine is the only compute path: JavaScript numbers are never
 * used for the result. They are only used as sort keys when ordering roots
 * (the displayed values always come from the symbolic engine).
 *
 * The engine is loaded with a dynamic import so the route shell (MathLive and
 * the UI) can paint before the multi-megabyte symbolic engine arrives. The
 * promise is cached, so the cost is paid once per session.
 */

/**
 * Lifecycle of the lazily imported symbolic engine. The route never loads it
 * on entry: `idle` stays until a user intent calls `preloadCalculatorEngine`
 * or `calculate`.
 */
export type CalculatorEngineStatus = 'idle' | 'loading' | 'ready' | 'failed';

let enginePromise: Promise<ComputeEngine> | null = null;
let engineStatus: CalculatorEngineStatus = 'idle';

function loadEngine(): Promise<ComputeEngine> {
  if (!enginePromise) {
    engineStatus = 'loading';
    enginePromise = import('@cortex-js/compute-engine')
      .then((module) => {
        const engine = new module.ComputeEngine();
        engineStatus = 'ready';
        return engine;
      })
      .catch((error: unknown) => {
        // Allow a later attempt to retry after a transient chunk-load failure.
        enginePromise = null;
        engineStatus = 'failed';
        throw error;
      });
  }
  return enginePromise;
}

/**
 * Start downloading and instantiating the symbolic engine ahead of an
 * evaluation the user has shown intent to run. Call this from a pointer,
 * keyboard or focus handler — never on route entry. Resolves when the engine
 * is ready; never rejects.
 */
export async function preloadCalculatorEngine(): Promise<void> {
  try {
    await loadEngine();
  } catch {
    // A failed preload is retried by the next explicit evaluation.
  }
}

/** Current lazy-load state of the symbolic engine. */
export function getCalculatorEngineStatus(): CalculatorEngineStatus {
  return engineStatus;
}

/** Whether the engine chunk has finished loading (not required for results). */
export function isCalculatorEngineReady(): boolean {
  return engineStatus === 'ready';
}

/** Maximum number of LaTeX characters accepted from the editor. */
export const MAX_INPUT_LENGTH = 1200;

/** Results longer than this cannot be typeset reasonably; we show a notice. */
const MAX_DISPLAY_LATEX = 2400;

/** Hard cap so a pathological equation cannot produce thousands of rows. */
const MAX_SOLUTIONS = 12;

/** A plain-text copy longer than this is not offered. */
const MAX_COPY_LENGTH = 2000;

export type CalculatorErrorCode =
  | 'empty'
  | 'too-long'
  | 'invalid'
  | 'unsupported-relation'
  | 'no-unknown'
  | 'multiple-unknowns'
  | 'unsolvable'
  | 'unsupported'
  | 'undefined'
  | 'infinite'
  | 'too-large'
  | 'internal';

export interface CalculatorSolution {
  /** Typeset form of the root (exact when the engine found one). */
  exactLatex: string;
  /** Decimal / high-precision approximation when it adds information. */
  approxLatex: string | null;
  /** Copy-friendly ASCII form. */
  plain: string;
}

export interface CalculatorValueResult {
  kind: 'value';
  /** Typeset exact result; null when the expression is too large to typeset. */
  exactLatex: string | null;
  /** Typeset numeric approximation; null when it is identical or not useful. */
  approxLatex: string | null;
  /** Plain-text value for copying; null when it would be unreasonably long. */
  copyText: string | null;
  /** True when the result still contains free variables. */
  hasVariables: boolean;
  /** True when an exact result exists but is too long to display. */
  exactOmitted: boolean;
}

export interface CalculatorSolutionsResult {
  kind: 'solutions';
  /** The single unknown the equation was solved for. */
  variable: string;
  solutions: CalculatorSolution[];
  /**
   * `solved`: a finite list of roots (possibly empty is impossible here:
   * empty lists are normalized to `none`).
   * `none`: the equation has no solution.
   * `all`: the equation is an identity, every value is a solution.
   */
  state: 'solved' | 'none' | 'all';
  truncated: boolean;
  /** At least one root is complex. */
  complex: boolean;
  /** The equation contains a periodic function of the unknown (principal roots). */
  principal: boolean;
  /** Plain-text solutions for copying; null when not applicable. */
  copyText: string | null;
}

export interface CalculatorErrorResult {
  kind: 'error';
  code: CalculatorErrorCode;
  /** Optional diagnostic detail: a parser error code or a list of unknowns. */
  detail?: string;
}

export type CalculatorResult =
  CalculatorValueResult | CalculatorSolutionsResult | CalculatorErrorResult;

type MathJson = unknown;

const RELATION_OPERATORS = new Set([
  'Equal',
  'NotEqual',
  'Less',
  'Greater',
  'LessEqual',
  'GreaterEqual',
]);

const PERIODIC_OPERATORS = new Set(['Sin', 'Cos', 'Tan', 'Cot', 'Sec', 'Csc']);

function jsonStringValue(value: MathJson): string | null {
  return typeof value === 'string' ? value : null;
}

function topLevelOperator(expression: Expression): string | null {
  const json = expression.json as MathJson;
  if (!Array.isArray(json) || json.length === 0) return null;
  return jsonStringValue(json[0]);
}

function firstErrorCode(expression: Expression): string | undefined {
  const error = expression.errors[0];
  if (!error) return undefined;
  const json = error.json as MathJson;
  if (!Array.isArray(json)) return undefined;
  const raw = jsonStringValue(json[1]);
  if (!raw) return undefined;
  return raw.replace(/^'+|'+$/g, '');
}

function containsString(value: MathJson, target: string): boolean {
  if (typeof value === 'string') return value === target;
  if (Array.isArray(value)) return value.some((item) => containsString(item, target));
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, MathJson>).some((item) =>
      containsString(item, target),
    );
  }
  return false;
}

function containsTrigOf(value: MathJson, symbol: string): boolean {
  if (Array.isArray(value)) {
    const head = jsonStringValue(value[0]);
    if (head && PERIODIC_OPERATORS.has(head) && containsString(value.slice(1), symbol)) {
      return true;
    }
    return value.some((item) => containsTrigOf(item, symbol));
  }
  return false;
}

function isArbitraryConstant(expression: Expression): boolean {
  return topLevelOperator(expression) === 'ArbitraryConstant';
}

/** Sort key for a root: finite real roots sort ascending, complex roots keep order. */
function rootSortKey(expression: Expression): number | null {
  try {
    const numeric = expression.N();
    if (!numeric.isNumber || numeric.isNaN || numeric.isInfinity) return null;
    const value = numeric.valueOf();
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** Higher-precision typeset approximation of a root, when it adds information. */
function rootApproximation(expression: Expression): string | null {
  try {
    const numeric = expression.N();
    if (!numeric.isNumber || numeric.isNaN || numeric.isInfinity) return null;
    // Only real roots benefit from a decimal form; `i` and complex roots are
    // already exact and a decimal approximation of them adds noise.
    const value = numeric.valueOf();
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const candidate = numeric.latex;
    if (!candidate || candidate.length > MAX_DISPLAY_LATEX) return null;
    return candidate === expression.latex ? null : candidate;
  } catch {
    return null;
  }
}

export type AngleMode = 'rad' | 'deg';

const ANGLE_FUNCTIONS = new Set(['Sin', 'Cos', 'Tan', 'Cot', 'Sec', 'Csc']);
const INVERSE_ANGLE_FUNCTIONS = new Set([
  'Arcsin',
  'Arccos',
  'Arctan',
  'Arccot',
  'Arcsec',
  'Arccsc',
]);

/**
 * Rebuild a MathJSON tree so unitless trigonometry is interpreted in degrees.
 * Trig arguments are scaled by π/180; inverse trig outputs are scaled back by
 * 180/π. Hyperbolic functions are dimensionless and are left alone.
 */
function convertAnglesToDegrees(json: MathJson): MathJson {
  if (!Array.isArray(json) || json.length === 0) return json;
  const [operator, ...args] = json;
  const convertedArgs = args.map(convertAnglesToDegrees);

  if (typeof operator === 'string' && ANGLE_FUNCTIONS.has(operator) && convertedArgs.length > 0) {
    return [
      operator,
      ['Multiply', convertedArgs[0], ['Divide', 'Pi', 180]],
      ...convertedArgs.slice(1),
    ];
  }
  if (
    typeof operator === 'string' &&
    INVERSE_ANGLE_FUNCTIONS.has(operator) &&
    convertedArgs.length > 0
  ) {
    return ['Multiply', [operator, ...convertedArgs], ['Divide', 180, 'Pi']];
  }
  return [operator, ...convertedArgs];
}

function applyAngleMode(
  engine: ComputeEngine,
  expression: Expression,
  angleMode: AngleMode,
): Expression {
  if (angleMode === 'rad') return expression;
  try {
    const converted = engine.expr(convertAnglesToDegrees(expression.json as MathJson) as never);
    return converted.isValid ? converted : expression;
  } catch {
    return expression;
  }
}

function solveEquation(expression: Expression): CalculatorResult {
  if (topLevelOperator(expression) !== 'Equal') {
    return { kind: 'error', code: 'unsupported-relation' };
  }

  const unknowns = [...expression.unknowns];
  if (unknowns.length === 0) return { kind: 'error', code: 'no-unknown' };
  if (unknowns.length > 1) {
    return { kind: 'error', code: 'multiple-unknowns', detail: unknowns.join(', ') };
  }

  const variable = unknowns[0];
  let raw: unknown;
  try {
    raw = expression.solve(variable);
  } catch {
    return { kind: 'error', code: 'unsolvable' };
  }

  if (!Array.isArray(raw)) return { kind: 'error', code: 'unsolvable' };
  const roots = raw.filter((item): item is Expression => Boolean(item));

  if (roots.length === 1 && isArbitraryConstant(roots[0])) {
    return {
      kind: 'solutions',
      variable,
      solutions: [],
      state: 'all',
      truncated: false,
      complex: false,
      principal: false,
      copyText: null,
    };
  }

  if (roots.length === 0) {
    return {
      kind: 'solutions',
      variable,
      solutions: [],
      state: 'none',
      truncated: false,
      complex: false,
      principal: false,
      copyText: null,
    };
  }

  const truncated = roots.length > MAX_SOLUTIONS;
  const visibleRoots = truncated ? roots.slice(0, MAX_SOLUTIONS) : roots;
  const ordered: Array<{ solution: CalculatorSolution; sortKey: number | null }> = [];
  let complex = false;
  let skipped = false;

  for (const root of visibleRoots) {
    if (!root.isValid) {
      skipped = true;
      continue;
    }
    const exactLatex = root.latex;
    if (exactLatex.length > MAX_DISPLAY_LATEX) {
      skipped = true;
      continue;
    }
    if (containsString(root.json as MathJson, 'Complex')) complex = true;
    ordered.push({
      solution: { exactLatex, approxLatex: rootApproximation(root), plain: root.toString() },
      sortKey: rootSortKey(root),
    });
  }

  if (ordered.length === 0) return { kind: 'error', code: 'unsolvable' };

  ordered.sort((a, b) => {
    if (a.sortKey !== null && b.sortKey !== null) return a.sortKey - b.sortKey;
    if (a.sortKey !== null) return -1;
    if (b.sortKey !== null) return 1;
    return 0;
  });

  const solutions = ordered.map((item) => item.solution);
  const copyLines = solutions.map((solution) => `${variable} = ${solution.plain}`);
  const copyText = copyLines.join('\n');
  const principal = containsTrigOf(expression.json as MathJson, variable);

  return {
    kind: 'solutions',
    variable,
    solutions,
    state: 'solved',
    truncated: truncated || skipped,
    complex,
    principal,
    copyText: copyText.length <= MAX_COPY_LENGTH ? copyText : null,
  };
}

function evaluateExpression(expression: Expression): CalculatorResult {
  let evaluated: Expression;
  try {
    evaluated = expression.evaluate();
  } catch {
    return { kind: 'error', code: 'internal' };
  }

  if (!evaluated.isValid) {
    return { kind: 'error', code: 'unsupported', detail: firstErrorCode(evaluated) };
  }
  if (evaluated.isNaN) return { kind: 'error', code: 'undefined' };
  if (evaluated.isInfinity) return { kind: 'error', code: 'infinite' };

  const exactLatex = evaluated.latex;
  const approx = (() => {
    try {
      const numeric = evaluated.N();
      if (!numeric.isNumber || numeric.isNaN || numeric.isInfinity) return null;
      const candidate = numeric.latex;
      if (!candidate || candidate === exactLatex || candidate.length > MAX_DISPLAY_LATEX) {
        return null;
      }
      return candidate;
    } catch {
      return null;
    }
  })();

  const exactTooLong = exactLatex.length > MAX_DISPLAY_LATEX;
  if (exactTooLong && !approx) return { kind: 'error', code: 'too-large' };

  const exactPlain = evaluated.toString();
  const approxPlain = (() => {
    try {
      return evaluated.N().toString();
    } catch {
      return '';
    }
  })();
  const plainCandidate = exactTooLong ? approxPlain : exactPlain;
  const copyText =
    plainCandidate.length > 0 && plainCandidate.length <= MAX_COPY_LENGTH ? plainCandidate : null;

  return {
    kind: 'value',
    exactLatex: exactTooLong ? null : exactLatex,
    approxLatex: approx,
    copyText,
    hasVariables: evaluated.unknowns.length > 0,
    exactOmitted: exactTooLong,
  };
}

/**
 * Evaluate an expression, or solve it when it is an equation containing `=`.
 *
 * Never throws: invalid input and unsupported expressions come back as an
 * error result so the UI always has something localized to render. The engine
 * is loaded on demand, so the first call also resolves the lazy chunk.
 */
export async function calculate(
  latex: string,
  angleMode: AngleMode = 'rad',
): Promise<CalculatorResult> {
  const input = latex.trim();
  if (input.length === 0) return { kind: 'error', code: 'empty' };
  if (input.length > MAX_INPUT_LENGTH) return { kind: 'error', code: 'too-long' };

  let engine: ComputeEngine;
  try {
    engine = await loadEngine();
  } catch {
    return { kind: 'error', code: 'internal' };
  }

  let parsed: Expression;
  try {
    parsed = engine.parse(input);
  } catch {
    return { kind: 'error', code: 'invalid' };
  }

  if (!parsed.isValid) {
    return { kind: 'error', code: 'invalid', detail: firstErrorCode(parsed) };
  }

  const operator = topLevelOperator(parsed);
  // Only a relation at the top level is an equation. A plain "=" inside a
  // subscript such as \sum_{i=1}^{6} must not switch the calculator into
  // solving mode.
  const declaresEquation = operator !== null && RELATION_OPERATORS.has(operator);
  const activeExpression = applyAngleMode(engine, parsed, angleMode);
  if (declaresEquation) return solveEquation(activeExpression);

  return evaluateExpression(activeExpression);
}

/**
 * Lightweight equation check for the button label. It looks for a top-level
 * "=" only, so "\sum_{i=1}^{6}" is still treated as a value.
 */
export function looksLikeEquation(latex: string): boolean {
  let braceDepth = 0;
  let bracketDepth = 0;
  for (let index = 0; index < latex.length; index += 1) {
    const char = latex[index];
    if (char === '\\') {
      index += 1;
      continue;
    }
    if (char === '{') braceDepth += 1;
    else if (char === '}' && braceDepth > 0) braceDepth -= 1;
    else if (char === '[') bracketDepth += 1;
    else if (char === ']' && bracketDepth > 0) bracketDepth -= 1;
    else if (char === '=' && braceDepth === 0 && bracketDepth === 0) return true;
  }
  return false;
}
