import { MAX_DISPLAY_NAME, type Me } from '@kwek/shared';
import type { Api } from '../net/api.ts';
import { h } from '../ui/dom.ts';
import { avatarEditor } from './avatar-editor.ts';
import { openDialog } from './dialog.ts';
import { field, form, newPasswordField, required } from './form.ts';
import { ApiFailure } from '../net/api.ts';

/** Display name and avatar (FR-2, FR-72), for the join screen and the profile dialog. */
export function profileFields(me: Me): {
  elements: HTMLElement[];
  /** What differs from the account, or null when nothing does. */
  change(): { displayName?: string; avatar?: number } | null;
} {
  const name = field({
    label: 'Your name',
    hint: `Shown above your avatar. Up to ${MAX_DISPLAY_NAME} characters.`,
    check: required('Fill in the name that your colleagues will see.'),
    input: {
      name: 'display-name',
      value: me.displayName,
      maxlength: MAX_DISPLAY_NAME,
      autocomplete: 'nickname',
      autocapitalize: 'words',
    },
  });

  const editor = avatarEditor(me.avatar);

  return {
    elements: [name.element, editor.element],
    change() {
      const avatar = editor.value();
      const displayName = name.input.value.trim();
      if (displayName === me.displayName && avatar === me.avatar) return null;
      return { displayName, avatar };
    },
  };
}

export function openProfile(options: { api: Api; me: Me; onSaved(me: Me): void }): void {
  const { api, me } = options;
  const profile = profileFields(me);
  const details = form(
    {
      submit: 'Save',
      onSubmit: async () => {
        const change = profile.change();
        if (change) options.onSaved(await api.updateMe(change));
        dialog.close();
      },
    },
    ...profile.elements,
  );

  const current = field({
    label: 'Current password',
    check: required('Fill in your current password.'),
    input: { type: 'password', name: 'current-password', autocomplete: 'current-password' },
  });
  const next = newPasswordField('New password');
  const changed = h('p', { class: 'notice good', role: 'status', hidden: true });
  const password: HTMLFormElement = form(
    {
      submit: 'Change password',
      onSubmit: async () => {
        changed.hidden = true;
        await api.changePassword(current.input.value, next.input.value);
        password.reset();
        changed.textContent = 'Your password is changed. Other browsers are signed out.';
        changed.hidden = false;
      },
      onError: (error) => {
        if (!(error instanceof ApiFailure) || error.code !== 'wrong-credentials') return false;
        current.setError('This is not your current password.');
        current.input.focus();
        return true;
      },
    },
    // Lets password managers find the right entry.
    h('input', {
      class: 'visually-hidden',
      tabindex: -1,
      'aria-hidden': 'true',
      autocomplete: 'username',
      readonly: true,
      value: me.username,
    }),
    current.element,
    next.element,
  );

  const dialog = openDialog({
    title: 'Your profile',
    content: [
      h('p', { class: 'hint' }, `You sign in as ${me.username}.`),
      details,
      h('section', { class: 'part' }, h('h3', {}, 'Change your password'), changed, password),
    ],
  });
}
