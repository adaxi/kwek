import type { Me } from '@kwek/shared';
import { createDevicePreferences } from '../media/devices.ts';
import { Api, ApiFailure } from '../net/api.ts';
import type { SpaceStatus } from '../net/space.ts';
import { createDeviceSelector } from '../ui/device-selector.ts';
import { openAdministration } from './admin.ts';
import { closeDialogs } from './dialog.ts';
import { errorText } from './messages.ts';
import { Office } from './office.ts';
import { openProfile } from './profile.ts';
import {
  alreadyOpenScreen,
  button,
  fullScreen,
  joinScreen,
  linkScreen,
  messageScreen,
  signedOutScreen,
  signInScreen,
  unreachableScreen,
  type Screen,
} from './screens.ts';
import { entered, openInOtherTab, readLink, viewFor, type OpenedLink } from './state.ts';

/** Shows one screen at a time and decides which. */
export class App {
  readonly #root: HTMLElement;
  readonly #api = new Api();
  readonly #devices = createDevicePreferences();
  #screen: Screen | null = null;
  #entering: Screen | null = null;
  #office: Office | null = null;
  #me: Me | null = null;
  /** Goes up whenever the app starts over, so that late answers change nothing. */
  #run = 0;

  constructor(root: HTMLElement) {
    this.#root = root;
  }

  start(): void {
    // Opening a link in a tab that already shows Kwek changes only the part after the #.
    window.addEventListener('hashchange', () => {
      if (readLink(location.hash)) void this.#begin();
    });
    this.#api.onSignedOut.on(() => {
      if (this.#me) this.#showSignedOut();
    });
    void this.#begin();
  }

  async #begin(link = readLink(location.hash)): Promise<void> {
    // At once: the token must not stay in the address bar, the history or a screenshot.
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    this.#leaveOffice();
    this.#me = null;
    const run = ++this.#run;
    try {
      const me = await this.#whoAmI();
      if (run !== this.#run) return;
      if (link) {
        await this.#openLink(link, me, run);
      } else if (!me) {
        this.#showSignIn();
      } else {
        const skipJoin = entered.get() || (await openInOtherTab());
        if (run !== this.#run) return;
        this.#me = me;
        if (skipJoin) this.#makeOffice(me).enter();
        else this.#showJoin(me);
      }
    } catch (error) {
      if (run !== this.#run) return;
      this.#show(unreachableScreen(errorText(error), () => void this.#begin(link)));
    }
  }

  async #whoAmI(): Promise<Me | null> {
    try {
      return await this.#api.me();
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'signed-out') return null;
      throw error;
    }
  }

  async #openLink(link: OpenedLink, signedInAs: Me | null, run: number): Promise<void> {
    try {
      const info = await this.#api.inspectLink(link.token);
      if (run !== this.#run) return;
      this.#show(
        linkScreen({
          api: this.#api,
          link,
          info,
          signedInAs,
          onSignedIn: (me) => this.#signedIn(me),
        }),
      );
    } catch (error) {
      if (!(error instanceof ApiFailure) || error.code !== 'link-invalid') throw error;
      if (run !== this.#run) return;
      this.#show(
        messageScreen(
          'This link does not work',
          errorText(error),
          button('Go to Kwek', () => void this.#begin(), 'primary'),
        ),
      );
    }
  }

  #showSignIn(): void {
    entered.set(false);
    this.#show(signInScreen({ api: this.#api, onSignedIn: (me) => this.#signedIn(me) }));
  }

  #signedIn(me: Me): void {
    this.#me = me;
    entered.set(false);
    this.#showJoin(me);
  }

  #showJoin(me: Me): void {
    this.#show(
      joinScreen({
        me,
        devices: this.#devices,
        createDeviceSelector,
        onClickEnter: () => (this.#office ?? this.#makeOffice(me)).allowSound(),
        onEnter: async (change, start) => {
          const run = this.#run;
          if (change) this.#me = await this.#api.updateMe(change);
          if (run === this.#run) this.#office?.enter(start);
        },
        onSignOut: () => void this.#signOut(),
      }),
    );
  }

  #makeOffice(me: Me): Office {
    const isAdmin = me.role === 'admin';
    const office = new Office({
      devices: this.#devices,
      isAdmin,
      menu: [
        { label: 'Your profile', onSelect: () => this.#openProfile() },
        ...(isAdmin
          ? [
              {
                label: 'Administration',
                onSelect: () =>
                  openAdministration({ api: this.#api, selfId: me.id, space: office.space }),
              },
            ]
          : []),
        { label: 'Sign out', onSelect: () => void this.#signOut() },
      ],
      onStatus: (status) => this.#followStatus(office, status),
    });
    this.#office = office;
    return office;
  }

  #openProfile(): void {
    if (!this.#me) return;
    openProfile({ api: this.#api, me: this.#me, onSaved: (me) => (this.#me = me) });
  }

  #followStatus(office: Office, status: SpaceStatus): void {
    switch (viewFor(status)) {
      case 'entering':
        if (this.#entering && this.#entering === this.#screen) {
          // A first attempt has failed.
          this.#entering.element.querySelector('[role=status]')!.textContent =
            'Kwek is not answering yet. It keeps trying.';
        } else {
          this.#entering = messageScreen('Entering the office…', 'This takes only a moment.');
          this.#show(this.#entering);
        }
        break;
      case 'office':
        if (this.#screen?.element !== office.element) this.#show({ element: office.element });
        break;
      case 'already-open':
        if (status.kind !== 'occupied') break;
        this.#show(alreadyOpenScreen({ ...status, onUseHere: () => office.takeOver() }));
        break;
      case 'full':
        this.#show(fullScreen(() => office.retry()));
        break;
      case 'signed-out':
        this.#showSignedOut();
        break;
    }
  }

  async #signOut(): Promise<void> {
    this.#leaveOffice();
    this.#me = null;
    const run = ++this.#run;
    this.#show(messageScreen('Signing out…', 'This should take only a moment.'));
    try {
      await this.#api.signOut();
    } catch (error) {
      if (run !== this.#run) return;
      this.#show(
        unreachableScreen(
          `You are still signed in. ${errorText(error)}`,
          () => void this.#signOut(),
        ),
      );
      return;
    }
    if (run === this.#run) this.#showSignedOut();
  }

  #showSignedOut(): void {
    this.#run++;
    this.#me = null;
    this.#leaveOffice();
    entered.set(false);
    this.#show(signedOutScreen(() => void this.#begin()));
  }

  #leaveOffice(): void {
    const office = this.#office;
    this.#office = null;
    office?.destroy();
  }

  #show(screen: Screen): void {
    closeDialogs();
    this.#screen?.destroy?.();
    this.#screen = screen;
    this.#root.replaceChildren(screen.element);
    // Screen readers start at the title of the new page.
    screen.element.querySelector('h1')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
