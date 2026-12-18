import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../utils/api.js';
import { useMessageTags, invalidateTags, useTagDefinitionsRevision, bumpTagDefinitions } from './tagStore.js';

// The user's tags as a checkbox list to put on or take off one message.
export default function TagPickerList({ messageId }) {
  const { t } = useTranslation();
  const [defs, setDefs] = useState(null);
  const [error, setError] = useState(null);
  const current = useMessageTags(messageId);

  // Creating a tag on the fly: a name (and colour) typed right here, created and put on this message in one go.
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#3b82f6');
  const [busy, setBusy] = useState(false);

  const revision = useTagDefinitionsRevision();
  useEffect(() => { api.tagDefinitions().then(setDefs).catch((e) => setError(e.message)); }, [revision]);

  const toggle = async (def, on) => {
    try {
      await api.tagSet(messageId, def.id, on);
      invalidateTags([messageId]);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  };

  const createAndApply = async () => {
    const name = newName.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      const created = await api.tagCreate({ name, color: newColor });
      try { await api.tagSet(messageId, created.id, true); } catch { /* tag exists; the list refreshes below */ }
      setNewName('');
      setNewColor('#3b82f6');
      setCreating(false);
      setError(null);
      bumpTagDefinitions();
      invalidateTags([messageId]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const row = { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px', fontSize: 13, color: 'var(--text-primary)' };
  if (!defs) return <div style={{ ...row, color: 'var(--text-tertiary)' }}>{error || '...'}</div>;

  return (
    <div>
      {!defs.length && <div style={{ ...row, color: 'var(--text-tertiary)' }}>{t('tags.header.none')}</div>}
      {defs.map((def) => {
        const on = current.some((x) => x.tagId === def.id);
        return (
          <div key={def.id} style={row}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, cursor: 'pointer' }}>
              <input type="checkbox" checked={on} onChange={() => toggle(def, !on)} />
              <span style={{ width: 9, height: 9, borderRadius: 3, background: def.color }} />
              <span style={{ flex: 1 }}>{def.name}</span>
            </label>
          </div>
        );
      })}

      {/* Create a tag on the fly and apply it to this message */}
      {creating ? (
        <div style={{ ...row, flexDirection: 'column', alignItems: 'stretch', gap: 6, padding: '8px 14px', borderTop: '1px solid var(--border-subtle)' }}>
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') createAndApply(); if (e.key === 'Escape') setCreating(false); }}
            placeholder={t('tags.settings.name')}
            style={{ width: '100%', boxSizing: 'border-box', fontSize: 13, padding: '5px 7px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-primary, transparent)', color: 'var(--text-primary)' }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value)} title={t('tags.settings.color')} style={{ width: 26, height: 26, padding: 0, border: '1px solid var(--border)', borderRadius: 6, background: 'none', cursor: 'pointer' }} />
            <button onClick={createAndApply} disabled={busy || !newName.trim()} style={{ fontSize: 12, padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer', background: 'transparent', color: 'var(--text-primary)' }}>{t('tags.settings.create')}</button>
            <button onClick={() => setCreating(false)} style={{ fontSize: 12, padding: '4px 10px', borderRadius: 6, border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}>{t('common.cancel')}</button>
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
