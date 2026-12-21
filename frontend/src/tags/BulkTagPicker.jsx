import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../utils/api.js';
import { invalidateTags, useTagDefinitionsRevision, bumpTagDefinitions, refreshAllTags } from './tagStore.js';

// Put a tag on, or take it off, every selected message at once. Each tag shows its state
// across the selection: checked = on all of them, mixed = on some (indeterminate), empty =
// on none. Clicking a mixed or checked tag removes it from all; clicking an empty one adds
// it to all. New tags typed here are created and put on every selected message.
export default function BulkTagPicker({ messageIds }) {
  const { t } = useTranslation();
  const [defs, setDefs] = useState(null);
  const [tagsByMessage, setTagsByMessage] = useState(null); // parallel to messageIds
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Creating a tag on the fly for the whole selection.
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#3b82f6');

  const revision = useTagDefinitionsRevision();
  useEffect(() => { api.tagDefinitions().then(setDefs).catch((e) => setError(e.message)); }, [revision]);

  useEffect(() => {
    let alive = true;
    setTagsByMessage(null);
    api.tagsForMessages(messageIds)
      .then((found) => { if (alive) setTagsByMessage(messageIds.map((id) => found[id] || [])); })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [messageIds]);

  const stateOf = (def) => {
    if (!tagsByMessage) return 'unknown';
    const ons = tagsByMessage.map((list) => list.some((x) => x.tagId === def.id));
    if (ons.every(Boolean)) return 'all';
    if (ons.some(Boolean)) return 'some';
    return 'none';
  };

  const toggle = async (def) => {
    const st = stateOf(def);
    if (st === 'unknown') return;
    const applied = st === 'none'; // mixed or everywhere -> remove everywhere; nowhere -> add everywhere
    setBusy(true);
    try {
      const results = await Promise.allSettled(messageIds.map((id) => api.tagSet(id, def.id, applied)));
      const failed = results.filter((r) => r.status === 'rejected').length;
      if (failed) setError(t('messageList.bulkTagged.failBody', { count: failed }));
      else setError(null);
    } finally {
      setBusy(false);
      invalidateTags(messageIds);
      refreshAllTags();
    }
  };

  const createAndApplyAll = async () => {
    const name = newName.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      const created = await api.tagCreate({ name, color: newColor });
      await Promise.allSettled(messageIds.map((id) => api.tagSet(id, created.id, true)));
      setNewName('');
      setNewColor('#3b82f6');
      setCreating(false);
      setError(null);
      bumpTagDefinitions();
      refreshAllTags();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const row = { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px', fontSize: 13, color: 'var(--text-primary)' };
  const input = { width: '100%', boxSizing: 'border-box', fontSize: 13, padding: '5px 7px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-primary, transparent)', color: 'var(--text-primary)' };
  const btn = { fontSize: 12, padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer', background: 'transparent', color: 'var(--text-primary)' };

  return (
    <div style={{ minWidth: 210, maxWidth: 300 }}>
      {!defs && <div style={{ ...row, color: 'var(--text-tertiary)' }}>{error || '...'}</div>}
      {defs && !defs.length && <div style={{ ...row, color: 'var(--text-tertiary)' }}>{t('tags.header.none')}</div>}
      {defs?.map((def) => {
        const st = stateOf(def);
        return (
          <div key={def.id} style={row}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, cursor: st === 'unknown' ? 'default' : 'pointer' }}>
              <input
                type="checkbox"
                ref={(el) => { if (el) el.indeterminate = st === 'some'; }}
                checked={st === 'all'}
                disabled={st === 'unknown' || busy}
                onChange={() => toggle(def)}
              />
              <span style={{ width: 9, height: 9, borderRadius: 3, background: def.color }} />
              <span style={{ flex: 1 }}>{def.name}</span>
            </label>
          </div>
        );
      })}

      {creating ? (
        <div style={{ ...row, flexDirection: 'column', alignItems: 'stretch', gap: 6, padding: '8px 14px', borderTop: '1px solid var(--border-subtle)' }}>
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') createAndApplyAll(); if (e.key === 'Escape') setCreating(false); }}
            placeholder={t('tags.settings.name')}
            style={input}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value)} title={t('tags.settings.color')} style={{ width: 26, height: 26, padding: 0, border: '1px solid var(--border)', borderRadius: 6, background: 'none', cursor: 'pointer' }} />
            <button onClick={createAndApplyAll} disabled={busy || !newName.trim()} style={btn}>{t('tags.settings.create')}</button>
            <button onClick={() => setCreating(false)} style={{ ...btn, border: 'none', color: 'var(--text-tertiary)' }}>{t('common.cancel')}</button>
          </div>
        </div>
      ) : (
        <div style={{ ...row, borderTop: '1px solid var(--border-subtle)' }}>
          <button onClick={() => setCreating(true)} style={{ fontSize: 12, padding: '3px 8px', borderRadius: 6, border: 'none', background: 'none', cursor: 'pointer', color: 'var(--accent)' }}>+ {t('tags.picker.newTag')}</button>
        </div>
      )}

      {error && <div style={{ ...row, color: 'var(--red, #ef4444)' }}>{error}</div>}
    </div>
  );
}
