import { describe, expect, it } from 'vitest';
import { confidence, differences, scoreCandidate, type CitedReference } from '../../src/match/score.js';
import { work } from '../helpers.js';

const deep = work({
  doi: '10.1038/nature14539',
  title: 'Deep learning',
  authors: [{ family: 'LeCun', given: 'Yann' }, { family: 'Bengio', given: 'Yoshua' }, { family: 'Hinton', given: 'Geoffrey' }],
  year: 2015,
  years: [2015],
  journal: 'Nature',
  volume: '521',
  issue: '7553',
  pages: '436-444',
});

const base: CitedReference = {
  raw: 'LeCun Y, Bengio Y, Hinton G. Deep learning. Nature. 2015;521:436-444.',
  title: 'Deep learning',
  authors: ['LeCun Y', 'Bengio Y', 'Hinton G'],
  year: 2015,
  journal: 'Nature',
  volume: '521',
  pages: '436-444',
};

describe('scoreCandidate acceptance', () => {
  it('accepts an exact citation', () => {
    const s = scoreCandidate(base, deep);
    expect(s.accepted).toBe(true);
    expect(differences(base, s)).toEqual([]);
  });

  it('requires support for a short title', () => {
    const noSupport = scoreCandidate({ raw: 'Deep learning.', title: 'Deep learning' }, deep);
    expect(noSupport.accepted).toBe(false);
    const withYear = scoreCandidate({ raw: 'Deep learning (2015).', title: 'Deep learning', year: 2015 }, deep);
    expect(withYear.accepted).toBe(true);
  });

  it('rejects same title when authors and year both contradict', () => {
    const s = scoreCandidate({ ...base, title: 'Deep learning methods for protein folding', authors: ['Smith J'], year: 1990 }, deep);
    expect(s.accepted).toBe(false);
  });

  it('accepts a DOI-only citation via the DOI', () => {
    const s = scoreCandidate({ raw: 'https://doi.org/10.1038/nature14539', doi: '10.1038/nature14539' }, deep, true);
    expect(s.accepted).toBe(true);
    expect(confidence(s, [])).toBeGreaterThanOrEqual(0.9);
  });

  it('treats a DOI that points to a different work as not accepted', () => {
    const s = scoreCandidate({ raw: 'x', title: 'Sleep deprivation and false memory formation in eyewitnesses', authors: ['Kowalczyk P'], year: 2019, doi: '10.1038/nature14539' }, deep, true);
    expect(s.accepted).toBe(false);
  });
});

describe('differences', () => {
  it('flags wrong year and journal as major', () => {
    const ref = { ...base, year: 2012, journal: 'Science' };
    const d = differences(ref, scoreCandidate(ref, deep));
    expect(d.map((x) => [x.field, x.severity])).toEqual([
      ['year', 'major'],
      ['journal', 'major'],
    ]);
  });

  it('treats an off-by-one year as minor', () => {
    const ref = { ...base, year: 2014 };
    const d = differences(ref, scoreCandidate(ref, deep));
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ field: 'year', severity: 'minor' });
  });

  it('flags a wrong first author', () => {
    const ref = { ...base, authors: ['Hassabis D', 'Silver D'] };
    const d = differences(ref, scoreCandidate(ref, deep));
    expect(d.find((x) => x.field === 'authors')).toMatchObject({ severity: 'major' });
  });

  it('lists a missing co-author as minor', () => {
    const ref = { ...base, authors: ['LeCun Y', 'Bengio Y', 'Hinton G', 'Sutskever I'] };
    const d = differences(ref, scoreCandidate(ref, deep));
    expect(d.find((x) => x.field === 'authors')).toMatchObject({ severity: 'minor' });
  });

  it('flags a wrong DOI as major and a wrong page as minor', () => {
    const ref = { ...base, doi: '10.1038/nature14540', pages: '437-444' };
    const d = differences(ref, scoreCandidate(ref, deep));
    expect(d.find((x) => x.field === 'doi')?.severity).toBe('major');
    expect(d.find((x) => x.field === 'pages')?.severity).toBe('minor');
  });

  it('uses the closest of several record years', () => {
    const multi = { ...deep, years: [2014, 2015] };
    const ref = { ...base, year: 2014 };
    expect(differences(ref, scoreCandidate(ref, multi)).find((x) => x.field === 'year')).toBeUndefined();
  });

  it('does not call a venue mismatch major for conference papers', () => {
    const conf = { ...deep, type: 'paper-conference', journal: 'Advances in Neural Information Processing Systems' };
    const ref = { ...base, journal: 'NeurIPS' };
    const d = differences(ref, scoreCandidate(ref, conf));
    expect(d.find((x) => x.field === 'journal')?.severity).toBe('minor');
  });
});

describe('raw-only citations', () => {
  const rec = work({ title: 'Deep learning', authors: [{ family: 'LeCun', given: 'Yann' }, { family: 'Bengio', given: 'Yoshua' }], year: 2015, journal: 'Nature' });
  it('accepts a short title when the raw text names an author and the year', () => {
    expect(scoreCandidate({ raw: 'LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521, 436-444.' }, rec).accepted).toBe(true);
  });
  it('still rejects a short title with no supporting author or year', () => {
    expect(scoreCandidate({ raw: 'Smith, J. (2003). Deep learning. Some Journal.' }, rec).accepted).toBe(false);
  });
});
