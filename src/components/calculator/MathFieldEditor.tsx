import { useEffect, useImperativeHandle, useRef } from 'react';
import type { Ref } from 'react';
import { MathfieldElement } from './mathlive';

export interface MathFieldHandle {
  /** Insert LaTeX at the caret, placing the caret in the first empty slot. */
  insert: (latex: string) => void;
  /** Replace the whole formula. */
  setValue: (latex: string) => void;
  /** Empty the formula and focus the field. */
  clear: () => void;
  focus: () => void;
}

interface MathFieldEditorProps {
  initialValue?: string;
  ariaLabel: string;
  className?: string;
  onChange: (latex: string) => void;
  onSubmit: () => void;
  ref?: Ref<MathFieldHandle>;
}

const HIDDEN_INTERNALS = `
  .ML__toggles,
  .ML__virtual-keyboard-toggle,
  .ML__menu-toggle { display: none !important; }
  .ML__mathfield { outline: none !important; }
  :host {
    scrollbar-width: thin;
    scrollbar-color: var(--line-strong) transparent;
  }

  .calc-placeholder {
    color: var(--warn) !important;
    font-weight: 700;
    -webkit-text-stroke: 0.35px currentColor;
  }
`;

/**
 * Imperative wrapper around MathLive's `<math-field>`.
 *
 * The custom element is created and disposed by the effect so React Strict
 * Mode's double mounting is handled cleanly, and the page can insert symbols
 * into the live selection.
 */
