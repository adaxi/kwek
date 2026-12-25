# Administration

Run the commands in the folder of Kwek on the computer or server where it runs.

## Create the first administrator

```sh
docker compose exec app node packages/server/src/admin-cli.ts create-admin
```

This prints a link that creates one administrator. It works once, for 7 days. Open it yourself and do not save it in a file. Use the command again if every administrator has lost their password.

Everyone else is invited from **Menu**, **Administration** in the office. Administrators also make links there for people who forgot their password.

## When someone leaves the team

Disable or delete their account in **Menu**, **Administration**. That removes them from the office within 5 seconds, ends the links they made, and frees their desk.

## Give people a desk

Administrators can assign, swap and release desks in **Menu**, **Administration**. That page also lists all decorations, and can take away all of one person or of one group at once.

## Choose the time zone

It is day and night in the office at the real time of one time zone, at first Europe/Brussels. Change it in **Menu**, **Administration**.

## Update

First [make a backup](#back-up-and-restore). Then run:

```sh
git pull
docker compose pull
docker compose up -d
```

The first command updates the settings and scripts and keeps your `.env`. The second gets the newest published image of Kwek. There is no published image for ARM: on such a server, use `docker compose pull --ignore-buildable` and `docker compose build --pull` instead of the second command.

Do this at least once a month, also without a new version of Kwek. The image is published again every week, with security fixes for the software Kwek runs on. The version of LiveKit is fixed in `compose.yaml`, so new versions of it come with new versions of Kwek.

Everyone returns by themselves within a few seconds. They start at the entrance, with microphone and camera off if they were in a private area.

When the log says that the database was made by another version of Kwek, see [Start again with empty accounts](#start-again-with-empty-accounts).

## Back up and restore

Keep backups outside the folder of Kwek, so that they are never copied or published with it:

```sh
mkdir -p -m 700 ~/kwek-backups
sh deploy/backup.sh ~/kwek-backups/kwek-$(date +%F).db
```

A backup holds the accounts, claimed desks and decorations. Kwek keeps running while you make one. It contains usernames and protected passwords, so keep it as safe as a password file, together with a copy of `.env`. Copy both to a safe place other than the server.

To restore a backup:

```sh
sh deploy/restore.sh ~/kwek-backups/kwek-2026-12-24.db
```

This signs everyone out. A backup only fits the version of Kwek that made it.

## Start again with empty accounts

Some updates need this, because accounts are not moved to a new kind of database yet. The update of 24 December 2026, with sitting and dancing, is one of them.

> [!CAUTION]
> This deletes all accounts and claimed desks.

```sh
docker compose down
docker volume rm kwek_kwek-data
docker compose up -d
```

Then [create the first administrator](#create-the-first-administrator) and invite everyone again.

## Stop

`docker compose down` stops Kwek and keeps the accounts. Adding `-v` **deletes all accounts**.
