import type { IncomingMessage } from 'node:http';
import { BlockList, isIP, isIPv6 } from 'node:net';

const PRIVATE = new BlockList();
PRIVATE.addSubnet('127.0.0.0', 8);
PRIVATE.addSubnet('10.0.0.0', 8);
PRIVATE.addSubnet('172.16.0.0', 12);
PRIVATE.addSubnet('192.168.0.0', 16);
PRIVATE.addAddress('::1', 'ipv6');
PRIVATE.addSubnet('fc00::', 7, 'ipv6');
PRIVATE.addSubnet('fe80::', 10, 'ipv6');

/** The address to count failed sign-ins by. */
export function clientAddress(request: IncomingMessage): string {
  const peer = plain(request.socket.remoteAddress ?? '');
  const isProxy = isIP(peer) > 0 && PRIVATE.check(peer, isIPv6(peer) ? 'ipv6' : 'ipv4');
  // Only the last entry was added by our own proxy; a client can send anything before it.
  const header = String(request.headers['x-forwarded-for'] ?? '');
  const forwarded = plain(header.split(',').at(-1)!.trim());
  return network(isProxy && isIP(forwarded) ? forwarded : peer);
}

/** Writes `::ffff:10.0.0.1` as `10.0.0.1`. */
const plain = (address: string) => address.replace(/^::ffff:(?=\d+\.)/i, '');

/** One IPv6 connection has a whole /64 network of addresses, so those count together. */
function network(address: string): string {
  if (!isIPv6(address)) return address;
  const [start = '', end = ''] = address.split('%')[0]!.split('::');
  const head = start.split(':').filter(Boolean);
  const tail = end.split(':').filter(Boolean);
  const groups = [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0')];
  return [...groups, ...tail]
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':');
}