export function MathFieldEditor({
  initialValue = '',
  ariaLabel,
  className,
  onChange,
  onSubmit,
  ref,
}: MathFieldEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<MathfieldElement | null>(null);
  const fitFieldRef = useRef<() => void>(() => {});
  const onChangeRef = useRef(onChange);
  const onSubmitRef = useRef(onSubmit);
  const ariaLabelRef = useRef(ariaLabel);
  const initialValueRef = useRef(initialValue);

  useEffect(() => {
    onChangeRef.current = onChange;
    onSubmitRef.current = onSubmit;
    ariaLabelRef.current = ariaLabel;
    fieldRef.current?.setAttribute('aria-label', ariaLabel);
  }, [onChange, onSubmit, ariaLabel]);

  useImperativeHandle(
    ref,
    () => ({
      insert(latex: string) {
        const field = fieldRef.current;
        if (!field) return;
        field.insert(latex, {
          format: 'latex',
          selectionMode: 'placeholder',
          focus: true,
          scrollIntoView: true,
        });
        onChangeRef.current(readLatex(field));
        fitFieldRef.current();
      },
      setValue(latex: string) {
        const field = fieldRef.current;
        if (!field) return;
        // Used by the raw-LaTeX box: keep the user's source spelling instead
        // of replacing it with MathLive's normalized output mid-edit.
        field.setValue(latex, {
          format: 'latex',
          insertionMode: 'replaceAll',
          silenceNotifications: true,
        });
        fitFieldRef.current();
      },
      clear() {
        const field = fieldRef.current;
        if (!field) return;
        field.value = '';
        field.focus();
        onChangeRef.current('');
        fitFieldRef.current();
      },
      focus() {
        fieldRef.current?.focus();
      },
    }),
    [],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const field = new MathfieldElement({
      defaultMode: 'math',
      mathVirtualKeyboardPolicy: 'manual',
    });
    field.placeholderSymbol = '□';
    fieldRef.current = field;

    field.setAttribute('aria-label', ariaLabelRef.current);
    field.style.display = 'flex';
    field.style.alignItems = 'center';
    field.style.width = '100%';
    field.style.maxWidth = '100%';
    field.style.maxHeight = '180px';
    field.style.overflowX = 'auto';
    field.style.overflowY = 'auto';
    field.style.scrollbarWidth = 'thin';
    field.style.scrollbarColor = 'var(--line-strong) transparent';
    field.style.background = 'transparent';
    field.style.color = 'var(--ink)';
    // The global :focus-visible outline paints a heavy accent frame around the
    // field. The bordered wrapper is the focus affordance instead.
    field.style.outline = 'none';
    field.style.fontSize = 'clamp(20px, 2.2vw, 26px)';
    field.style.lineHeight = '1.3';
    field.style.minHeight = '64px';
    field.style.padding = '0';
    field.style.margin = '0';
    field.style.setProperty('--caret-color', 'var(--accent)');
    field.style.setProperty('--selection-background-color', 'var(--selection)');
    field.style.setProperty('--selection-color', 'var(--ink)');
    field.style.setProperty('--contains-highlight-background-color', 'var(--accent-soft)');
    field.style.setProperty('--contains-highlight-color', 'var(--ink)');
    field.style.setProperty('--text-font-family', 'var(--font-sans)');
    field.style.setProperty('--hue', '150');
    field.setAttribute('inputmode', 'text');
    field.setAttribute('lang', 'en');

    // MathLive lets a light-DOM <style> child be adopted by the shadow root;
    // use it to hide the built-in corner toggles (the palette replaces them).
    const internalStyle = document.createElement('style');
    internalStyle.textContent = HIDDEN_INTERNALS;
    field.appendChild(internalStyle);

    let fitFrame = 0;
    const cancelFit = () => {
      if (fitFrame) window.cancelAnimationFrame(fitFrame);
      fitFrame = 0;
    };
    // Fit long formulas inside the field instead of visually cutting them off.
    // The font is reset to the responsive base first, then shrunk in small
    // measured steps down to 12px. Truly enormous formulas still fall back to
    // the field's horizontal scrollbar.
    const scheduleFit = () => {
      cancelFit();
      fitFrame = window.requestAnimationFrame(() => {
        fitFrame = 0;
        const root = field.shadowRoot;
        const content = root?.querySelector<HTMLElement>('.ML__latex');
        if (!content) return;
        const base = Math.min(26, Math.max(20, window.innerWidth * 0.022));
        field.style.fontSize = `${base}px`;
        let size = base;
        for (let attempt = 0; attempt < 6; attempt += 1) {
          const available = field.clientWidth - 2;
          const width = Math.max(content.scrollWidth, content.getBoundingClientRect().width);
          if (!available || width <= available || size <= 12) break;
          size = Math.max(12, Math.floor(size * (available / width) * 0.97));
          field.style.fontSize = `${size}px`;
        }
      });
    };
    fitFieldRef.current = scheduleFit;

    const handleInput = () => {
      onChangeRef.current(readLatex(field));
      scheduleFit();
    };
    const handleSubmit = () => onSubmitRef.current();
    const handleEscape = () => field.blur();
    const handlePaste = () => window.setTimeout(handleInput, 0);

    field.addEventListener('input', handleInput);
    field.addEventListener('change', handleInput);
    field.addEventListener('calculator-submit', handleSubmit);
    field.addEventListener('calculator-escape', handleEscape);
    field.addEventListener('paste', handlePaste);

    host.appendChild(field);

    // Options and properties that require a mounted mathfield.
    field.smartFence = true;
    field.smartSuperscript = true;
    field.removeExtraneousParentheses = false;
    field.keybindings = [
      ...field.keybindings,
      { key: 'enter', command: ['dispatchEvent', 'calculator-submit', 0] },
      { key: 'escape', command: ['dispatchEvent', 'calculator-escape', 0] },
    ];
    if (initialValueRef.current) field.value = initialValueRef.current;
    scheduleFit();

    const handleResize = () => scheduleFit();
    window.addEventListener('resize', handleResize);

    // Keep the empty-slot □ in the warm theme colour, at a bolder weight.
    // MathLive renders it as a plain .ML__cmr span, so tag only that glyph.
    let placeholderObserver: MutationObserver | null = null;
    let placeholderFrame = 0;
    const attachPlaceholderStyling = () => {
      const root = field.shadowRoot;
      if (!root) {
        placeholderFrame = window.requestAnimationFrame(attachPlaceholderStyling);
        return;
      }

      // MathLive's hidden keyboard sink ships with inputmode="none" because its
      // own virtual keyboard is normally used. We hide that keyboard, so expose
      // the native mobile keyboard instead. Text mode gives the normal Latin
      // alphabet keyboard needed for variables, functions and operators.
      const keyboardSink = root.querySelector<HTMLElement>('[part="keyboard-sink"]');
      if (keyboardSink) {
        keyboardSink.setAttribute('inputmode', 'text');
        keyboardSink.setAttribute('lang', 'en');
        keyboardSink.setAttribute('enterkeyhint', 'done');
      }

      const placeholderSymbol = field.placeholderSymbol;
      const markPlaceholders = () => {
        for (const span of root.querySelectorAll<HTMLElement>('.ML__cmr')) {
          span.classList.toggle('calc-placeholder', span.textContent === placeholderSymbol);
        }
      };
      markPlaceholders();
      placeholderObserver = new MutationObserver(markPlaceholders);
      placeholderObserver.observe(root, { childList: true, subtree: true });
    };
    attachPlaceholderStyling();

    return () => {
      cancelFit();
      if (placeholderFrame) window.cancelAnimationFrame(placeholderFrame);
      placeholderObserver?.disconnect();
      fitFieldRef.current = () => {};
      window.removeEventListener('resize', handleResize);
      field.removeEventListener('input', handleInput);
      field.removeEventListener('change', handleInput);
      field.removeEventListener('calculator-submit', handleSubmit);
      field.removeEventListener('calculator-escape', handleEscape);
      field.removeEventListener('paste', handlePaste);
      field.remove();
      fieldRef.current = null;
    };
    // Created once: callbacks, label and initial value are read through refs.
  }, []);

  return (
    <div
      ref={hostRef}
      className={className}
      onClick={() => fieldRef.current?.focus()}
    />
  );
}

/**
 * The mathfield's value getter without empty placeholders. Using the
 * placeholder-free format means a half-finished `\frac{}{}` becomes an
 * invalid expression the calculator reports, rather than a parse surprise.
 */
function readLatex(field: MathfieldElement): string {
  return field.getValue('latex-without-placeholders');
}
