import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_TIME_ZONE, TIME_ZONES, type Settings } from '@kwek/shared';
import type { SettingsStore } from '../contracts.ts';

export function createSettingsStore(db: DatabaseSync): SettingsStore {
  return {
    read(): Settings {
      const row = db.prepare("SELECT value FROM settings WHERE name = 'timeZone'").get();
      const timeZone = row?.value as string | undefined;
      return { timeZone: timeZone && isTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE };
    },
    write({ timeZone }: Settings) {
      db.prepare("INSERT OR REPLACE INTO settings (name, value) VALUES ('timeZone', ?)").run(
        timeZone,
      );
    },
  };
}

export const isTimeZone = (name: string): boolean => Object.hasOwn(TIME_ZONES, name);
