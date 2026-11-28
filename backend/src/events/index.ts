import { eventBus, type EventBus } from './eventBus.js';
import { recordActivity } from './handlers/activityLog.handler.js';
import { registerEmailHandlers } from './handlers/email.handler.js';
import { registerNotificationHandlers } from './handlers/notification.handler.js';

const registeredBuses = new WeakSet<EventBus>();

/**
 * Wires every event consumer to the bus. Called once at startup (idempotent).
 *
 *   activity log   ← every event
 *   notifications  ← per-event recipient rules
 *   email          ← ticket created / status changed / support reply
 */
export function registerEventHandlers(bus: EventBus = eventBus): void {
  if (registeredBuses.has(bus)) return;
  registeredBuses.add(bus);

  bus.onAny(recordActivity);
  registerNotificationHandlers(bus);
  registerEmailHandlers(bus);
}

export { eventBus } from './eventBus.js';
export { EVENTS } from './types.js';
