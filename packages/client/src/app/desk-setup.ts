import { COMPUTERS, FIRST_SETUP, MAX_THINGS, THINGS, type DeskSetup } from '@kwek/shared';
import type { Space } from '../net/space.ts';
import { deskPicture, FRAMES, picture } from '../objects/pictures.ts';
import { h } from '../ui/dom.ts';
import { openDialog } from './dialog.ts';
import { form, uniqueId } from './form.ts';

/** The owner chooses what is on their desk (FR-106 to FR-108). */
export function openDeskSetup(space: Space): void {
  const saved = space.ownArea?.setup ?? FIRST_SETUP;
  let { computer } = saved;
  let things = [...saved.things];
  const setup = (): DeskSetup => ({ computer, things });

  const preview = h('div', { class: 'desk-preview' });
  const name = uniqueId('computer');
  const option = (
    type: 'radio' | 'checkbox',
    value: string,
    label: string,
    frame: string,
    onChange: (on: boolean) => void,
  ) => {
    const input = h('input', {
      type,
      class: 'visually-hidden',
      name: type === 'radio' ? name : null,
      value,
      autocomplete: 'off',
      onChange: () => {
        onChange(input.checked);
        update();
      },
    });
    const scale = FRAMES.get(frame)!.width > 30 ? 1.5 : 2;
    return {
      value,
      input,
      element: h('label', { class: 'avatar' }, input, picture(frame, scale), h('span', {}, label)),
    };
  };
  const computers = Object.entries(COMPUTERS).map(([key, label]) =>
    option('radio', key, label, `${key}-up-on`, () => (computer = key)),
  );
  const choices = Object.entries(THINGS).map(([key, label]) =>
    option('checkbox', key, label, `thing-${key}`, (on) => {
      things = things.filter((thing) => thing !== key);
      if (on) things.push(key);
    }),
  );
  const count = h('span', { class: 'hint', 'aria-live': 'polite' });

  function update(): void {
    preview.replaceChildren(deskPicture(setup(), 3));
    for (const { input, value } of computers) input.checked = value === computer;
    for (const { input, value } of choices) {
      input.checked = things.includes(value);
      input.disabled = !input.checked && things.length >= MAX_THINGS;
    }
    count.textContent = ` ${things.length} of ${MAX_THINGS}`;
  }

  const group = (title: Node[], items: { element: HTMLElement }[]) =>
    h(
      'fieldset',
      { class: 'avatar-choices' },
      h('legend', {}, ...title),
      h('div', { class: 'avatar-options objects' }, ...items.map(({ element }) => element)),
    );
  update();
  const dialog = openDialog({
    title: 'Your desk',
    content: [
      preview,
      form(
        {
          submit: 'Save',
          onSubmit: () => {
            space.setUpDesk(setup());
            dialog.close();
            return Promise.resolve();
          },
        },
        group([h('span', {}, 'Computer')], computers),
        group([h('span', {}, 'Things on it'), count], choices),
      ),
    ],
  });
}
