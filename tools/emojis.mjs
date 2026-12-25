// Makes packages/client/src/ui/emojis.json: the emojis of the picker with the words that find them
// (FR-70). The names come from emojibase-data (MIT licence). Run, with that package unpacked:
// node tools/emojis.mjs <folder of emojibase-data>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';

const output = new URL('../packages/client/src/ui/emojis.json', import.meta.url);
/** Newer ones are missing on many phones and computers that still work well. */
const NEWEST = 14;
const GROUPS = [
  ['Smileys', 0],
  ['People', 1],
  ['Animals and nature', 3],
  ['Food and drink', 4],
  ['Activities', 6],
  ['Travel and places', 5],
  ['Objects', 7],
  ['Symbols', 8],
  ['Flags', 9],
];

const all = JSON.parse(readFileSync(join(process.argv[2], 'en/data.json'), 'utf8'));
const groups = GROUPS.map(([name, group]) => ({
  name,
  emojis: all
    .filter((item) => item.group === group && item.version <= NEWEST)
    .sort((a, b) => a.order - b.order)
    // The server accepts only what is an emoji by itself.
    .filter((item) => /^\p{RGI_Emoji}$/v.test(item.emoji))
    .map((item) => {
      const words = (item.tags ?? []).filter((tag) => !item.label.includes(tag));
      return [item.emoji, item.label, words.join(' ')];
    }),
}));
writeFileSync(output, `${JSON.stringify(groups)}\n`);
process.stdout.write(
  groups.map(({ name, emojis }) => `${name}: ${emojis.length}`).join(', ') + '\n',
);
