import { loadConfig } from '../src/config.js';
import { HttpClient } from '../src/net/http.js';
import { MemoryCache } from '../src/net/cache.js';
import { verifyReference } from '../src/tools/verifyReference.js';
import { checkRetraction } from '../src/tools/retraction.js';
import { checkUrl, findQuote } from '../src/tools/web.js';

const config = loadConfig();
const deps = { config, http: new HttpClient({ userAgent: config.userAgent, cache: new MemoryCache() }) };
const show = (label: string, r: any) => console.log(`\n## ${label}\n${r.verdict} conf=${r.confidence ?? ''} ${r.reason ?? r.note}\n  matched=${r.matched?.title ?? ''} ${r.matched?.record_url ?? ''}\n  diffs=${JSON.stringify(r.differences ?? [])}\n  cite=${r.corrected_citation ?? ''}\n  sources=${JSON.stringify(r.sources_checked)}`);

const t0 = Date.now();
show('real, correct', await verifyReference(deps, { raw: 'Vaswani, A., Shazeer, N., Parmar, N., et al. (2017). Attention is all you need. Advances in Neural Information Processing Systems, 30.', title: 'Attention is all you need', authors: ['Vaswani, A.', 'Shazeer, N.', 'Parmar, N.'], year: 2017, journal: 'Advances in Neural Information Processing Systems' }));
show('real, wrong year+journal', await verifyReference(deps, { raw: 'LeCun Y, Bengio Y, Hinton G. Deep learning. Science. 2012;521:436-444.', title: 'Deep learning', authors: ['LeCun Y', 'Bengio Y', 'Hinton G'], year: 2012, journal: 'Science', volume: '521', pages: '436-444' }));
show('retracted', await verifyReference(deps, { raw: 'Wakefield AJ, et al. Ileal-lymphoid-nodular hyperplasia, non-specific colitis, and pervasive developmental disorder in children. Lancet. 1998;351:637-41.', title: 'Ileal-lymphoid-nodular hyperplasia, non-specific colitis, and pervasive developmental disorder in children', authors: ['Wakefield AJ'], year: 1998, journal: 'Lancet' }, 'mla'));
show('fabricated', await verifyReference(deps, { raw: 'Thornton, M. R., & Feldstein, A. (2021). Neural correlates of moral fatigue in emergency physicians: A longitudinal fMRI study. Journal of Cognitive Neuroscience, 33(4), 512-529.', title: 'Neural correlates of moral fatigue in emergency physicians: A longitudinal fMRI study', authors: ['Thornton, M. R.', 'Feldstein, A.'], year: 2021, journal: 'Journal of Cognitive Neuroscience' }));
show('doi only', await verifyReference(deps, { raw: 'https://doi.org/10.1038/nature14539' }, 'bibtex'));







console.log(`\nelapsed ${(Date.now()-t0)/1000}s`);
