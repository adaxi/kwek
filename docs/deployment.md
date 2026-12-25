# Deployment

How to put Kwek on a server safely, or on your own network. To try it alone on your computer, see the [README](../README.md#try-it-on-your-computer).

## Setups

`COMPOSE_FILE` in `.env` chooses one:

| For | `COMPOSE_FILE` | HTTPS |
| --- | --- | --- |
| A server that already runs nginx | `compose.yaml:compose.nginx.yaml` | nginx, with certbot |
| A server where ports 80 and 443 are free | `compose.yaml` | Caddy, by itself |
| Your computer, for your own network | `compose.yaml:compose.lan.yaml` | Caddy, with a warning in the browser |
| Only yourself, on your computer | `compose.yaml:compose.local.yaml` | None |

Only the first two are safe on the internet.

Microphones and cameras work only with HTTPS or on `localhost`. That is a rule of browsers.

## Put it online safely

These steps are for a Linux server that already runs nginx. For a server without a web server, see [Use Caddy instead of nginx](#use-caddy-instead-of-nginx).

You need Docker, nginx, [certbot](https://certbot.eff.org/) with its nginx plugin, about 1 GB of free memory, and a host name that points to the server. Replace `kwek.example.com` with that name everywhere.

> [!WARNING]
> Do not open the setup for your own computer or network to the internet. It has no trusted certificate, and teaches people to ignore the warning that protects them.

### 1. Copy only what the server needs

Do not copy the whole project folder: it can contain passwords, backups and invitation links. On your computer, pack only these files:

```sh
tar -czf ../kwek-server.tar.gz --exclude=node_modules --exclude=dist \
  .dockerignore .env.example README.md docs Dockerfile compose*.yaml deploy \
  package.json package-lock.json tsconfig.base.json packages
scp ../kwek-server.tar.gz you@kwek.example.com:
```

Then, on the server:

```sh
mkdir -p ~/kwek && tar -xzf kwek-server.tar.gz -C ~/kwek && cd ~/kwek
```

### 2. Create new secrets

Make a new `.env` on the server that only you can read. Never reuse the one from your computer.

```sh
(umask 077 && cp .env.example .env)
openssl rand -hex 32
```

Fill in these settings in `.env`:

| Setting | Value |
| --- | --- |
| `COMPOSE_FILE` | `compose.yaml:compose.nginx.yaml` |
| `SITE_ADDRESS` | `kwek.example.com` |
| `NODE_IP` | The public IP address of the server |
| `LIVEKIT_API_SECRET` | The new secret from the command above |
| `TEST_PAGE_KEY` | **Leave it empty.** Anyone with this key gets into the call server without an account |

### 3. Open only the ports that Kwek uses

Allow these in the firewall of the server and of your hosting provider:

| Port | For |
| --- | --- |
| 80 and 443 (TCP) | The website |
| 7882 (UDP) | Sound and video |
| 7881 (TCP) | Sound and video on networks that block UDP |

Do not open 7880 and 8080. Only nginx on the server itself uses those.

### 4. Start Kwek and turn on HTTPS

```sh
docker compose up -d --build

sed 's/server_name .*;/server_name kwek.example.com;/' deploy/nginx.conf \
  | sudo tee /etc/nginx/sites-available/kwek > /dev/null
sudo ln -s /etc/nginx/sites-available/kwek /etc/nginx/sites-enabled/kwek
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx --redirect --hsts -d kwek.example.com
```

Certbot gets a free certificate and sends visitors to HTTPS. `--hsts` tells browsers to use only HTTPS from then on.

### 5. Check it from outside

Run this on your own computer, not on the server. Docker can open ports that a firewall such as ufw seems to block, so a look at the firewall rules is not enough.

```sh
curl -I https://kwek.example.com
curl -m 5 http://kwek.example.com:8080
curl -m 5 http://kwek.example.com:7880
```

The first must answer with `200` and without a certificate error. The other two must fail. If one of them answers, stop Kwek with `docker compose down` and look at [Check the ports](#check-the-ports).

### 6. Create the first administrator

```sh
docker compose exec app node packages/server/src/admin-cli.ts create-admin
```

Open the link yourself, straight away, and do not save or forward it: whoever opens it first becomes the administrator. Use a password manager, and give administrator rights to few people.

Then invite the others from **Menu**, **Administration**. Send each person their own link in a private message, and withdraw invitations that nobody uses.

### 7. Keep it safe

- **Update at least once a month,** to get security fixes: see [Update](administration.md#update).
- **Back up regularly,** and keep a copy somewhere other than the server: see [Back up and restore](administration.md#back-up-and-restore).

Then go through the [checklist](#checklist-before-you-invite-people).

## Use Caddy instead of nginx

Caddy is part of Kwek, and gets and renews the certificate by itself. Use it when nothing else on the server uses ports 80 and 443. Follow [the steps above](#put-it-online-safely) with two differences:

- Set `COMPOSE_FILE=compose.yaml` in `.env`.
- In step 4, run only `docker compose up -d --build`.

If visitors arrive over IPv6, Docker can make them all look like one address. Wrong passwords from one person then slow down signing in for the others. Use nginx, or turn on IPv6 in the Docker network.

## Let your network join

This is for a network that you trust, such as at home. It is not for the internet.

1. In `.env`, choose the `COMPOSE_FILE` line for everyone on the same network, and set `NODE_IP` to the network address of your computer, such as 192.168.1.20.
2. Run `docker compose up -d`.
3. Others open `https://192.168.1.20:8443`. The first time, their browser warns about the certificate, because your computer made it itself. They choose to go on anyway.

On your own computer, `http://localhost:8080` keeps working. Others who open port 8080 are sent to the HTTPS address. The firewall of your computer must let in ports 8080 and 8443 (TCP), 7881 (TCP) and 7882 (UDP). If your computer gets another address, change `NODE_IP` and run step 2 again.

## Check the ports

On the server, this shows what Docker has opened:

```sh
docker compose ps --format 'table {{.Service}}\t{{.Ports}}'
```

With nginx, 7880 and 8080 must have `127.0.0.1:` in front of them, so that only the server itself reaches them. If they start with `0.0.0.0:`, or port 8443 is in the list, the wrong `COMPOSE_FILE` line is active in `.env`. Correct it and run `docker compose up -d`.

Docker opens its ports [outside the rules of ufw](https://docs.docker.com/engine/network/packet-filtering-firewalls/). Always check from another computer too.

## Extra protection for nginx

nginx writes the addresses that it serves in its access log. For the call server, the address contains a pass that is valid for 10 minutes. Turn off the log for that part: add `access_log off;` to both `/rtc` blocks in `/etc/nginx/sites-available/kwek`, like this:

```nginx
location = /rtc {
    access_log off;
    proxy_pass http://127.0.0.1:7880;
}
```

Then run `sudo nginx -t && sudo systemctl reload nginx`.

If you change `APP_PORT` or `LIVEKIT_PORT` in `.env`, change the ports in that file too.

## Network use

The server sends all video itself, which can be about 54 Mbps with 30 people in groups of five with their cameras on. That is about 194 GB in eight hours. Check that your hosting plan does not bill for traffic. The [technical plan](../specs/001-mvp-space/plan.md#bandwidth-estimate) has the calculation.

## Media test page

`/test.html` replaces the map with buttons, to find out who can receive what. Set `TEST_PAGE_KEY` in `.env`, run `docker compose up -d`, and open `/test.html#key=YOUR_TEST_PAGE_KEY`.

Anyone with the key gets into the call server without an account and can see the names of the people in calls. Use the page on your own computer. If you do need it on a server, empty the setting and run `docker compose up -d` again as soon as you are done.

## Checklist before you invite people

- [ ] The server has only the files from [step 1](#1-copy-only-what-the-server-needs), without backups or invitation links
- [ ] `LIVEKIT_API_SECRET` is new, and `TEST_PAGE_KEY` is empty
- [ ] The website opens with HTTPS and without a warning
- [ ] From another computer, ports 7880 and 8080 do not answer
- [ ] Only ports 80, 443 and 7881 (TCP) and 7882 (UDP) are open for Kwek
- [ ] Two people on different networks can see and hear each other
- [ ] Unused invitations are withdrawn
- [ ] A backup is stored somewhere other than the server
