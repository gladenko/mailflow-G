import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../utils/api.js';
import { formatTagOption } from './tagFilterLabels.js';
import { useTagCountsRevision, useTagDefinitionsRevision } from './tagStore.js';

// Inbox filter for the same per-message tags shown by RowTagPills.
export default function TagFilterBar({
  value,
  onChange,
  accountId,
  unreadOnly = false,
  refreshToken = 0,
  scopeKey = '',
}) {
  const { t } = useTranslation();
  const [definitions, setDefinitions] = useState(null);
  const [counts, setCounts] = useState(null);
  const revision = useTagDefinitionsRevision();
  const countsRevision = useTagCountsRevision();

  useEffect(() => {
    let cancelled = false;
    api.tagDefinitions()
      .then(rows => { if (!cancelled) setDefinitions(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (!cancelled) setDefinitions([]); });
    return () => { cancelled = true; };
  }, [revision]);

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    const load = () => api.tagCounts({ accountId: accountId || undefined, unreadOnly })
      .then(data => { if (!cancelled) setCounts(data && typeof data === 'object' ? data : {}); })
      .catch(() => { if (!cancelled) setCounts({}); });
    setCounts(null);
    load();
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 400);
    };
    window.addEventListener('mailflow:refresh', refresh);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('mailflow:refresh', refresh);
    };
  }, [accountId, unreadOnly, refreshToken, scopeKey, revision, countsRevision]);

  if (!definitions?.length) return null;
  const numberFormat = new Intl.NumberFormat();
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '6px 10px', borderBottom: '1px solid var(--border-subtle)',
      background: 'var(--bg-secondary)', flexShrink: 0,
    }}>
      <label htmlFor="mailflow-tag-filter" style={{ fontSize: 11, color: 'var(--text-tertiary)', flexShrink: 0 }}>
        {t('tags.title', 'Tags')}
      </label>
      <select
        className="select select-sm"
        id="mailflow-tag-filter"
        aria-label={t('tags.filter.label', 'Filter by tag')}
        value={value || ''}
        onChange={event => onChange(event.target.value || null)}
        style={{
          minWidth: 0, maxWidth: 260, padding: '4px 8px',
          borderRadius: 7, border: '1px solid var(--border)',
          background: 'var(--bg-primary)', color: 'var(--text-primary)',
          fontSize: 12,
        }}
      >
        <option value="">{t('tags.filter.all', 'All tags')}</option>
        {definitions.map(definition => {
          const count = counts?.[definition.id];
          const label = formatTagOption(definition.name, count, numberFormat);
          return <option key={definition.id} value={definition.id}>{label}</option>;
        })}
      </select>
      {value && (
        <button
          type="button"
          onClick={() => onChange(null)}
          style={{
            border: 'none', background: 'none', color: 'var(--text-tertiary)',
            cursor: 'pointer', fontSize: 12, padding: '2px 4px',
          }}
        >
          {t('tags.filter.clear', 'Clear')}
        </button>
      )}
    </div>
  );
}
