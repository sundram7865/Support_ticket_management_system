import { describe, expect, it } from 'vitest';
import { STATUS_TRANSITIONS, TICKET_STATUSES, canTransition, humanize } from '../../src/constants/ticket.js';

describe('Ticket status workflow', () => {
  it.each([
    ['open', 'in_progress'],
    ['open', 'resolved'],
    ['in_progress', 'resolved'],
    ['resolved', 'closed'],
    ['resolved', 'in_progress'],
    ['closed', 'open'],
  ] as const)('allows %s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it.each([
    ['closed', 'resolved'],
    ['closed', 'in_progress'],
  ] as const)('forbids %s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  it('never allows a status to transition to itself', () => {
    for (const status of TICKET_STATUSES) expect(canTransition(status, status)).toBe(false);
  });

  it('defines transitions for every status', () => {
    expect(Object.keys(STATUS_TRANSITIONS).sort()).toEqual([...TICKET_STATUSES].sort());
  });

  it('humanizes enum values for messages', () => {
    expect(humanize('in_progress')).toBe('In Progress');
    expect(humanize('feature_request')).toBe('Feature Request');
  });
});
