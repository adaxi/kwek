import { AccessToken } from 'livekit-server-sdk';
import type { Config } from './config.ts';

export const ROOM = 'kwek';

/** A short-lived pass for one person to the one LiveKit room. */
export async function createToken(
  config: Pick<Config, 'livekitApiKey' | 'livekitApiSecret'>,
  person: { id: string; name: string },
): Promise<string> {
  const token = new AccessToken(config.livekitApiKey, config.livekitApiSecret, {
    identity: person.id,
    name: person.name,
    ttl: '10m',
  });
  token.addGrant({
    room: ROOM,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: false,
    canUpdateOwnMetadata: false,
  });
  return token.toJwt();
}
