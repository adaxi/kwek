import { beforeEach, describe, expect, it } from 'vitest';
import type { PeersMessage, ServerMessage } from '@kwek/shared';
import { TestBench, type Connection } from '../src/test-bench.ts';

const KEY = 'a-long-enough-key';

class FakeConnection implements Connection {
  messages: ServerMessage[] = [];
  closed: number | null = null;
  send(data: string) {
    this.messages.push(JSON.parse(data) as ServerMessage);
  }
  close(code: number) {
    this.closed = code;
  }
  peers(): PeersMessage | undefined {
    return this.messages.filter((m) => m.type === 'peers').at(-1);
  }
}

describe('TestBench', () => {
  let bench: TestBench;
  const join = async (name: string) => {
    const connection = new FakeConnection();
    const id = await bench.join(connection, JSON.stringify({ type: 'hello', key: KEY, name }));
    return { id: id!, connection };
  };

  beforeEach(() => {
    bench = new TestBench({
      key: KEY,
      livekitUrl: null,
      createToken: () => Promise.resolve('token'),
    });
  });

  it('refuses a wrong key without giving a token', async () => {
    const connection = new FakeConnection();
    const id = await bench.join(connection, '{"type":"hello","key":"wrong","name":"X"}');
    expect(id).toBeNull();
    expect(connection.closed).toBe(4401);
    expect(connection.messages).toEqual([]);
  });

  it('starts everyone unconnected', async () => {
    const a = await join('A');
    await join('B');
    expect(a.connection.peers()).toEqual({ type: 'peers', peers: [], zone: null });
  });

  it('tells both people when they are linked and unlinked', async () => {
    const a = await join('A');
    const b = await join('B');
    const near = (on: boolean) =>
      bench.handle(JSON.stringify({ type: 'near', a: a.id, b: b.id, on }));
    near(true);
    expect(a.connection.peers()?.peers).toEqual([b.id]);
    expect(b.connection.peers()?.peers).toEqual([a.id]);
    near(false);
    expect(a.connection.peers()?.peers).toEqual([]);
  });

  it('disconnects people when one leaves', async () => {
    const a = await join('A');
    const b = await join('B');
    bench.handle(JSON.stringify({ type: 'near', a: a.id, b: b.id, on: true }));
    bench.leave(b.id);
    expect(a.connection.peers()?.peers).toEqual([]);
  });
});
