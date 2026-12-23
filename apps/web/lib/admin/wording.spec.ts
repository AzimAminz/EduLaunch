import { describe, expect, it } from 'vitest';
import { isOfficial, wordingIn } from './wording';

const text = { sourceLanguage: 'ms', status: 'approved', translated: 'Mechanical Engineer' } as const;

describe('wording', () => {
  it('shows the translation in the other language and the official text in its own', () => {
    expect(wordingIn(text, 'Jurutera Mekanikal', 'en')).toBe('Mechanical Engineer');
    expect(wordingIn(text, 'Jurutera Mekanikal', 'ms')).toBe('Jurutera Mekanikal');
    expect(isOfficial(text, 'ms')).toBe(true);
    expect(isOfficial(text, 'en')).toBe(false);
  });
  it('falls back to the official text without a translation in use', () => {
    expect(wordingIn({ ...text, status: 'rejected' }, 'Jurutera Mekanikal', 'en')).toBe('Jurutera Mekanikal');
    expect(wordingIn(undefined, 'Baharu', 'en')).toBe('Baharu');
  });
});
