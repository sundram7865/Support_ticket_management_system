import { logger } from '../utils/logger.js';
import type { EventName, EventPayloads } from './types.js';

export type EventHandler<E extends EventName> = (payload: EventPayloads[E]) => void | Promise<void>;
export type AnyEventHandler = <E extends EventName>(
  event: E,
  payload: EventPayloads[E],
) => void | Promise<void>;

/**
 * Small, typed, in-process publish/subscribe bus.
 *
 * - Producers (services) only know event names and payloads, never the consumers.
 * - Consumers (handlers) are registered once at startup.
 * - `emit` runs every handler and waits for them to settle. A failing handler is logged and
 *   never breaks the request or the other handlers.
 *
 * The interface intentionally mirrors a message broker so the implementation could be swapped
 * for Redis/BullMQ/RabbitMQ without touching the services.
 */
export class EventBus {
  private readonly handlers = new Map<EventName, Set<EventHandler<EventName>>>();
  private readonly anyHandlers = new Set<AnyEventHandler>();

  on<E extends EventName>(event: E, handler: EventHandler<E>): () => void {
    const set = this.handlers.get(event) ?? new Set();
    set.add(handler as EventHandler<EventName>);
    this.handlers.set(event, set);
    return () => set.delete(handler as EventHandler<EventName>);
  }

  /** Subscribe to every event (used by the activity log). */
  onAny(handler: AnyEventHandler): () => void {
    this.anyHandlers.add(handler);
    return () => this.anyHandlers.delete(handler);
  }

  async emit<E extends EventName>(event: E, payload: EventPayloads[E]): Promise<void> {
    const tasks: Array<() => void | Promise<void>> = [
      ...[...(this.handlers.get(event) ?? [])].map((handler) => () => handler(payload)),
      ...[...this.anyHandlers].map((handler) => () => handler(event, payload)),
    ];

    logger.debug(`[event] ${event} → ${tasks.length} handler(s)`);

    const results = await Promise.allSettled(tasks.map((task) => Promise.resolve().then(task)));
    for (const result of results) {
      if (result.status === 'rejected') {
        logger.error(`[event] handler for "${event}" failed`, result.reason);
      }
    }
  }

  listenerCount(event?: EventName): number {
    if (event) return (this.handlers.get(event)?.size ?? 0) + this.anyHandlers.size;
    let total = this.anyHandlers.size;
    for (const set of this.handlers.values()) total += set.size;
    return total;
  }

  clear(): void {
    this.handlers.clear();
    this.anyHandlers.clear();
  }
}

export const eventBus = new EventBus();
