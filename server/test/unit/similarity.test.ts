import { describe, expect, it } from 'vitest';
import { compareAuthors, diceTokens, journalSimilarity, levRatio, titleInRawSimilarity, titleSimilarity } from '../../src/match/similarity.js';

describe('levRatio / diceTokens', () => {
  it('is 1 for equal and 0 for disjoint', () => {
    expect(levRatio('abc', 'abc')).toBe(1);
    expect(levRatio('', '')).toBe(1);
    expect(diceTokens(['a', 'b'], ['c', 'd'])).toBe(0);
    expect(diceTokens(['a', 'b'], ['b', 'a'])).toBe(1);
  });
});

describe('titleSimilarity', () => {
  it('ignores case and punctuation', () => {
    expect(titleSimilarity('Attention is all you need', ['Attention Is All You Need.'])).toBe(1);
  });
  it('tolerates a missing subtitle', () => {
    const s = titleSimilarity('Prospect theory', ['Prospect Theory: An Analysis of Decision under Risk']);
    expect(s).toBeLessThan(0.92); // two words: not enough on its own
    const long = titleSimilarity('Bowling alone', ['Bowling Alone: The Collapse and Revival of American Community']);
    expect(long).toBeLessThan(0.92);
    const s3 = titleSimilarity('Using thematic analysis in psychology', ['Using thematic analysis in psychology: a review of practice']);
    expect(s3).toBeGreaterThanOrEqual(0.92);
  });
  it('scores a different paper low', () => {
    expect(titleSimilarity('Neural correlates of moral fatigue in emergency physicians', ['Moral distress in emergency medicine'])).toBeLessThan(0.6);
  });
  it('catches a single wrong word as a moderate drop', () => {
    const s = titleSimilarity('Safety and efficacy of the BNT162b2 mRNA Covid-19 vaccine', ['Safety and Efficacy of the BNT162b2 mRNA Covid-19 Vaccine']);
    expect(s).toBe(1);
    const w = titleSimilarity('Safety and efficacy of the BNT162b2 DNA Covid-19 vaccine', ['Safety and Efficacy of the BNT162b2 mRNA Covid-19 Vaccine']);
    expect(w).toBeGreaterThan(0.8);
    expect(w).toBeLessThan(1);
  });
});

describe('titleInRawSimilarity', () => {
  it('finds a title inside a raw citation', () => {
    expect(titleInRawSimilarity('LeCun Y, Bengio Y, Hinton G. Deep learning. Nature. 2015;521:436.', 'Deep learning')).toBe(1);
  });
});

describe('compareAuthors', () => {
  const rec = [
    { family: 'LeCun', given: 'Yann' },
    { family: 'Bengio', given: 'Yoshua' },
    { family: 'Hinton', given: 'Geoffrey' },
  ];
  it('matches Vancouver and APA forms', () => {
    expect(compareAuthors(['LeCun Y', 'Bengio Y', 'Hinton G'], rec).overlap).toBe(1);
    expect(compareAuthors(['LeCun, Y.', 'Bengio, Y.'], rec).overlap).toBe(1);
  });
  it('ignores et al.', () => {
    expect(compareAuthors(['LeCun, Y.', 'et al.'], rec)).toMatchObject({ overlap: 1, firstAuthorFound: true });
  });
  it('flags a wrong first author', () => {
    const c = compareAuthors(['Hassabis, D.'], rec);
    expect(c.firstAuthorFound).toBe(false);
    expect(c.overlap).toBe(0);
    expect(c.missing).toEqual(['Hassabis, D.']);
  });
  it('returns null when nothing is cited', () => {
    expect(compareAuthors([], rec).overlap).toBeNull();
  });
  it('tolerates transliteration differences', () => {
    expect(compareAuthors(['Mueller, K.'], [{ family: 'Müller' }]).overlap).toBe(1);
  });
  it('matches group authors', () => {
    expect(compareAuthors(['Open Science Collaboration'], [{ family: 'Open Science Collaboration' }]).overlap).toBe(1);
  });
});

describe('journalSimilarity', () => {
  it('accepts standard abbreviations', () => {
    expect(journalSimilarity('J Am Chem Soc', ['Journal of the American Chemical Society'])).toBe(1);
    expect(journalSimilarity('N Engl J Med', ['New England Journal of Medicine'])).toBe(1);
    expect(journalSimilarity('Proc Natl Acad Sci USA', ['Proceedings of the National Academy of Sciences', 'Proc. Natl. Acad. Sci. U.S.A.'])).toBeGreaterThanOrEqual(0.8);
  });
  it('rejects a different journal', () => {
    expect(journalSimilarity('Science', ['Nature'])).toBeLessThan(0.5);
    expect(journalSimilarity('The Lancet', ['BMJ'])).toBeLessThan(0.5);
  });
  it('gives partial credit when a word is dropped', () => {
    const s = journalSimilarity('Nature', ['Nature Medicine']);
    expect(s).toBeLessThan(1);
  });
});
