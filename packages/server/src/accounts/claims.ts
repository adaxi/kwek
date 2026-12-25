import type { DatabaseSync } from 'node:sqlite';
import type { Claim, ClaimStore } from '../contracts.ts';
import { transaction } from './database.ts';

export function createClaimStore(db: DatabaseSync): ClaimStore {
  return {
    all() {
      return db
        .prepare(
          `SELECT area_id AS areaId, user_id AS userId, display_name AS ownerName
           FROM claims JOIN users ON users.id = user_id ORDER BY area_id`,
        )
        .all()
        .map((row) => ({ ...row }) as unknown as Claim);
    },

    claim(areaId, userId) {
      // Both columns are unique, so the database settles simultaneous claims (P-6).
      const { changes } = db
        .prepare('INSERT OR IGNORE INTO claims (area_id, user_id, claimed_at) VALUES (?, ?, ?)')
        .run(areaId, userId, Date.now());
      if (changes) return 'ok';
      const own = db.prepare('SELECT 1 FROM claims WHERE user_id = ?').get(userId);
      return own ? 'already-own-one' : 'taken';
    },

    release(areaId, userId) {
      const { changes } = db
        .prepare('DELETE FROM claims WHERE area_id = ? AND user_id = ?')
        .run(areaId, userId);
      return changes > 0;
    },

    assign(changes) {
      const owner = db.prepare('SELECT user_id AS id FROM claims WHERE area_id = ?');
      const own = db.prepare('SELECT 1 FROM claims WHERE user_id = ?');
      const remove = db.prepare('DELETE FROM claims WHERE area_id = ?');
      const add = db.prepare('INSERT INTO claims (area_id, user_id, claimed_at) VALUES (?, ?, ?)');
      return transaction(db, () => {
        if (changes.some(({ desk, from }) => (owner.get(desk)?.id ?? null) !== from)) return false;
        // Everybody leaves first, so that two people can swap.
        const before = changes.filter(({ from }) => from !== null);
        for (const { desk } of before) remove.run(desk);
        if (changes.some(({ to }) => to !== null && own.get(to))) {
          for (const { desk, from } of before) add.run(desk, from, Date.now());
          return false;
        }
        for (const { desk, to } of changes) if (to !== null) add.run(desk, to, Date.now());
        return true;
      });
    },

    keepOnly(areaIds) {
      db.prepare('DELETE FROM claims WHERE area_id NOT IN (SELECT value FROM json_each(?))').run(
        JSON.stringify(areaIds),
      );
    },
  };
}
