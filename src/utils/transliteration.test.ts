import { formatTransliteratedText, stripNoTransliterateDelimiters } from './transliteration';
import { Abjhad } from '../vendor/scripts/Abjhad';

describe('transliteration utilities', () => {
  test('stripNoTransliterateDelimiters removes #[ and ]# while preserving enclosed text', () => {
    expect(stripNoTransliterateDelimiters('kalob #[English]# text')).toBe('kalob English text');
    expect(stripNoTransliterateDelimiters('#[first]# and #[second]#')).toBe('first and second');
    expect(stripNoTransliterateDelimiters('plain [brackets] stay')).toBe('plain [brackets] stay');
  });

  test('formatTransliteratedText respects enabled flag and #[...]# delimiters', () => {
    const disabled = formatTransliteratedText('kalob #[English]#', false, Abjhad.name);
    expect(disabled).toBe('kalob English');

    const enabled = formatTransliteratedText('kalob #[English]#', true, Abjhad.name);
    expect(enabled).toBe(`${Abjhad.transliterate('kalob')} English`);
  });
});
