import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/db.js', () => ({ query: vi.fn() }));
vi.mock('../middleware/auth.js', () => ({ requireAuth: (req, _res, next) => { req.session = { userId: 'owner' }; next(); } }));
vi.mock('../index.js', () => ({ imapManager: { ensureFolder: vi.fn(), broadcast: vi.fn(), syncFoldersNow: vi.fn() } }));
vi.mock('../services/labels.js', () => ({ applyLabel: vi.fn() }));
vi.mock('../services/tags/store.js', () => ({ listDefinitions: vi.fn(), createDefinition: vi.fn(), setManualTag: vi.fn(), copiesOfMessage: vi.fn() }));

import express from 'express';
import routes from './mail.js';
import { query } from '../services/db.js';
import { imapManager } from '../index.js';
import { applyLabel } from '../services/labels.js';
import { listDefinitions, createDefinition, setManualTag, copiesOfMessage } from '../services/tags/store.js';

const ID = '11111111-1111-4111-8111-111111111111';
const message = { id: ID, account_id: 'account-1', uid: 7, folder: 'INBOX', message_id: '<m@example.test>', enabled: true };
const account = { id: 'account-1', user_id: 'owner', enabled: true };

describe('POST /mail/messages/:id/ai-labels', () => {
  let server;
  let base;
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use('/mail', routes);
    server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(async () => { await new Promise(resolve => server.close(resolve)); });
  beforeEach(() => {
    query.mockReset();
    imapManager.ensureFolder.mockReset();
    imapManager.broadcast.mockReset();
    imapManager.syncFoldersNow.mockReset();
    applyLabel.mockReset();
    listDefinitions.mockReset().mockResolvedValue([]);
    createDefinition.mockReset().mockImplementation(async (_userId, definition) => ({ id: `id:${definition.name}`, ...definition }));
    setManualTag.mockReset().mockResolvedValue(true);
    copiesOfMessage.mockReset().mockResolvedValue([ID]);
    query.mockResolvedValueOnce({ rows: [message] }).mockResolvedValueOnce({ rows: [account] }).mockResolvedValueOnce({ rows: [] });
    imapManager.ensureFolder.mockResolvedValue({ path: 'AI/Spedizioni' });
    applyLabel.mockResolvedValue({ applied: true, uid: 91 });
  });

  const request = (label = 'AI/Spedizioni') => fetch(`${base}/mail/messages/${ID}/ai-labels`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ label }),
  });

  it('applies an allow-listed label through the existing copy-based label service', async () => {
    const response = await request();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, label: 'AI/Spedizioni', labelFolder: 'AI/Spedizioni', applied: true, tagAssigned: true });
    expect(imapManager.ensureFolder).toHaveBeenCalledWith(account, 'AI/Spedizioni', { resolvePath: true });
    expect(applyLabel).toHaveBeenCalledWith(imapManager, account, message, 'AI/Spedizioni');
    expect(createDefinition).toHaveBeenCalledWith('owner', { name: 'AI/Spedizioni', color: '#0ea5e9' });
    expect(createDefinition).toHaveBeenCalledTimes(11);
    expect(setManualTag).toHaveBeenCalledWith('owner', ID, 'id:AI/Spedizioni', true, false);
    expect(imapManager.broadcast).toHaveBeenCalledWith({ type: 'tags_updated', messageIds: [ID] }, 'owner');
    expect(query.mock.calls[0][1]).toEqual([ID, 'owner']);
    expect(query.mock.calls[1][1]).toEqual(['account-1', 'owner']);
    expect(imapManager.syncFoldersNow).toHaveBeenCalledWith('owner', 'account-1');
  });

  it('creates a safe dynamic MailFlow tag such as AI/Viaggi', async () => {
    imapManager.ensureFolder.mockResolvedValueOnce({ path: 'AI/Viaggi' });
    const response = await request('AI/Viaggi');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, label: 'AI/Viaggi', labelFolder: 'AI/Viaggi', tagAssigned: true });
    expect(createDefinition).toHaveBeenCalledWith('owner', { name: 'AI/Viaggi', color: '#8b5cf6' });
    expect(setManualTag).toHaveBeenCalledWith('owner', ID, 'id:AI/Viaggi', true, false);
  });

  it('rejects a new dynamic tag at the limit before touching IMAP', async () => {
    listDefinitions.mockResolvedValue(Array.from({ length: 30 }, (_, index) => ({
      id: `dynamic-${index}`,
      name: `AI/Topic ${index}`,
    })));
    const response = await request('AI/New Topic');
    expect(response.status).toBe(429);
    expect(imapManager.ensureFolder).not.toHaveBeenCalled();
    expect(applyLabel).not.toHaveBeenCalled();
    expect(createDefinition).not.toHaveBeenCalled();
  });

  it('does not sync folder metadata when the label folder is already listed', async () => {
    query.mockReset()
      .mockResolvedValueOnce({ rows: [message] })
      .mockResolvedValueOnce({ rows: [account] })
      .mockResolvedValueOnce({ rows: [{ path: 'AI/Spedizioni' }] });
    const response = await request();
    expect(response.status).toBe(200);
    expect(imapManager.syncFoldersNow).not.toHaveBeenCalled();
  });

  it('does not re-copy a message already carrying that label', async () => {
    applyLabel.mockResolvedValueOnce({ applied: false, uid: 55, reason: 'already-labelled' });
    const response = await request();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, applied: false });
  });

  it('rejects invalid labels before querying or touching the mailbox', async () => {
    const response = await request('../Trash');
    expect(response.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
    expect(imapManager.ensureFolder).not.toHaveBeenCalled();
    expect(applyLabel).not.toHaveBeenCalled();
  });

  it('refuses a message without a stable Message-ID or server UID', async () => {
    query.mockReset().mockResolvedValueOnce({ rows: [{ ...message, message_id: null }] });
    const noMessageId = await request();
    expect(noMessageId.status).toBe(409);
    expect(imapManager.ensureFolder).not.toHaveBeenCalled();
    query.mockReset().mockResolvedValueOnce({ rows: [{ ...message, uid: null }] });
    const noUid = await request();
    expect(noUid.status).toBe(409);
  });

  it('returns not found for a message outside the user account', async () => {
    query.mockReset().mockResolvedValueOnce({ rows: [] });
    const response = await request();
    expect(response.status).toBe(404);
    expect(imapManager.ensureFolder).not.toHaveBeenCalled();
  });

  it('does not report success when the IMAP copy fails', async () => {
    applyLabel.mockRejectedValueOnce(new Error('synthetic IMAP failure'));
    const response = await request();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Could not apply AI label' });
  });
});
