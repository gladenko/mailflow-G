// Labels the KDE-local classifier may apply through MailFlow's IMAP connection.
export const AI_LABELS = Object.freeze([
  'AI/Importante',
  'AI/Documenti',
  'AI/Amazon',
  'AI/Acquisti',
  'AI/Pagamenti',
  'AI/Ricevute',
  'AI/Ordini',
  'AI/Spedizioni',
  'AI/Università',
  'AI/Newsletter',
  'AI/Spam-da-verificare',
]);

export const AI_LABEL_COLORS = Object.freeze({
  'AI/Importante': '#ef4444',
  'AI/Documenti': '#6366f1',
  'AI/Amazon': '#f59e0b',
  'AI/Acquisti': '#f97316',
  'AI/Pagamenti': '#16a34a',
  'AI/Ricevute': '#14b8a6',
  'AI/Ordini': '#8b5cf6',
  'AI/Spedizioni': '#0ea5e9',
  'AI/Università': '#2563eb',
  'AI/Newsletter': '#0d9488',
  'AI/Spam-da-verificare': '#dc2626',
});

export const MAX_DYNAMIC_AI_TAGS = 30;
const AI_LABEL_SET = new Set(AI_LABELS);
const DYNAMIC_AI_LABEL = /^AI\/[\p{L}\p{N}][\p{L}\p{N} -]{1,31}$/u;
const RESERVED_AI_LABEL_NAMES = new Set(['inbox', 'sent', 'drafts', 'trash', 'junk', 'spam']);

export const isFixedAiLabel = value => typeof value === 'string' && AI_LABEL_SET.has(value);

// Dynamic AI tags have exactly one safe child segment, are short/readable, and cannot be a system
// mailbox name. This keeps the token route from turning model text into arbitrary IMAP paths.
export function isAiLabel(value) {
  if (isFixedAiLabel(value)) return true;
  if (typeof value !== 'string' || !DYNAMIC_AI_LABEL.test(value)) return false;
  const name = value.slice('AI/'.length);
  return name.trim() === name && !name.includes('  ') && !RESERVED_AI_LABEL_NAMES.has(name.toLowerCase());
}

export const isDynamicAiLabel = value => isAiLabel(value) && !isFixedAiLabel(value);
