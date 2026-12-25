import { h } from '../ui/dom.ts';
import { uniqueId } from './form.ts';

/** Opens a dialog that removes itself when it closes. Escape and the cross close it. */
export function openDialog(options: {
  title: string;
  class?: string;
  content: Node[];
  onClose?(): void;
}): HTMLDialogElement {
  const id = uniqueId('dialog');
  const dialog = h(
    'dialog',
    { class: `dialog ${options.class ?? ''}`, 'aria-labelledby': id },
    h(
      'header',
      { class: 'dialog-header' },
      h('h2', { id }, options.title),
      h(
        'button',
        {
          type: 'button',
          class: 'icon-button quiet',
          'aria-label': 'Close',
          onClick: () => dialog.close(),
        },
        '✕',
      ),
    ),
    ...options.content,
  );
  // The map listens to keys on the window; typing here must not move the avatar.
  for (const type of ['keydown', 'keyup'] as const) {
    dialog.addEventListener(type, (event) => event.stopPropagation());
  }
  dialog.addEventListener('close', (event) => {
    if (event.target !== dialog) return;
    dialog.remove();
    options.onClose?.();
  });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/** Asks before something that cannot be undone, or that somebody else will notice. */
export function confirmDialog(options: {
  title: string;
  text: string;
  action: string;
}): Promise<boolean> {
  return new Promise((resolve) => {
    let confirmed = false;
    const dialog = openDialog({
      title: options.title,
      content: [
        h('p', {}, options.text),
        h(
          'div',
          { class: 'actions end' },
          h('button', { type: 'button', class: 'button', onClick: () => dialog.close() }, 'Cancel'),
          h(
            'button',
            {
              type: 'button',
              class: 'button danger',
              onClick: () => {
                confirmed = true;
                dialog.close();
              },
            },
            options.action,
          ),
        ),
      ],
      onClose: () => resolve(confirmed),
    });
  });
}

/** Closes everything that is open, when the screen behind it goes away. */
export function closeDialogs(): void {
  for (const dialog of document.querySelectorAll('dialog')) dialog.close();
}
