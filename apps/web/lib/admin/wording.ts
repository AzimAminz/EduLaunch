import type { Locale } from '../i18n/locale';
import type { ProgrammeText } from './api';

/** The language asked for in the address (`?bahasa=en`), else the one the admin reads the site in. */
export const shownLanguage = (value: string | string[] | undefined, locale: Locale): Locale => (value === 'ms' || value === 'en' ? value : locale);

/** The text is the source's own wording in this language, so there is no translation to correct. */
export const isOfficial = (text: Pick<ProgrammeText, 'sourceLanguage'> | undefined, shown: Locale) => !text || text.sourceLanguage === shown;

/** What a reader of this language sees: the translation in use, else the official text. */
export const wordingIn = (text: Pick<ProgrammeText, 'sourceLanguage' | 'status' | 'translated'> | undefined, source: string, shown: Locale) =>
  text && text.sourceLanguage !== shown && text.status === 'approved' && text.translated ? text.translated : source;
