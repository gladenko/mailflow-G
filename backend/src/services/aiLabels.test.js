import { describe, expect, it } from 'vitest';
import { AI_LABELS, MAX_DYNAMIC_AI_TAGS, isAiLabel, isDynamicAiLabel, isFixedAiLabel } from './aiLabels.js';

describe('AI label allowlist and dynamic names', () => {
  it('keeps the fixed AI categories', () => {
    expect(AI_LABELS).toContain('AI/Spedizioni');
    expect(isFixedAiLabel('AI/Spedizioni')).toBe(true);
    expect(isDynamicAiLabel('AI/Spedizioni')).toBe(false);
  });

  it('allows a single safe dynamic tag segment', () => {
    expect(isAiLabel('AI/Viaggi')).toBe(true);
    expect(isDynamicAiLabel('AI/Viaggi')).toBe(true);
    expect(isAiLabel('AI/Conferme prenotazioni')).toBe(true);
  });

  it('rejects arbitrary paths, system mailboxes and unsafe names', () => {
    for (const name of ['', 'AI/', 'AI/../Trash', 'AI/Other/2026', 'AI/Spam', 'AI/Bad*', 'AI/ Bad', `AI/${'x'.repeat(40)}`]) {
      expect(isAiLabel(name), name).toBe(false);
    }
  });

  it('caps custom AI tags per user', () => {
    expect(MAX_DYNAMIC_AI_TAGS).toBe(30);
  });
});
