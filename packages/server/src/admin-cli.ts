import {
  backupDatabase,
  createInvitation,
  openDatabase,
  restoreDatabase,
} from './accounts/index.ts';

/*
 * Commands for whoever runs the server. In Docker:
 *   docker compose exec app node packages/server/src/admin-cli.ts create-admin
 */
const USAGE = `Usage: node packages/server/src/admin-cli.ts <command>

  create-admin     Print a link that creates an administrator. It works once, for 7 days.
  backup <file>    Copy all accounts to a new file. Kwek can keep running.
  restore <file>   Replace all accounts with those from a backup. Stop Kwek first.
                   The old accounts are kept in <database>.before-restore.

Settings: DATABASE_PATH (default /data/kwek.db) and, for create-admin, PUBLIC_ORIGIN.`;

async function run([command, file, ...rest]: string[]): Promise<string> {
  const path = process.env.DATABASE_PATH || '/data/kwek.db';
  if (command === 'create-admin' && file === undefined) {
    const setting = process.env.PUBLIC_ORIGIN?.split(',')[0]?.trim();
    if (!setting) throw new Error('PUBLIC_ORIGIN is missing. See .env.example.');
    const publicOrigin = new URL(setting).origin;
    const db = openDatabase(path);
    try {
      const options = { publicOrigin, role: 'admin', createdBy: null, now: Date.now() } as const;
      const { url } = createInvitation(db, options);
      return `Open this link to create an administrator. It works once, for 7 days:\n${url}`;
    } finally {
      db.close();
    }
  }
  if (command === 'backup' && file && !rest.length) {
    await backupDatabase(path, file);
    return `Saved all accounts in ${file}.`;
  }
  if (command === 'restore' && file && !rest.length) {
    restoreDatabase(path, file);
    return 'Restored the accounts. Everyone has to sign in again. You can start Kwek now.';
  }
  throw new Error(USAGE);
}

try {
  console.log(await run(process.argv.slice(2)));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
