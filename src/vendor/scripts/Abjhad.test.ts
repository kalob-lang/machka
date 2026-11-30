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
});
