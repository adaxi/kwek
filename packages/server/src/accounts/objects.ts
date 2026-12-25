import type { DatabaseSync } from 'node:sqlite';
import { DECORATIONS, toDeskSetup, type DeskSetup } from '@kwek/shared';
import type { ObjectStore } from '../contracts.ts';

export function createObjectStore(db: DatabaseSync): ObjectStore {
  return {
    decorations() {
      return db
        .prepare(
          `SELECT decorations.id, kind, x, y, user_id AS userId, display_name AS displayName
           FROM decorations LEFT JOIN users ON users.id = user_id ORDER BY decorations.id`,
        )
        .all()
        .map(({ id, kind, x, y, userId, displayName }) => ({
          id: id as number,
          kind: kind as string,
          x: x as number,
          y: y as number,
          by: userId ? { id: userId as string, displayName: displayName as string } : null,
        }))
        .filter(({ kind }) => Object.hasOwn(DECORATIONS, kind));
    },

    add(kind, x, y, userId) {
      const { changes } = db
        .prepare('INSERT OR IGNORE INTO decorations (kind, x, y, user_id) VALUES (?, ?, ?, ?)')
        .run(kind, x, y, userId);
      return changes > 0;
    },

    remove(ids) {
      db.prepare('DELETE FROM decorations WHERE id IN (SELECT value FROM json_each(?))').run(
        JSON.stringify(ids),
      );
    },

    setups() {
      const setups = new Map<string, DeskSetup>();
      for (const row of db.prepare('SELECT user_id AS id, setup FROM desk_setups').all()) {
        const setup = toDeskSetup(JSON.parse(row.setup as string));
        if (setup) setups.set(row.id as string, setup);
      }
      return setups;
    },

    setUp(userId, setup) {
      db.prepare('INSERT OR REPLACE INTO desk_setups (user_id, setup) VALUES (?, ?)').run(
        userId,
        JSON.stringify(setup),
      );
    },
  };
}
