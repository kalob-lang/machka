import { Abjhad, NO_TRANSLITERATE_REGEX } from '../vendor/scripts/Abjhad';

/**
 * Removes `#[` and `]#` delimiters while leaving enclosed text untransliterated.
 */
export function stripNoTransliterateDelimiters(text: string): string {
  return text.replace(NO_TRANSLITERATE_REGEX, (_, inner: string) => inner);
}

/**
 * Formats translation output for display or export according to per-source transliteration settings.
 */
export function formatTransliteratedText(
  text: string,
  transliterationEnabled?: boolean,
  transliterationScript?: string
): string {
  if (transliterationEnabled && (transliterationScript || Abjhad.name) === Abjhad.name) {
    return Abjhad.transliterate(text);
  }
  return stripNoTransliterateDelimiters(text);
}
