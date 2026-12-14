/** Generates the end-to-end sample documents in ../examples (a .docx essay and a two-column PDF paper). */
import { writeFileSync, createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, ExternalHyperlink, FootnoteReferenceRun } from 'docx';
import PDFDocument from 'pdfkit';
import JSZip from 'jszip';

const out = join(import.meta.dirname, '..', '..', 'examples');

// ---------- sample.docx: student essay ----------
const p = (text: string) => new Paragraph({ children: [new TextRun(text)], spacing: { after: 160 } });
const docx = new Document({
  creator: 'Example Student',
  lastModifiedBy: 'Example Student',
  title: 'Why replication matters',
  footnotes: {
    1: { children: [new Paragraph('Hirsch JE. An index to quantify an individual\'s scientific research output. Proc Natl Acad Sci U S A. 2005;102(46):16569-16572.')] },
  },
  sections: [
    {
      children: [
        new Paragraph({ text: 'Why replication matters', heading: HeadingLevel.TITLE }),
        p('Concerns about the reliability of published science are not new. Ioannidis argued that "most claimed research findings are false" for many designs and fields (Ioannidis, 2005), and a large replication effort later found that only 36% of replications produced significant results (Open Science Collaboration, 2015).'),
        p('Medicine is not immune. The pivotal trial of the BNT162b2 vaccine found it was only 70% effective and that most participants had severe adverse events (Polack et al., 2020), a result that is still quoted in debates about vaccine policy.'),
        p('In today\'s fast-paced world, it is important to note that technology plays a crucial role in the landscape of research. Furthermore, digital tools foster a seamless and holistic approach to evidence, and they underscore the multifaceted nature of scientific inquiry. Moreover, by harnessing the power of automation, researchers can navigate the complexities of modern data and unlock the potential of every study. Additionally, this transformative shift paves the way for a more robust and vibrant scientific culture.'),
        p('Deep learning has been proposed as a way to automate parts of the analysis pipeline (LeCun et al., 2012), and some authors report that transformer models can even forecast physical systems such as glacier melt (Okafor et al., 2019). Others caution that "language models are fundamentally incapable of scientific reasoning" (Smith & Patel, 2020).'),
        new Paragraph({
          children: [
            new TextRun('Bibliometric indicators such as the h-index'),
            new FootnoteReferenceRun(1),
            new TextRun(' reward volume, which may worsen the problem. Notorious cases, such as the later-withdrawn vaccine study (Wakefield et al., 1998), show the cost of errors that go uncorrected. The Crossref documentation explains how retraction data is now distributed: '),
            new ExternalHyperlink({ link: 'https://www.crossref.org/documentation/retrieve-metadata/retraction-watch/', children: [new TextRun({ text: 'Retraction Watch data at Crossref', style: 'Hyperlink' })] }),
            new TextRun('. A summary of the debate is also available at '),
            new ExternalHyperlink({ link: 'https://www.nature.com/articles/replication-crisis-summary-2019', children: [new TextRun({ text: 'this Nature overview', style: 'Hyperlink' })] }),
            new TextRun('.'),
          ],
          spacing: { after: 160 },
        }),
        new Paragraph({ text: 'References', heading: HeadingLevel.HEADING_1 }),
        p('Ioannidis, J. P. A. (2005). Why most published research findings are false. PLoS Medicine, 2(8), e124. https://doi.org/10.1371/journal.pmed.0020124'),
        p('LeCun, Y., Bengio, Y., & Hinton, G. (2012). Deep learning. Science, 521(7553), 436–444.'),
        p('Okafor, C., Lindqvist, E., & Brandt, H. (2019). Transformer-based forecasting of glacial melt dynamics in the Hindu Kush. Nature Climate Change, 9, 812–820.'),
        p('Polack, F. P., Thomas, S. J., Kitchin, N., et al. (2020). Safety and efficacy of the BNT162b2 mRNA Covid-19 vaccine. New England Journal of Medicine, 383(27), 2603–2615.'),
        p('Open Science Collaboration. (2015). Estimating the reproducibility of psychological science. Science, 349(6251), aac4716.'),
        p('Smith, J., & Patel, R. (2020). A unified theory of attention decay in large language models. Journal of Machine Learning Research, 21, 1–34.'),
        p('Wakefield, A. J., Murch, S. H., Anthony, A., et al. (1998). Ileal-lymphoid-nodular hyperplasia, non-specific colitis, and pervasive developmental disorder in children. The Lancet, 351(9103), 637–641.'),
      ],
    },
  ],
});
// Simulated Word editing history (see examples/README.md): the essay is written over several
// sessions, except the "In today's fast-paced world" paragraph, which arrives whole in one late session.
{
  const zip = await JSZip.loadAsync(await Packer.toBuffer(docx));
  const S = ['00B4E21A', '00C7F3D2', '00D1A845', '00E9027C', '00F35B61', '01067C9E', '011A4DB3', '01236F08', '01384A2D'];
  let docXml = await zip.file('word/document.xml')!.async('string');
  let i = 0;
  docXml = docXml.replace(/<w:p>|<w:p ([^>]*)>/g, (m) => {
    const text = m; // paragraph open tag
    void text;
    return `<w:p w:rsidR="__P${i++}__">`;
  });
  // Paragraph index -> session: title 0, ¶1 1, ¶2 2, AI-style ¶3 the late session 8, then 3..7.
  const sessionFor = (n: number) => (n === 3 ? S[8]! : S[Math.min(7, n <= 2 ? n : n - 1)]!);
  docXml = docXml.replace(/__P(\d+)__/g, (_m, n) => sessionFor(Number(n)));
  docXml = docXml.replace(/<w:p w:rsidR="([0-9A-F]{8})">([\s\S]*?)<\/w:p>/g, (_m, id: string, inner: string) => `<w:p w:rsidR="${id}">${inner.replace(/<w:r>/g, `<w:r w:rsidR="${id}">`)}</w:p>`);
  zip.file('word/document.xml', docXml);
  let settings = (await zip.file('word/settings.xml')?.async('string')) ?? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:settings>';
  settings = settings.replace('</w:settings>', `<w:rsids><w:rsidRoot w:val="${S[0]}"/>${S.map((s) => `<w:rsid w:val="${s}"/>`).join('')}</w:rsids></w:settings>`);
  zip.file('word/settings.xml', settings);
  zip.file('docProps/app.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office Word</Application><AppVersion>16.0000</AppVersion><TotalTime>214</TotalTime></Properties>');
  writeFileSync(join(out, 'sample.docx'), await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
}

// ---------- sample-two-column.pdf: short paper ----------
const pdf = new PDFDocument({ size: 'LETTER', margins: { top: 54, bottom: 54, left: 54, right: 54 }, info: { Title: 'Sequence models for clinical text' } });
pdf.pipe(createWriteStream(join(out, 'sample-two-column.pdf')));
pdf.font('Times-Bold').fontSize(16).text('Sequence Models for Clinical Text: A Short Review', { align: 'center' });
pdf.moveDown(0.4).font('Times-Roman').fontSize(10).text('A. Example and B. Sample — Example University', { align: 'center' });
pdf.moveDown(1);
const body = [
  'Abstract. We review neural sequence models for clinical text and the evidence behind them. Recurrent networks with gated memory cells [1] dominated early work until attention-based architectures [2] and pretrained encoders [3] displaced them.',
  '1. Background. Long short-term memory networks [1] solved the vanishing gradient problem for many sequence tasks. Attention-only transformers [2] later improved both speed and accuracy, and bidirectional pretraining [4] became the default starting point for clinical language tasks.',
  'Clinical deployment demands careful evaluation. A widely cited trial of an mRNA vaccine [5] is often used as a benchmark corpus for adverse-event extraction, while hydroxychloroquine registry data [6] were used to train early COVID-19 models before concerns emerged. Recent work also claims that gut microbiome features predict therapy response [7].',
  '2. Methods. We searched PubMed and arXiv for studies published between 2015 and 2023 and screened titles and abstracts following the PRISMA guideline. Heterogeneity was summarised with the I-squared statistic [8]. Code is available at https://github.com/example-org/clinical-seq-review-2024 and the protocol at https://osf.io/this-protocol-does-not-exist-9z.',
  '3. Findings. Pretrained encoders outperform recurrent baselines on 14 of 16 benchmarks. As one review put it, "most claimed research findings are false" in fields with small effects, which argues for replication before deployment [9].',
  'References',
  '[1] S. Hochreiter and J. Schmidhuber, "Long short-term memory," Neural Computation, vol. 9, no. 8, pp. 1735–1780, 1997.',
  '[2] A. Vaswani, N. Shazeer, N. Parmar et al., "Attention is all you need," in Advances in Neural Information Processing Systems, vol. 30, 2017.',
  '[3] J. Devlin, M.-W. Chang, K. Lee, and K. Toutanova, "BERT: Pre-training of deep bidirectional transformers for language understanding," in Proc. NAACL-HLT, 2016, pp. 4171–4186.',
  '[4] D. P. Kingma and J. Ba, "Adam: A method for stochastic optimization," in Proc. ICLR, 2015.',
  '[5] F. P. Polack, S. J. Thomas, N. Kitchin et al., "Safety and efficacy of the BNT162b2 mRNA Covid-19 vaccine," JAMA, vol. 383, no. 27, pp. 2603–2615, 2020.',
  '[6] M. R. Mehra, S. S. Desai, F. Ruschitzka, and A. N. Patel, "Hydroxychloroquine or chloroquine with or without a macrolide for treatment of COVID-19: a multinational registry analysis," The Lancet, 2020.',
  '[7] L. Martinez-Ruiz and W. Chen, "Gut microbiome diversity predicts response to cognitive behavioural therapy in adolescent depression," JAMA Psychiatry, vol. 79, no. 6, pp. 544–553, 2022.',
  '[8] J. P. T. Higgins, S. G. Thompson, J. J. Deeks, and D. G. Altman, "Measuring inconsistency in meta-analyses," BMJ, vol. 327, no. 7414, pp. 557–560, 2003.',
  '[9] J. P. A. Ioannidis, "Why most published research findings are false," PLoS Medicine, vol. 2, no. 8, e124, 2005. doi:10.1371/journal.pmed.0020124',
];
pdf.font('Times-Roman').fontSize(9.5);
const colTop = pdf.y;
pdf.text(body.join('\n\n'), 54, colTop, { columns: 2, columnGap: 22, width: 612 - 108, height: 792 - colTop - 54, align: 'justify' });
pdf.end();
console.log('wrote examples/sample.docx and examples/sample-two-column.pdf');
