import type { Account, Desk, DeskChange } from '@kwek/shared';
import { ApiFailure, type Api } from '../net/api.ts';
import { h } from '../ui/dom.ts';
import { openDialog } from './dialog.ts';
import { form, uniqueId } from './form.ts';
import { errorText } from './messages.ts';

/** The four groups of the office map (FR-66), 8 desks each. */
const NEAR = ['Oak room', 'Fern room and Linden hall', 'Willow room', 'Birch room'];
const GROUP = 8;

const numberOf = ({ name }: Desk) => Number(/\d+$/.exec(name)?.[0] ?? 0);

export function groupDesks(desks: Desk[]): { title: string; desks: Desk[] }[] {
  const sorted = desks.toSorted((a, b) => numberOf(a) - numberOf(b));
  return NEAR.map((near, i) => ({ near, desks: sorted.slice(i * GROUP, (i + 1) * GROUP) }))
    .filter((group) => group.desks.length > 0)
    .map(({ near, desks }) => ({
      title: `${desks[0]!.name} to ${numberOf(desks.at(-1)!)}, near ${near}`,
      desks,
    }));
}

interface Someone {
  id: string;
  displayName: string;
}

export interface Plan {
  changes: DeskChange[];
  /** What changes for whom (FR-94). */
  text: string;
  /** Two people have a desk, so they can also swap. */
  canSwap: boolean;
}

/** What it takes to give a desk to someone, or to nobody. Null when nothing changes. */
export function planDesk(
  desks: readonly Desk[],
  desk: Desk,
  person: Someone | null,
  swap: boolean,
): Plan | null {
  const { owner } = desk;
  if ((owner?.id ?? null) === (person?.id ?? null)) return null;
  const change: DeskChange = { desk: desk.id, from: owner?.id ?? null, to: person?.id ?? null };
  if (!person) {
    return {
      changes: [change],
      text: `${owner!.displayName} has no desk after this, and anyone can claim ${desk.name}.`,
      canSwap: false,
    };
  }
  const old = desks.find((item) => item.owner?.id === person.id);
  if (!old) {
    return {
      changes: [change],
      text: owner
        ? `${person.displayName} gets ${desk.name}. ${owner.displayName} has no desk after this.`
        : `${person.displayName} gets ${desk.name}.`,
      canSwap: false,
    };
  }
  const swaps = owner !== null && swap;
  const moves = `${person.displayName} moves from ${old.name} to ${desk.name}.`;
  return {
    changes: [change, { desk: old.id, from: person.id, to: swaps ? owner.id : null }],
    text: !owner
      ? `${moves} ${old.name} becomes free.`
      : swaps
        ? `${moves} ${owner.displayName} gets ${old.name}.`
        : `${moves} ${owner.displayName} has no desk after this, and ${old.name} becomes free.`,
    canSwap: owner !== null,
  };
}

/** Asks who gets a desk, or which desk someone gets. Resolves when the dialog is closed. */
export async function manageDesk(options: {
  api: Api;
  /** One of these two is fixed; the administrator chooses the other. */
  desk?: string;
  person?: string;
}): Promise<void> {
  const { api } = options;
  let desks: Desk[] = [];
  let people: Account[] = [];
  const load = async () => {
    [desks, people] = await Promise.all([api.desks(), api.accounts()]);
    desks.sort((a, b) => numberOf(a) - numberOf(b));
    people = people
      .filter((person) => !person.disabled)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  };

  const id = uniqueId('desk');
  const select = h('select', { id, onChange: () => update() });
  const swap = h('input', {
    type: 'checkbox',
    role: 'switch',
    class: 'visually-hidden',
    autocomplete: 'off',
    checked: true,
    onChange: () => update(),
  });
  const swapState = h('span', { class: 'switch-state', 'aria-hidden': 'true' });
  const swapRow = h(
    'label',
    { class: 'switch', hidden: true },
    swap,
    h('span', { class: 'switch-label' }, 'Swap their desks'),
    h('span', { class: 'switch-track', 'aria-hidden': 'true' }),
    swapState,
  );
  const result = h('p', { class: 'notice', 'aria-live': 'polite' });
  let plan: Plan | null = null;

  function fill(): void {
    const chosen = select.value;
    const fixed = desks.find((desk) => desk.id === options.desk);
    if (options.person === undefined) {
      select.replaceChildren(
        h('option', { value: '' }, 'Nobody, so anyone can claim it'),
        ...people.map((person) => {
          const has = person.area && person.id !== fixed?.owner?.id;
          return h(
            'option',
            { value: person.id },
            person.displayName + (has ? ` (now has ${person.area!.name})` : ''),
          );
        }),
      );
      select.value = fixed?.owner?.id ?? '';
    } else {
      select.replaceChildren(
        h('option', { value: '' }, 'No desk'),
        ...desks.map(({ id, name, owner }) =>
          h('option', { value: id }, name + (owner ? ` (${owner.displayName})` : ' (free)')),
        ),
      );
      select.value = desks.find(({ owner }) => owner?.id === options.person)?.id ?? '';
    }
    if (chosen !== '' && [...select.options].some(({ value }) => value === chosen)) {
      select.value = chosen;
    }
  }

  function makePlan(): Plan | null {
    const person = people.find((item) => item.id === (options.person ?? select.value)) ?? null;
    if (options.person === undefined) {
      const desk = desks.find((item) => item.id === options.desk);
      return desk ? planDesk(desks, desk, person, swap.checked) : null;
    }
    const own = desks.find((item) => item.owner?.id === options.person);
    // Without a desk is the same as giving theirs to nobody.
    if (select.value === '') return own ? planDesk(desks, own, null, false) : null;
    const desk = desks.find((item) => item.id === select.value);
    return desk && person ? planDesk(desks, desk, person, swap.checked) : null;
  }

  function update(): void {
    plan = makePlan();
    result.textContent = plan?.text ?? 'Nothing changes yet.';
    swapRow.hidden = !plan?.canSwap;
    swapState.textContent = swap.checked ? 'On' : 'Off';
    const save = element.querySelector<HTMLButtonElement>('.button.primary');
    if (save) save.disabled = plan === null;
  }

  const element = form(
    {
      submit: 'Change',
      onSubmit: async () => {
        if (!plan) return;
        try {
          await api.changeDesks(plan.changes);
        } catch (error) {
          // It shows how it is now, with the choice that was made (FR-99).
          if (error instanceof ApiFailure && ['desk-changed', 'not-found'].includes(error.code)) {
            await load();
            fill();
            update();
          }
          throw error;
        }
        dialog.close();
      },
    },
    h(
      'div',
      { class: 'field' },
      h('label', { for: id }, options.person === undefined ? 'Who gets this desk?' : 'Which desk?'),
      select,
    ),
    swapRow,
    result,
  );

  let title = 'Desk';
  let problem = '';
  try {
    await load();
    title =
      (options.person === undefined
        ? desks.find((desk) => desk.id === options.desk)?.name
        : people.find((person) => person.id === options.person)?.displayName) ?? title;
  } catch (error) {
    problem = errorText(error);
  }
  let closed = () => {};
  const done = new Promise<void>((resolve) => (closed = resolve));
  const dialog = openDialog({
    title,
    content: problem ? [h('p', { class: 'notice problem', role: 'alert' }, problem)] : [element],
    onClose: () => closed(),
  });
  fill();
  update();
  select.focus();
  return done;
}
