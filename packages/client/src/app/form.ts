import { MAX_PASSWORD, MIN_PASSWORD } from '@kwek/shared';
import { h } from '../ui/dom.ts';
import { errorText } from './messages.ts';

let count = 0;
export const uniqueId = (name: string) => `${name}-${++count}`;

export interface Field {
  element: HTMLElement;
  input: HTMLInputElement;
  setError(text: string): void;
}

export interface FieldOptions {
  label: string;
  hint?: string;
  /** Returns what is wrong, or an empty string. Runs when the form is sent. */
  check?: (value: string) => string;
  /** Attributes of the input. */
  input: Record<string, string | number | boolean>;
}

const checks = new WeakMap<HTMLInputElement, () => boolean>();

/** Label, input, hint and error message, tied together for screen readers. */
export function field({ label, hint, check, input: attributes }: FieldOptions): Field {
  const id = uniqueId('field');
  const input = h('input', {
    id,
    autocapitalize: 'none',
    spellcheck: 'false',
    'aria-describedby': `${id}-hint ${id}-error`,
    ...attributes,
  });
  const error = h('p', { id: `${id}-error`, class: 'error' });
  const setError = (text: string) => {
    error.textContent = text;
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };
  input.addEventListener('input', () => setError(''));
  checks.set(input, () => {
    const text = check?.(input.value) ?? '';
    setError(text);
    return text === '';
  });

  const isPassword = attributes.type === 'password';
  const element = h(
    'div',
    { class: 'field' },
    h('label', { for: id }, label),
    isPassword ? h('div', { class: 'password' }, input, showToggle(input)) : input,
    h('p', { id: `${id}-hint`, class: 'hint' }, hint),
    error,
  );
  return { element, input, setError };
}

function showToggle(input: HTMLInputElement): HTMLButtonElement {
  const button = h(
    'button',
    {
      type: 'button',
      class: 'button quiet',
      'aria-pressed': 'false',
      'aria-label': 'Show password',
      onClick: () => {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.textContent = show ? 'Hide' : 'Show';
        button.setAttribute('aria-pressed', String(show));
      },
    },
    'Show',
  );
  return button;
}

export function newPasswordField(label: string): Field {
  return field({
    label,
    hint: `At least ${MIN_PASSWORD} characters. A few random words work well.`,
    check: (value) =>
      value.length < MIN_PASSWORD
        ? `Use at least ${MIN_PASSWORD} characters. You have ${value.length}.`
        : '',
    input: {
      type: 'password',
      name: 'new-password',
      autocomplete: 'new-password',
      maxlength: MAX_PASSWORD,
    },
  });
}

export const required = (text: string) => (value: string) => (value.trim() === '' ? text : '');

export interface FormOptions {
  /** The text of the send button. */
  submit: string;
  onSubmit(): Promise<void>;
  /** Return true when the error is already shown at a field. */
  onError?(error: unknown): boolean;
  class?: string;
}

/** A form that checks its fields, cannot be sent twice, and shows what went wrong. */
export function form(options: FormOptions, ...children: (Node | null)[]): HTMLFormElement {
  const problem = h('p', { class: 'error', role: 'alert' });
  const button = h('button', { class: 'button primary' }, options.submit);
  const element = h(
    'form',
    {
      class: options.class ?? 'form',
      novalidate: true,
      onSubmit: (event: SubmitEvent) => {
        event.preventDefault();
        if (!button.disabled) void send();
      },
    },
    ...children,
    problem,
    button,
  );

  async function send(): Promise<void> {
    problem.textContent = '';
    const wrong = [...element.querySelectorAll('input')].filter(
      (input) => checks.get(input)?.() === false,
    );
    if (wrong[0]) {
      wrong[0].focus();
      return;
    }
    button.disabled = true;
    try {
      await options.onSubmit();
    } catch (error) {
      if (!options.onError?.(error)) problem.textContent = errorText(error);
    } finally {
      button.disabled = false;
    }
  }
  return element;
}
