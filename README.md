# Kwek

**A virtual office that your team hosts itself.** Walk up to a colleague to talk to them, and walk away when you are done.

![Colleagues talking in the garden of the office](docs/images/garden.png)

In a remote team, a quick question easily becomes a scheduled call. Kwek gives the team a shared place instead. You see who is there, and a conversation starts when you stand next to someone. It is made for one team of up to 30 people online, and runs in the browser.

Kwek runs on your own server. There is no subscription, and it does not record audio, video or where people have been.

**Status:** version 1 is built and passes its automatic tests in Chrome. Real phones, other browsers and a full working day with a team have not been tested yet.

## What you can do

- **Talk by walking.** Sound and video start when you come close to someone and stop when you leave.
- **Meet in private.** Only the people inside a meeting room can see and hear each other.
- **Share your screen** with the people you are talking to.
- **Have your own desk.** Claim one of the 32 desks, choose what is on it, and decide who may stay.
- **Find people.** See who is in the office, go straight to them, or wave to get their attention.
- **Be left alone.** Mark yourself as unavailable for a while.
- **Make it yours.** Design an avatar, decorate the office for a party, show an emoji, or dance.
- **Stay in control.** Accounts are by invitation only. Your microphone and camera are off until you turn them on.

## Screenshots

**A meeting in a private room**

![Three people with their cameras on in a meeting room](docs/images/meeting.png)

**Everyone in the office**

![The list of people, with buttons to wave and to go to someone](docs/images/people.png)

**Making an avatar**

![The avatar editor, with skin colours and hairstyles](docs/images/avatar.png)

**The whole office**

![Map with desks, meeting rooms, a kitchen and a garden](docs/images/office.png)

## Try it on your computer

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Docker Compose, and Git.

1. Download Kwek, copy the example settings and create a secret:

   ```sh
   git clone https://github.com/adaxi/kwek.git
   cd kwek
   cp .env.example .env
   openssl rand -hex 32
   ```

2. Open `.env` in a text editor. Put a `#` before the `COMPOSE_FILE` line that is active, and remove it from the one for only yourself. Then fill in these settings:

   ```sh
   COMPOSE_FILE=compose.yaml:compose.local.yaml
   SITE_ADDRESS=localhost
   NODE_IP=127.0.0.1
   LIVEKIT_API_SECRET=the secret from step 1
   ```

3. Start Kwek, and make a link for the first administrator:

   ```sh
   docker compose up -d
   docker compose exec app node packages/server/src/admin-cli.ts create-admin
   ```

4. Open the link and choose a username and password.

On a computer with an ARM processor, such as a newer Mac, use `docker compose up -d --build` in step 3. The published image is only for x86-64.

To meet yourself, invite a second person in **Menu**, **Administration**, and open that link in a private window.

Colleagues on the same network can join too: see [Let your network join](docs/deployment.md#let-your-network-join).

## Put it online safely

Follow the **[deployment guide](docs/deployment.md)**. It takes you through the installation on your own server step by step, with HTTPS, new secrets, a check from outside and a checklist.

Do not open the setup for your own computer or network to the internet, and do not copy the whole project folder to a server: it can contain passwords and backups.

## Use it

| To | Do this |
| --- | --- |
| Walk | Arrow keys or WASD, or tap a place on a phone |
| Run | Hold Shift, or tap twice |
| Sit | Walk onto a chair or sofa |
| Turn on your microphone or camera | M or V |
| See who is there | P |
| Zoom | Scroll wheel |
| See all keys | ? |

Everything else is in the bar at the bottom and in **Menu**. [Using Kwek](docs/using-kwek.md) has the details.

## Documentation

| Document | For |
| --- | --- |
| [Using Kwek](docs/using-kwek.md) | Everyone in the office |
| [Administration](docs/administration.md) | People, desks, updates and backups |
| [Deployment](docs/deployment.md) | Putting Kwek on a server safely, or on your own network |
| [Troubleshooting](docs/troubleshooting.md) | When something is wrong |
| [Development](docs/development.md) | Changing the code, and how the project works |

Kwek uses [LiveKit](https://github.com/livekit/livekit) for sound and video, and [Phaser](https://phaser.io/) to draw the office.

## Licence

Kwek is available under the [MIT licence](LICENSE). You may use, change and share it, as long as you keep the copyright notice.

## Contact

Kwek is made by Gerik Bonaert. Contact Gerik with questions, or to report a security problem. Please do not post security problems in public.
