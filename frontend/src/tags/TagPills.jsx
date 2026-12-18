import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMessageTags } from './tagStore.js';
import TagPickerList from './TagPickerList.jsx';

export function Pill({ tag, small, onClick, active = false }) {
  const style = {
    display: 'inline-flex', alignItems: 'center', flexShrink: 0,
    fontSize: small ? 10 : 11, fontWeight: 600, lineHeight: 1,
    padding: small ? '2px 6px' : '3px 8px', borderRadius: 999,
    color: tag.color, background: `${tag.color}1f`, border: `1px solid ${active ? tag.color : `${tag.color}55`}`,
  };
  if (!onClick) return <span style={style}>{tag.name}</span>;
  return (
    <button
      type="button"
      aria-label={`Filter by ${tag.name}`}
      aria-pressed={active}
      title={`Filter by ${tag.name}`}
      onClick={event => { event.stopPropagation(); onClick(tag); }}
      style={{ ...style, cursor: 'pointer' }}
    >
      {tag.name}
    </button>
  );
}

// Compact pills for a message-list row. When a filter handler is supplied, a pill toggles that tag filter.
export function RowTagPills({ message, onFilter, activeTagId }) {
  const tags = useMessageTags(message.id);
  if (!tags.length) return null;
  return <span style={{ display: 'inline-flex', gap: 4, flexShrink: 0 }}>{tags.map((tag) => (
    <Pill key={tag.tagId} tag={tag} small active={activeTagId === tag.tagId} onClick={onFilter ? () => onFilter(tag) : undefined} />
  ))}</span>;
}

// Pills in the reading-pane header plus a small editor to add or remove tags by hand. Fragment: lives
// in a flex row.
export function HeaderTags({ message }) {
  const { t } = useTranslation();
  const tags = useMessageTags(message.id);
  const [open, setOpen] = useState(false);

  useEffect(() => { setOpen(false); }, [message.id]);

  return (
    <>
      {tags.map((tag) => <Pill key={tag.tagId} tag={tag} />)}
      <button
        onClick={() => setOpen(!open)}
        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', fontSize: 11, padding: '0 2px' }}
      >
        {open ? t('tags.header.hide') : t('tags.title')}
      </button>
      {open && (
        <div style={{ flexBasis: '100%', fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>
          <TagPickerList messageId={message.id} />
        </div>
      )}
    </>
  );
}
