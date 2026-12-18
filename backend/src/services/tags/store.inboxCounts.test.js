import { beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.hoisted(() => vi.fn());
vi.mock('../db.js', () => ({ query }));

import { inboxTagCounts } from './store.js';

const U1 = '00000000-0000-4000-8000-000000000001';
const A1 = '00000000-0000-4000-8000-0000000000a1';
const A2 = '00000000-0000-4000-8000-0000000000a2';
const T1 = '00000000-0000-4000-8000-0000000000b1';
const T2 = '00000000-0000-4000-8000-0000000000b2';

beforeEach(() => query.mockReset());

describe('inboxTagCounts', () => {
  it('counts visible Inbox rows across unified-inbox accounts and honors unread-only', async () => {
    query
      .mockResolvedValueOnce({ rows: [
        { id: A1, include_in_unified_inbox: true },
        { id: A2, include_in_unified_inbox: false },
      ] })
      .mockResolvedValueOnce({ rows: [
        { tag_id: T1, count: '12' },
        { tag_id: T2, count: 0 },
      ] });

    expect(await inboxTagCounts(U1, { unreadOnly: true })).toEqual({ [T1]: 12, [T2]: 0 });
    const [sql, params] = query.mock.calls[1];
    expect(params).toEqual([U1, [A1], true]);
    expect(sql).toContain("m.folder = 'INBOX'");
    expect(sql).toContain('m.is_read = false');
    expect(sql).toContain('COUNT(DISTINCT m.id)');
    expect(sql).toContain('NOT (m.message_id IS NULL');
  });

  it('includes an explicitly selected account even if it is excluded from All Inboxes', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: A2, include_in_unified_inbox: false }] })
      .mockResolvedValueOnce({ rows: [] });

    expect(await inboxTagCounts(U1, { accountId: A2 })).toEqual({});
    expect(query.mock.calls[1][1]).toEqual([U1, [A2], false]);
  });

  it('does not run an aggregate query when the user has no enabled Inbox accounts', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    expect(await inboxTagCounts(U1)).toEqual({});
    expect(query).toHaveBeenCalledTimes(1);
  });
});
