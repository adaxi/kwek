# Troubleshooting

Start with these two commands, in the folder of Kwek:

```sh
docker compose ps
docker compose logs --tail 50 app livekit
```

| Problem | Likely cause |
| --- | --- |
| The log says `made by another version of Kwek` | The accounts are from before an update. [Start again](administration.md#start-again-with-empty-accounts) |
| A container keeps restarting | Its log names the missing or wrong setting in `.env` |
| `port is already allocated` | Another program uses the port. Set `APP_PORT` or `LIVEKIT_PORT` in `.env`, and in the nginx site |
| The page opens, but entering keeps failing | The address in the browser differs from `SITE_ADDRESS`, or the proxy does not pass on WebSockets |
| "Sound and video are not connected" | `/rtc` does not reach LiveKit. Compare the nginx site with [deploy/nginx.conf](../deploy/nginx.conf) |
| People see each other walk but nobody hears anything | `NODE_IP` is not the public address, or 7882 (UDP) and 7881 (TCP) are closed |
| One person never gets sound or video | Their network allows only port 443. Try another network, such as a phone's |
| The browser never asks for the microphone | The page is not on HTTPS or `localhost`, or access was blocked earlier in the browser's site settings |
