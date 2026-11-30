import { Abjhad } from './Abjhad';

describe('Abjhad.transliterate', () => {
  test('preserves square brackets instead of converting them to quotation marks', () => {
    const result = Abjhad.transliterate('kalob [note] text');
    expect(result).toContain('[');
    expect(result).toContain(']');
    expect(result).not.toContain('«');
    expect(result).not.toContain('»');
  });

  test('converts double quotes to guillemet quotation marks while preserving square brackets', () => {
    const result = Abjhad.transliterate('he said "hello [world]" today');
    expect(result).toContain('«\u2009');
    expect(result).toContain('\u2009»');
    expect(result).toContain('[');
    expect(result).toContain(']');
    expect(result).not.toContain('\u0002');
    expect(result).not.toContain('\u0003');
  });

  test('preserves standalone or unbalanced square brackets', () => {
    const result = Abjhad.transliterate('] [ ][ "quote"');
    expect(result.startsWith('] [ ][ «\u2009')).toBe(true);
    expect(result.endsWith('\u2009»')).toBe(true);
  });

  test('handles capitalized proper nouns alongside square brackets and quotes', () => {
    const result = Abjhad.transliterate('"[Alice]"');
    expect(result).toContain('«\u2009[⟨\u2009');
    expect(result).toContain('\u2009⟩]\u2009»');
  });

  test('renders #[ and ]# delimited text untransliterated without delimiters', () => {
    const result = Abjhad.transliterate('kalob #[English text]# more');
    const kalobTranslit = Abjhad.transliterate('kalob');
    const moreTranslit = Abjhad.transliterate('more');

    expect(result).toBe(`${kalobTranslit} English text ${moreTranslit}`);
    expect(result).not.toContain('#[');
    expect(result).not.toContain(']#');
  });

  test('preserves quotes, brackets, proper nouns, and dollar signs inside #[...]#', () => {
    const result = Abjhad.transliterate('#[Alice said "Hi [Bob]" for $100 $&]#');
    expect(result).toBe('Alice said "Hi [Bob]" for $100 $&');
  });

  test('handles multiple #[...]# blocks and surrounding quotes properly', () => {
    const result = Abjhad.transliterate('he said "#[Hello]#" and #[World]#');
    const heSaid = Abjhad.transliterate('he said');
    const andWord = Abjhad.transliterate('and');
    expect(result).toBe(`${heSaid} «\u2009Hello\u2009» ${andWord} World`);
  });

  test('handles multiline #[...]# blocks and nested single brackets', () => {
    const result = Abjhad.transliterate('kalob #[line 1\n[nested] line 2]#');
    const kalobTranslit = Abjhad.transliterate('kalob');
    expect(result).toBe(`${kalobTranslit} line 1\n[nested] line 2`);
  });

  test('leaves unpaired #[ or ]# untouched', () => {
    const result = Abjhad.transliterate('kalob #[unclosed');
    expect(result).toContain('#[');
  });
});
