import type { LinkInfo, Me } from '@kwek/shared';
import { USERNAME_PATTERN } from '@kwek/shared';
import type { CreateDeviceSelector, DevicePreferences, StartWith } from '../contracts.ts';
import { ApiFailure, type Api } from '../net/api.ts';
import { h } from '../ui/dom.ts';
import { field, form, newPasswordField, required } from './form.ts';
import { profileFields } from './profile.ts';
import type { OpenedLink } from './state.ts';

/** One full page. `destroy` stops whatever it still runs. */
export interface Screen {
  element: HTMLElement;
  destroy?(): void;
}

function screen(title: string, ...children: (Node | string | null)[]): Screen {
  return {
    element: h(
      'main',
      { class: 'screen' },
      h(
        'div',
        { class: 'card' },
        h('header', { class: 'brand' }, h('img', { src: '/duck.svg', alt: '' }), 'Kwek'),
        h('h1', { tabindex: -1 }, title),
        ...children,
      ),
    ),
  };
}

export const button = (text: string, onClick: () => void, kind = '') =>
  h('button', { type: 'button', class: `button ${kind}`, onClick }, text);

/** A page with only a message and perhaps buttons. */
export function messageScreen(title: string, text: string, ...actions: HTMLElement[]): Screen {
  return screen(
    title,
    h('p', { role: 'status' }, text),
    actions.length > 0 ? h('div', { class: 'actions' }, ...actions) : null,
  );
}

export function unreachableScreen(text: string, onRetry: () => void): Screen {
  return messageScreen('Kwek is not answering', text, button('Try again', onRetry, 'primary'));
}

export function signInScreen(options: { api: Api; onSignedIn(me: Me): void }): Screen {
  const username = field({
    label: 'Username',
    check: required('Fill in your username.'),
    input: { name: 'username', autocomplete: 'username' },
  });
  const password = field({
    label: 'Password',
    check: required('Fill in your password.'),
    input: { type: 'password', name: 'password', autocomplete: 'current-password' },
  });
  const picture = h('img', { class: 'welcome', src: '/art/welcome.png', alt: '' });
  picture.addEventListener('error', () => picture.remove());

  const page = screen(
    'Come on in',
    h('p', {}, 'Walk around the office and talk to whoever is near you.'),
    form(
      {
        submit: 'Sign in',
        onSubmit: async () => {
          options.onSignedIn(
            await options.api.signIn(username.input.value.trim(), password.input.value),
          );
        },
        onError: (error) => {
          if (error instanceof ApiFailure && error.code === 'wrong-credentials') {
            password.input.value = '';
            password.input.focus();
          }
          return false;
        },
      },
      username.element,
      password.element,
    ),
    h(
      'p',
      { class: 'hint' },
      'No account yet, or forgot your password? Ask an administrator of your team for a link.',
    ),
  );
  page.element.querySelector('.card')!.prepend(picture);
  return page;
}

/** For both links: an invitation makes an account, a reset link only sets a password. */
export function linkScreen(options: {
  api: Api;
  link: OpenedLink;
  info: LinkInfo;
  /** Somebody who is signed in here already, which accepting ends. */
  signedInAs: Me | null;
  onSignedIn: (me: Me) => void;
}): Screen {
  const { api, info, signedInAs, onSignedIn } = options;
  const { token } = options.link;
  const password = newPasswordField(
    info.kind === 'invitation' ? 'Choose a password' : 'New password',
  );
  const warning = signedInAs
    ? h(
        'p',
        { class: 'notice warning' },
        `This browser is signed in as ${signedInAs.displayName}. Going on signs that account out here.`,
      )
    : null;

  if (info.kind === 'reset') {
    return screen(
      'Choose a new password',
      h('p', {}, 'You are then signed out everywhere else.'),
      warning,
      form(
        {
          submit: 'Save and sign in',
          onSubmit: async () => onSignedIn(await api.acceptReset(token, password.input.value)),
        },
        h(
          'div',
          { class: 'field' },
          h('label', { for: 'reset-username' }, 'Username'),
          h('input', {
            id: 'reset-username',
            autocomplete: 'username',
            readonly: true,
            value: info.username,
          }),
        ),
        password.element,
      ),
    );
  }

  const username = field({
    label: 'Choose a username',
    hint: 'You sign in with it. 2 to 32 letters, digits, dots, dashes or underscores.',
    check: (value) =>
      USERNAME_PATTERN.test(value.trim())
        ? ''
        : 'Use 2 to 32 letters, digits, dots, dashes or underscores. Start with a letter or digit.',
    input: { name: 'username', autocomplete: 'username', maxlength: 32 },
  });
  return screen(
    'Welcome to the team',
    h('p', {}, 'You are invited to Kwek, the office where you walk up to people to talk.'),
    warning,
    form(
      {
        submit: 'Create my account',
        onSubmit: async () =>
          onSignedIn(
            await api.acceptInvitation(token, username.input.value.trim(), password.input.value),
          ),
        onError: (error) => {
          if (!(error instanceof ApiFailure) || error.code !== 'username-taken') return false;
          username.setError('Somebody already uses that username. Choose another one.');
          username.input.focus();
          return true;
        },
      },
      username.element,
      password.element,
    ),
  );
}

