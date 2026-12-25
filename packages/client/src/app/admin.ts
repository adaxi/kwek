import { TIME_ZONES, type Account, type Desk, type Invitation, type NewLink } from '@kwek/shared';
import type { Api } from '../net/api.ts';
import type { Space } from '../net/space.ts';
import { h } from '../ui/dom.ts';
import { objectsSection } from './admin-objects.ts';
import { groupDesks, manageDesk } from './admin-desks.ts';
import { confirmDialog, openDialog } from './dialog.ts';
import { uniqueId } from './form.ts';
import { errorText, formatDate } from './messages.ts';

/** People, invitations and settings, for administrators (FR-22, FR-24 to FR-26, FR-60, FR-90 to FR-99, FR-115). */
export function openAdministration(options: { api: Api; selfId: string; space: Space }): void {
  const { api, selfId, space } = options;
  const problem = h('p', { class: 'notice problem', role: 'alert', hidden: true });
  const invitationLink = h('div', { 'aria-live': 'polite' });
  const invitations = h('ul', { class: 'list' });
  const people = h('ul', { class: 'list people' }, h('li', {}, 'Loading…'));
  const peopleTitle = h('h3', {}, 'People');

  /** What the server has; empty until it answered. */
  let timeZone = '';
  const zoneId = uniqueId('time-zone');
  const zoneSelect = h('select', { id: zoneId, disabled: true });
  const zoneTime = h('p', { class: 'hint', 'aria-live': 'polite' });

  const deskList = h('div', { class: 'desks' }, h('p', {}, 'Loading…'));
  const deskTitle = h('h3', {}, 'Desks');

  const objects = objectsSection(space);

  const dialog = openDialog({
    title: 'Administration',
    onClose: () => objects.destroy(),
    class: 'administration',
    content: [
      problem,
      h(
        'section',
        {},
        h('h3', {}, 'Invitations'),
        h('p', { class: 'hint' }, 'A link lets one person make an account, within 7 days.'),
        action('Create an invitation link', 'primary', async () => {
          invitationLink.replaceChildren(
            linkBox('Send this link to the person you invite.', await api.createInvitation()),
          );
          await loadInvitations();
        }),
        invitationLink,
        invitations,
      ),
      h('section', { class: 'part' }, peopleTitle, people),
      h('section', { class: 'part' }, deskTitle, deskList),
      objects.element,
      h(
        'section',
        { class: 'part' },
        h('h3', {}, 'Office'),
        h(
          'div',
          { class: 'field' },
          h('label', { for: zoneId }, 'Time zone'),
          zoneSelect,
          h('p', { class: 'hint' }, 'Day and night in the office follow the time in this place.'),
          zoneTime,
        ),
      ),
    ],
  });
  void run(loadInvitations);
  void run(loadPeople);
  void run(loadDesks);
  void run(async () => showTimeZone((await api.settings()).timeZone));
  zoneSelect.addEventListener('change', () => {
    const chosen = zoneSelect.value;
    zoneSelect.disabled = true;
    void run(async () => showTimeZone((await api.updateSettings({ timeZone: chosen })).timeZone))
      // After a refusal the list shows what the office still has.
      .finally(() => showTimeZone(timeZone));
  });

  function showTimeZone(name: string): void {
    timeZone = name;
    if (name === '') return;
    if (zoneSelect.options.length === 0) {
      const names = Object.keys(TIME_ZONES).sort();
      zoneSelect.append(
        ...names.map((value) => h('option', { value }, value.replaceAll('_', ' '))),
      );
    }
    zoneSelect.value = name;
    zoneSelect.disabled = false;
    zoneTime.textContent = `It is now ${officeTime(name)} in the office.`;
  }

  function showProblem(text: string): void {
    problem.textContent = text;
    problem.hidden = text === '';
  }

  async function run(work: () => Promise<void>): Promise<void> {
    showProblem('');
    try {
      await work();
    } catch (error) {
      showProblem(errorText(error));
    }
  }

  /** A button that cannot be pressed twice while it works. */
  function action(text: string, kind: string, work: () => Promise<void>): HTMLButtonElement {
    const button = h(
      'button',
      {
        type: 'button',
        class: `button ${kind}`,
        onClick: () => {
          button.disabled = true;
          void run(work).finally(() => (button.disabled = false));
        },
      },
      text,
    );
    return button;
  }

  async function loadInvitations(): Promise<void> {
    const open = await api.invitations();
    invitations.replaceChildren(...open.map(invitationItem));
  }

  function invitationItem(invitation: Invitation): HTMLElement {
    return h(
      'li',
      { class: 'invitation' },
      h(
        'div',
        {},
        h('div', {}, `Made on ${formatDate(invitation.createdAt)}`),
        h('div', { class: 'hint' }, `Works until ${formatDate(invitation.expiresAt)}`),
      ),
      action('Withdraw', '', async () => {
        await api.revokeInvitation(invitation.id);
        invitationLink.replaceChildren();
        await loadInvitations();
      }),
    );
  }

  async function loadPeople(): Promise<void> {
    const accounts = await api.accounts();
    accounts.sort((a, b) => a.displayName.localeCompare(b.displayName));
    peopleTitle.textContent = `People (${accounts.length})`;
    people.replaceChildren(...accounts.map(personItem));
  }

  /** The two lists show each other's changes. */
  async function desksChanged(): Promise<void> {
    if (dialog.open) await Promise.all([loadPeople(), loadDesks()]);
  }

  async function loadDesks(): Promise<void> {
    const desks = await api.desks();
    const taken = desks.filter((desk) => desk.owner).length;
    deskTitle.textContent = `Desks (${taken} of ${desks.length} taken)`;
    deskList.replaceChildren(
      ...groupDesks(desks).map(({ title, desks }) =>
        h('section', {}, h('h4', {}, title), h('ul', { class: 'list' }, ...desks.map(deskItem))),
      ),
    );
  }

  function deskItem({ id, name, owner }: Desk): HTMLElement {
    const change = action(owner ? 'Change' : 'Assign', '', async () => {
      await manageDesk({ api, desk: id });
      await desksChanged();
      deskList.querySelector<HTMLElement>(`[data-desk="${id}"]`)?.focus();
    });
    change.dataset.desk = id;
    change.setAttribute('aria-label', owner ? `Change who has ${name}` : `Assign ${name}`);
    return h(
      'li',
      {},
      h('strong', {}, name),
      h('span', { class: owner ? '' : 'hint' }, owner?.displayName ?? 'Free'),
      change,
    );
  }

  function personItem(account: Account): HTMLElement {
    const { id, displayName: name, area } = account;
    const self = id === selfId;
    const link = h('div', { 'aria-live': 'polite' });
    /** Confirms if there is a question, makes the change and shows the list as it is now. */
    const change = (
      text: string,
      kind: string,
      work: () => Promise<unknown>,
      question?: { title: string; text: string },
    ) =>
      action(text, kind, async () => {
        if (question && !(await confirmDialog({ ...question, action: text }))) return;
        try {
          await work();
        } finally {
          // Also after a refusal, which often means that this list was out of date.
          if (dialog.open) await desksChanged();
          people.querySelector<HTMLElement>(`#account-${id} summary`)?.focus();
        }
      });

    return h(
      'li',
      { id: `account-${id}` },
      h(
        'div',
        { class: 'person' },
        h('strong', {}, name),
        self && h('span', { class: 'tag' }, 'You'),
        account.role === 'admin' && h('span', { class: 'tag admin' }, 'Administrator'),
        account.disabled && h('span', { class: 'tag off' }, 'Disabled'),
      ),
      h('p', { class: 'hint' }, area ? `${account.username} · ${area.name}` : account.username),
      h(
        'details',
        {},
        h('summary', { 'aria-label': `Change the account of ${name}` }, 'Change'),
        h(
          'div',
          { class: 'actions' },
          action('Make a password reset link', '', async () => {
            link.replaceChildren(
              linkBox(
                `Send this link to ${name}. It sets a new password.`,
                await api.createResetLink(id),
              ),
            );
          }),
          account.role === 'admin'
            ? change(
                'Remove administrator rights',
                '',
                () => api.updateAccount(id, { role: 'member' }),
                {
                  title: self
                    ? 'Give up your administrator rights?'
                    : `Change the role of ${name}?`,
                  text: self
                    ? 'You can no longer open this page. Another administrator can give the rights back.'
                    : `${name} can no longer invite people or change accounts.`,
                },
              )
            : change('Make administrator', '', () => api.updateAccount(id, { role: 'admin' }), {
                title: `Make ${name} an administrator?`,
                text: `${name} can then invite people and change every account, including yours.`,
              }),
          !account.disabled &&
            action(area ? 'Change desk' : 'Give a desk', '', async () => {
              await manageDesk({ api, person: id });
              await desksChanged();
              people.querySelector<HTMLElement>(`#account-${id} summary`)?.focus();
            }),
          account.disabled
            ? change('Enable account', '', () => api.updateAccount(id, { disabled: false }))
            : change('Disable account', '', () => api.updateAccount(id, { disabled: true }), {
                title: `Disable ${self ? 'your own account' : name}?`,
                text: `${self ? 'You leave' : `${name} leaves`} the office at once and cannot sign in until an administrator enables the account.${area ? ' The desk is released.' : ''}`,
              }),
          change('Delete account', 'danger', () => api.deleteAccount(id), {
            title: `Delete ${self ? 'your own account' : name}?`,
            text: `The account${area ? ', with its desk,' : ''} is gone for good. This cannot be undone.`,
          }),
        ),
        link,
      ),
    );
  }
}

function officeTime(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone }).format();
  } catch {
    return 'an unknown time'; // A browser that does not know this time zone.
  }
}

/** A new link. It is shown only once, because the server does not keep it. */
function linkBox(text: string, link: NewLink): HTMLElement {
  const id = uniqueId('link');
  const input = h('input', { id, readonly: true, value: link.url, onFocus: () => input.select() });
  const copy = h(
    'button',
    {
      type: 'button',
      class: 'button primary',
      onClick: () => {
        // Absent when the page is not secure.
        const written = navigator.clipboard?.writeText(link.url) ?? Promise.reject(new Error());
        written.then(
          () => (copy.textContent = 'Copied'),
          // The browser forbids it. Focus selects the link, ready for the person to copy.
          () => input.focus(),
        );
      },
    },
    'Copy',
  );
  return h(
    'div',
    { class: 'notice good link-box field' },
    h('label', { for: id }, text),
    h('div', { class: 'copy' }, input, copy),
    h(
      'p',
      { class: 'hint' },
      `Copy it now: it is shown only once. It works one time, until ${formatDate(link.expiresAt)}.`,
    ),
  );
}
