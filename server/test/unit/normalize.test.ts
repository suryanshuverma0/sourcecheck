import { describe, expect, it } from 'vitest';
import { extractDoi, normalizeDoi, normalizeTitle, surnameKey, surnameKeys, stripMarkup } from '../../src/match/normalize.js';

describe('normalizeDoi', () => {
  it.each([
    ['10.1038/nature14539', '10.1038/nature14539'],
    ['https://doi.org/10.1038/NATURE14539', '10.1038/nature14539'],
    ['http://dx.doi.org/10.1038/nature14539.', '10.1038/nature14539'],
    ['doi: 10.1371/journal.pmed.0020124', '10.1371/journal.pmed.0020124'],
    ['https://doi.org/10.1016/S0140-6736(97)11096-0', '10.1016/s0140-6736(97)11096-0'],
    ['(see 10.1016/S0140-6736(97)11096-0)', '10.1016/s0140-6736(97)11096-0'],
    ['https://doi.org/10.1002%2Fanie.201', '10.1002/anie.201'],
  ])('%s -> %s', (input, out) => {
    expect(normalizeDoi(input)).toBe(out);
  });

  it('rejects non-DOIs', () => {
    expect(normalizeDoi('not a doi')).toBeUndefined();
    expect(normalizeDoi('11.1234/abc')).toBeUndefined();
    expect(normalizeDoi('')).toBeUndefined();
  });

  it('finds a DOI inside a citation', () => {
    expect(extractDoi('LeCun Y. Deep learning. Nature. 2015. doi:10.1038/nature14539.')).toBe('10.1038/nature14539');
    expect(extractDoi('No identifier here.')).toBeUndefined();
  });
});

describe('normalizeTitle', () => {
  it('folds case, punctuation, diacritics and markup', () => {
    expect(normalizeTitle('<i>Über</i> Café-Society: A “Study”!')).toBe('uber cafe society a study');
  });
  it('drops retraction prefixes', () => {
    expect(normalizeTitle('RETRACTED: Ileal-lymphoid-nodular hyperplasia')).toBe('ileal lymphoid nodular hyperplasia');
    expect(normalizeTitle('Withdrawn: Something')).toBe('something');
  });
  it('treats & as and', () => {
    expect(normalizeTitle('Cats & Dogs')).toBe(normalizeTitle('Cats and Dogs'));
  });
  it('strips JATS/MathML tags', () => {
    expect(stripMarkup('Water <mml:math><mml:mi>H</mml:mi></mml:math> splitting')).toContain('Water');
  });
});

describe('surnameKey', () => {
  it.each([
    ['Smith, John', 'smith'],
    ['John Smith', 'smith'],
    ['Smith JA', 'smith'],
    ['Smith J.A.', 'smith'],
    ['J. Smith', 'smith'],
    ['van der Berg, Jan', 'berg'],
    ['Jan van der Berg', 'berg'],
    ['García Márquez, Gabriel', 'marquez'],
    ['Müller, K.', 'muller'],
    ['O’Brien, P.', 'obrien'],
    ['Smith et al.', 'smith'],
  ])('%s -> %s', (name, key) => {
    expect(surnameKey(name)).toBe(key);
  });

  it('splits hyphenated names so either half matches', () => {
    expect(surnameKeys('García-Márquez, G.')).toEqual(['garcia', 'marquez']);
  });
});