/** The last stop before the office: who you are and what is on (FR-2, FR-3). */
export function joinScreen(options: {
  me: Me;
  devices: DevicePreferences;
  createDeviceSelector: CreateDeviceSelector;
  /** Runs inside the click, so that it may start sound. */
  onClickEnter: () => void;
  onEnter: (
    change: { displayName?: string; avatar?: number } | null,
    start: StartWith,
  ) => Promise<void>;
  onSignOut: () => void;
}): Screen {
  const profile = profileFields(options.me);
  const start = new Set<'microphone' | 'camera'>();
  const toggle = (kind: 'microphone' | 'camera', label: string) => {
    const state = h('span', { class: 'switch-state', 'aria-hidden': 'true' }, 'Off');
    return h(
      'label',
      { class: 'switch' },
      h('input', {
        type: 'checkbox',
        role: 'switch',
        class: 'visually-hidden',
        name: kind,
        autocomplete: 'off',
        onChange: (event: Event) => {
          const on = (event.target as HTMLInputElement).checked;
          if (on) start.add(kind);
          else start.delete(kind);
          state.textContent = on ? 'On' : 'Off';
        },
      }),
      h('span', { class: 'switch-label' }, label),
      h('span', { class: 'switch-track', 'aria-hidden': 'true' }),
      state,
    );
  };
  // Made only while it is open: it asks for access, and closing it ends its tests (FR-39).
  let selector: ReturnType<CreateDeviceSelector> | null = null;
  const closeSelector = () => {
    selector?.destroy();
    selector?.element.remove();
    selector = null;
  };
  const deviceSection = h(
    'details',
    {
      class: 'devices',
      onToggle: () => {
        closeSelector();
        if (!deviceSection.open) return;
        selector = options.createDeviceSelector({
          devices: options.devices,
          kinds: ['audioinput', 'audiooutput', 'videoinput'],
        });
        deviceSection.append(selector.element);
      },
    },
    h('summary', {}, 'Choose and test your devices'),
  );

  const enter = form(
    {
      submit: 'Enter the office',
      class: 'form join',
      onSubmit: () => {
        options.onClickEnter();
        return options.onEnter(profile.change(), start);
      },
    },
    h('div', { class: 'join-part' }, ...profile.elements),
    h(
      'div',
      { class: 'join-part' },
      h(
        'fieldset',
        {},
        h('legend', {}, 'Turn on when you enter'),
        toggle('microphone', 'Microphone'),
        toggle('camera', 'Camera'),
        h('p', { class: 'hint' }, 'You can also leave both off and turn them on later.'),
      ),
      deviceSection,
    ),
  );
  const page = screen(
    `Hello, ${options.me.displayName}`,
    enter,
    button('Sign out', options.onSignOut, 'quiet'),
  );
  page.element.classList.add('wide');
  page.destroy = closeSelector;
  return page;
}

/** Kwek is open in another tab, browser or device (FR-5, FR-43). It holds no map and no devices. */
export function alreadyOpenScreen(options: {
  sameBrowser: boolean;
  vacant: boolean;
  onUseHere: () => void;
}): Screen {
  if (options.vacant) {
    return messageScreen(
      'The other Kwek has closed',
      'You can come in here now. Your microphone and camera start off.',
      button('Enter the office', options.onUseHere, 'primary'),
    );
  }
  return messageScreen(
    'Kwek is already open',
    options.sameBrowser
      ? 'You are in the office in another tab or window of this browser. You can go on there, or move here. Moving keeps your place, with your microphone and camera off.'
      : 'You are in the office in another browser or on another device. You can go on there, or move here. Moving keeps your place, with your microphone and camera off.',
    button('Use Kwek here', options.onUseHere, 'primary'),
  );
}

export function fullScreen(onRetry: () => void): Screen {
  return messageScreen(
    'The office is full',
    'All 30 places are taken. Try again when somebody has left.',
    button('Try again', onRetry, 'primary'),
  );
}

export function signedOutScreen(onSignIn: () => void): Screen {
  return messageScreen(
    'You are signed out',
    'Kwek no longer uses your microphone or camera. See you soon.',
    button('Sign in', onSignIn, 'primary'),
  );
}
