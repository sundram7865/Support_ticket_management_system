import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/events/eventBus.js';
import { EVENTS, type EventPayloads } from '../../src/events/types.js';

const payload: EventPayloads['ticket.created'] = {
  actor: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
  ticket: {
    id: 't1',
    ticketNumber: 'TKT-1001',
    title: 'Example',
    status: 'open',
    priority: 'medium',
    owner: { id: 'u1', name: 'Alice', email: 'alice@example.com' },
    assignee: null,
  },
  occurredAt: new Date(),
};

describe('EventBus', () => {
  it('delivers the payload only to handlers of that event', async () => {
    const bus = new EventBus();
    const created = vi.fn();
    const resolved = vi.fn();
    bus.on(EVENTS.TICKET_CREATED, created);
    bus.on(EVENTS.TICKET_RESOLVED, resolved);

    await bus.emit(EVENTS.TICKET_CREATED, payload);

    expect(created).toHaveBeenCalledWith(payload);
    expect(resolved).not.toHaveBeenCalled();
  });

  it('delivers every event to wildcard handlers', async () => {
    const bus = new EventBus();
    const any = vi.fn();
    bus.onAny(any);

    await bus.emit(EVENTS.TICKET_CREATED, payload);
    await bus.emit(EVENTS.TICKET_RESOLVED, payload);

    expect(any.mock.calls.map(([name]) => name)).toEqual([EVENTS.TICKET_CREATED, EVENTS.TICKET_RESOLVED]);
  });

  it('waits for async handlers to settle', async () => {
    const bus = new EventBus();
    let done = false;
    bus.on(EVENTS.TICKET_CREATED, async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      done = true;
    });

    await bus.emit(EVENTS.TICKET_CREATED, payload);
    expect(done).toBe(true);
  });

  it('isolates failures so other handlers still run and emit never rejects', async () => {
    const bus = new EventBus();
    const healthy = vi.fn();
    bus.on(EVENTS.TICKET_CREATED, () => {
      throw new Error('sync failure');
    });
    bus.on(EVENTS.TICKET_CREATED, async () => {
      throw new Error('async failure');
    });
    bus.on(EVENTS.TICKET_CREATED, healthy);

    await expect(bus.emit(EVENTS.TICKET_CREATED, payload)).resolves.toBeUndefined();
    expect(healthy).toHaveBeenCalledOnce();
  });

  it('supports unsubscribing and clearing', async () => {
    const bus = new EventBus();
    const handler = vi.fn();
    const unsubscribe = bus.on(EVENTS.TICKET_CREATED, handler);
    bus.onAny(vi.fn());
    expect(bus.listenerCount(EVENTS.TICKET_CREATED)).toBe(2);

    unsubscribe();
    await bus.emit(EVENTS.TICKET_CREATED, payload);
    expect(handler).not.toHaveBeenCalled();

    bus.clear();
    expect(bus.listenerCount()).toBe(0);
  });
});
