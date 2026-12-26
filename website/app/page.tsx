import Image from "next/image";
import type { ReactNode } from "react";
import { CopyButton, RevealOnScroll } from "@/components/client";
import * as I from "@/components/icons";

const REPO = "https://github.com/suryanshuverma0/sourcecheck";
const AUTHOR = "https://www.suryanshuverma.com.np";
const BLOG = `${AUTHOR}/blog/sourcecheck-claude-plugin-citation-checker`;

const INSTALL = `/plugin marketplace add suryanshuverma0/sourcecheck
/plugin install sourcecheck@sourcecheck`;
const TEST_PROMPT = `Are these references real?
1. LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521, 436–444.
2. Smithson, R. (2021). Quantum gradient folding in transformer attention. Journal of Neural Computing, 14, 1–19.`;

/* Verdict colours, shared by chips, rows and cards */
const tone = {
  ok: "text-emerald-400 border-emerald-400/35 bg-emerald-400/8",
  mm: "text-amber-400 border-amber-400/35 bg-amber-400/8",
  nf: "text-slate-400 border-slate-400/35 bg-slate-400/8",
  rt: "text-red-400 border-red-400/40 bg-red-400/8",
  dl: "text-violet-400 border-violet-400/40 bg-violet-400/8",
  uc: "text-cyan-400 border-cyan-400/35 bg-cyan-400/7",
} as const;
type Tone = keyof typeof tone;

/* ---------- small building blocks ---------- */

function Section({ id, className = "", children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-16 py-18 sm:py-24 ${className}`}>
      <div className="mx-auto max-w-6xl px-6">{children}</div>
    </section>
  );
}

function Head({ eyebrow, title, sub, center }: { eyebrow: string; title: ReactNode; sub?: ReactNode; center?: boolean }) {
  return (
    <div className={`reveal mb-12 ${center ? "text-center" : ""}`}>
      <p className="mb-3 text-[13px] font-bold tracking-[0.14em] text-brand-light uppercase">{eyebrow}</p>
      <h2 className="mb-4 text-[clamp(30px,3.6vw,42px)] leading-[1.12] font-extrabold tracking-[-0.03em] text-balance">{title}</h2>
      {sub && <p className={`max-w-2xl text-lg text-muted ${center ? "mx-auto" : ""}`}>{sub}</p>}
    </div>
  );
}

function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`reveal rounded-2xl border border-ink-line bg-ink-850 p-6 ${className}`}>{children}</div>;
}

function Chip({ t, children }: { t: Tone; children: ReactNode }) {
  return <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone[t]}`}>{children}</span>;
}

const btn =
  "inline-flex items-center gap-2 rounded-[10px] border font-semibold transition hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-light";
const btnPrimary = `${btn} border-transparent bg-linear-to-b from-[#5b95ff] to-[#3d74f0] text-white shadow-[0_6px_24px_-8px_rgba(79,140,255,.7),inset_0_1px_0_rgba(255,255,255,.2)]`;
const btnGhost = `${btn} border-ink-line2 bg-white/2 text-fg hover:border-[#3b4d75] hover:bg-white/5`;

/* ---------- sections ---------- */

function Nav() {
  return (
    <header className="sticky top-0 z-50 border-b border-white/6 bg-ink-950/80 backdrop-blur-md backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-7 px-6">
        <a href="#top" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
          <Image src="/logo.png" alt="" width={28} height={28} className="rounded-[7px]" unoptimized />
          SourceCheck
        </a>
        <nav aria-label="Sections" className="ml-2 hidden gap-6 text-[14.5px] text-muted lg:flex">
          {[["Features", "#features"], ["Claim check", "#claims"], ["How it works", "#how"], ["Privacy", "#privacy"], ["FAQ", "#faq"]].map(([l, h]) => (
            <a key={h} href={h} className="hover:text-fg">{l}</a>
          ))}
        </nav>
        <div className="ml-auto flex gap-2.5">
          <a href={REPO} className={`${btnGhost} px-3 py-1.5 text-sm max-sm:hidden`}>
            <I.GitHub className="size-4.5" /> GitHub
          </a>
          <a href="#start" className={`${btnPrimary} px-3 py-1.5 text-sm whitespace-nowrap`}>Get it free</a>
        </div>
      </div>
    </header>
  );
}

const reportRows: { t: Tone; v: string; title: string; note: ReactNode }[] = [
  { t: "rt", v: "RETRACTED", title: "Wakefield et al. (1998), The Lancet", note: "Retraction notice 2010, Retraction Watch. Cite it only as a retracted paper." },
  { t: "nf", v: "NOT FOUND", title: "Okafor et al. (2019), “Transformer-based forecasting of glacial melt”", note: "No match in Crossref, OpenAlex or PubMed. Could not verify: ask for a DOI." },
  {
    t: "mm", v: "MISMATCH", title: "LeCun et al., “Deep learning”",
    note: (<>Year <s className="text-dim">2012</s> → <b className="text-emerald-400">2015</b> · Journal <s className="text-dim">Science</s> → <b className="text-emerald-400">Nature</b> · corrected citation supplied</>),
  },
  { t: "dl", v: "DEAD LINK", title: "nature.com/articles/replication-crisis-summary-2019", note: "HTTP 404 after redirects. Find the new address or an archived copy." },
  { t: "ok", v: "VERIFIED", title: "“most claimed research findings are false”", note: "Found word for word in the open-access full text of Ioannidis (2005)." },
];

function Hero() {
  return (
    <div id="top" className="relative overflow-hidden pt-14 pb-16 sm:pt-21 sm:pb-18">
      <div aria-hidden className="pointer-events-none absolute inset-x-[-100px] -top-50 h-175 bg-[radial-gradient(600px_320px_at_20%_20%,rgba(79,140,255,.22),transparent_70%),radial-gradient(520px_300px_at_85%_10%,rgba(52,211,238,.13),transparent_70%)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-11 px-6 lg:grid-cols-[1.02fr_1fr] lg:gap-14">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-ink-line2 bg-white/3 py-1.5 pr-3 pl-2 text-[13.5px] text-muted">
            <b className="rounded-full bg-emerald-400/14 px-2 py-0.5 text-xs font-semibold text-emerald-400">Live</b>
            In the Claude plugin directory
          </span>
          <h1 className="mt-5 mb-4.5 text-[clamp(38px,5.2vw,60px)] leading-[1.05] font-extrabold tracking-[-0.035em] text-balance">
            Are your sources real,{" "}
            <span className="bg-linear-to-r from-[#8fb6ff] to-[#5ee0f5] bg-clip-text text-transparent">and do they say what you claim?</span>
          </h1>
          <p className="mb-7.5 max-w-xl text-[19px] text-muted">
            SourceCheck is a free Claude plugin that checks a document before you send it: invented or retracted references, wrong citation details,
            cited papers that don&apos;t back your sentence, misquotes and dead links. Every finding comes with its evidence.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="#start" className={`${btnPrimary} px-5 py-3 text-base`}>Add it to Claude <I.Arrow className="size-4.5" /></a>
            <a href="#demo" className={`${btnGhost} px-5 py-3 text-base`}>Watch the demo</a>
          </div>
          <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[14.5px] text-muted">
            {["Free and open source", "No account or API key", "Read-only, stores nothing"].map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5"><I.Check className="size-4 text-emerald-400" />{t}</span>
            ))}
          </div>
        </div>

        <div
          role="img"
          aria-label="Example SourceCheck report: one retracted paper, one reference that could not be verified, one citation with the wrong year and journal, one dead link and one quote verified word for word."
          className="overflow-hidden rounded-[18px] border border-ink-line2 bg-linear-to-b from-[#121c33] to-[#0e1629] shadow-[0_40px_80px_-30px_rgba(0,0,0,.7)]"
        >
          <div className="flex items-center gap-2 border-b border-ink-line px-4 py-3">
            {[0, 1, 2].map((i) => <i key={i} className="size-2.5 rounded-full bg-ink-line2" />)}
            <span className="ml-2 font-mono text-[13px] text-dim">essay.docx · SourceCheck report</span>
          </div>
          <div className="p-4.5">
            <p className="mb-3.5 text-[15px] font-bold">12 checked · 6 verified · 1 mismatch · 2 not found · 1 retracted · 1 dead link</p>
            <div className="grid gap-2">
              {reportRows.map((r, i) => (
                <div
                  key={r.v}
                  style={{ animationDelay: `${0.15 + i * 0.2}s` }}
                  className="row-anim grid animate-row-in items-start gap-3 rounded-[11px] border border-ink-line bg-white/1.5 p-3 opacity-0 sm:grid-cols-[112px_1fr]"
                >
                  <span className={`justify-self-start rounded-[7px] border px-2 py-0.5 text-center text-[11.5px] font-bold tracking-wide whitespace-nowrap sm:justify-self-stretch ${tone[r.t]}`}>{r.v}</span>
                  <div className="text-sm leading-snug">
                    <b className="font-semibold">{r.title}</b>
                    <small className="mt-1 block text-[12.8px] text-muted">{r.note}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Strip() {
  return (
    <div aria-label="Data sources" className="border-y border-ink-line bg-ink-900">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8.5 gap-y-3.5 px-6 py-5.5">
        <p className="text-[13px] tracking-[0.12em] text-dim uppercase">Checked against</p>
        {["Crossref", "Retraction Watch", "OpenAlex", "PubMed", "Europe PMC", "Unpaywall"].map((s) => (
          <span key={s} className="text-[15.5px] font-semibold tracking-tight text-muted">{s}</span>
        ))}
      </div>
    </div>
  );
}

function Problem() {
  return (
    <Section>
      <Head
        eyebrow="The problem"
        title={<>Citation mistakes come in two kinds.<br className="hidden sm:block" /> Most tools catch only one.</>}
        sub="AI writing tools, rushed drafts and copied bibliographies all produce references that look right. Reviewers, teachers and readers rarely have time to open every source."
      />
      <div className="grid gap-5 md:grid-cols-2">
        <Card className="p-7">
          <Chip t="rt">The obvious one</Chip>
          <h3 className="mt-3.5 mb-2 text-[21px] font-bold tracking-tight">The invented reference</h3>
          <p className="text-muted">A plausible title, real-sounding authors, a real journal, and a paper that doesn&apos;t exist. Reference checkers can catch this.</p>
          <div className="mt-4.5 rounded-[10px] border border-ink-line bg-[#0b1325] px-4 py-3.5 font-mono text-[13px] leading-relaxed text-[#c6d0e3]">
            Smithson, R. (2021). Quantum gradient folding in transformer attention. <i>J. Neural Computing</i>, 14, 1–19.
            <br /><span className="text-red-400">→ No record in Crossref, OpenAlex or PubMed</span>
          </div>
        </Card>
        <Card className="p-7">
          <Chip t="mm">The subtle one</Chip>
          <h3 className="mt-3.5 mb-2 text-[21px] font-bold tracking-tight">The real paper that never said it</h3>
          <p className="text-muted">The reference is perfect, but the sentence citing it claims something the paper doesn&apos;t say. Almost nothing checks this. SourceCheck does.</p>
          <div className="mt-4.5 rounded-[10px] border border-ink-line bg-[#0b1325] px-4 py-3.5 font-mono text-[13px] leading-relaxed text-[#c6d0e3]">
            “…found it was only <span className="text-red-400">70%</span> effective” (Polack et al., 2020)
            <br /><span className="text-emerald-400">→ The paper reports 95% efficacy. 70% appears nowhere in it.</span>
          </div>
        </Card>
      </div>
    </Section>
  );
}

const features = [
  { icon: I.Doc, title: "Real references", text: "Every entry looked up in Crossref, OpenAlex and PubMed, in any citation style." },
  { icon: I.Lines, title: "Correct details", text: "Year, journal, authors, volume and pages compared field by field, with a corrected citation." },
  { icon: I.Ban, title: "Retractions", text: "Flags retracted papers using Retraction Watch data, cross-checked with OpenAlex and PubMed." },
  { icon: I.Quote, title: "Quotes", text: "Searches the source's open text for each quotation and shows the real wording if it differs." },
  { icon: I.Link, title: "Links", text: "Finds dead links and pages that moved, and tells blocked pages apart from missing ones." },
  { icon: I.Scale, title: "Consistency", text: "Numbers that disagree between abstract, text and tables, and percentages that don't add up." },
  { icon: I.Pen, title: "Grammar and patterns", text: "Proofreads the text and points out AI-writing patterns with locations. Never a made-up score." },
];

function Features() {
  const ic = "mb-3.5 grid size-10 place-items-center rounded-[11px] bg-brand/12 text-brand-light";
  return (
    <Section id="features" className="pt-0!">
      <Head
        eyebrow="What it checks"
        title="One request. Your whole document, checked."
        sub="Ask Claude to check a PDF, Word document, Markdown file or pasted text. SourceCheck runs every check and returns one report, problems first."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="reveal rounded-2xl border border-brand/35 bg-linear-to-br from-brand/14 via-cyan/6 to-ink-850 p-5.5 sm:col-span-2">
          <span className="float-right rounded-full border border-cyan/40 px-2 py-0.5 text-[11px] font-bold tracking-wide text-cyan">UNIQUE</span>
          <div className={ic}><I.Claim className="size-5" /></div>
          <h3 className="mb-1.5 text-[16.5px] font-bold">Does the source say that?</h3>
          <p className="text-[14.5px] text-muted">
            Fetches the cited paper&apos;s abstract and, where it&apos;s legally open, its full text. Finds the passages that match your sentence,
            checks every number in it, and quotes what the source actually says.
          </p>
        </div>
        {features.map(({ icon: Icon, title, text }) => (
          <div key={title} className="reveal rounded-2xl border border-ink-line bg-ink-850 p-5.5 transition hover:-translate-y-0.5 hover:border-ink-line2">
            <div className={ic}><Icon className="size-5" /></div>
            <h3 className="mb-1.5 text-[16.5px] font-bold">{title}</h3>
            <p className="text-[14.5px] text-muted">{text}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Demo() {
  return (
    <Section id="demo" className="border-y border-ink-line bg-ink-900">
      <Head
        center
        eyebrow="See it work"
        title="Twenty seconds, start to report"
        sub="A real reference verified, an invented one flagged as “could not verify”, and a misreported trial result caught."
      />
      <div className="reveal mx-auto max-w-225 rounded-[18px] border border-ink-line2 bg-linear-to-b from-[#1a2643] to-ink-850 p-2.5 shadow-[0_50px_90px_-40px_rgba(0,0,0,.8)]">
        <Image
          src="/demo.gif"
          width={800}
          height={450}
          unoptimized
          className="w-full rounded-[11px]"
          alt="SourceCheck demo: Claude checks three references and a claim, verifying one, flagging one as not found, and catching a misreported number."
        />
      </div>
    </Section>
  );
}

function Claims() {
  const steps: [string, string][] = [
    ["Finds the citing sentence", "for each verified reference in your document."],
    ["Fetches the source:", "the abstract, plus the full text when it's legally open."],
    ["Ranks passages and checks every number,", "including spelled-out ones like “thirty-six percent”."],
    ["Shows the evidence.", "Claude's assessment is labelled as its reading, so you can check it yourself."],
  ];
  return (
    <Section id="claims">
      <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
        <div className="reveal">
          <p className="mb-3 text-[13px] font-bold tracking-[0.14em] text-brand-light uppercase">Claim support</p>
          <h2 className="mb-4 text-[clamp(30px,3.6vw,42px)] leading-[1.12] font-extrabold tracking-[-0.03em]">The check no reference manager does</h2>
          <p className="text-lg text-muted">A real citation can still carry a false claim. SourceCheck reads the source for you and shows its own words next to yours.</p>
          <ol className="mt-7 grid gap-3.5">
            {steps.map(([b, rest], i) => (
              <li key={b} className="grid grid-cols-[32px_1fr] gap-3 text-muted">
                <span className="grid size-7 place-items-center rounded-lg bg-brand/14 text-[13px] font-bold text-brand-light">{i + 1}</span>
                <span><b className="text-fg">{b}</b> {rest}</span>
              </li>
            ))}
          </ol>
        </div>
        <div aria-label="Example claim check" className="reveal rounded-[18px] border border-ink-line2 bg-ink-850 p-6">
          <p className="mb-2 text-xs font-bold tracking-widest text-dim uppercase">Your sentence</p>
          <p className="mb-4.5 rounded-xl border border-red-400/25 bg-red-400/6 px-4 py-3.5">
            “Polack et al. (2020) found the vaccine was only <mark className="rounded bg-red-400/20 px-1 text-[#ffd2d2]">70% effective</mark> and that{" "}
            <mark className="rounded bg-red-400/20 px-1 text-[#ffd2d2]">most participants had severe adverse events</mark>.”
          </p>
          <p className="mb-2 text-xs font-bold tracking-widest text-dim uppercase">What the source says · full text</p>
          <p className="mb-4.5 rounded-xl border border-emerald-400/22 bg-emerald-400/5 px-4 py-3.5">
            “BNT162b2 was <mark className="rounded bg-emerald-400/20 px-1 text-[#c9f7e4]">95% effective</mark> in preventing Covid-19…” · “The incidence of serious adverse events was{" "}
            <mark className="rounded bg-emerald-400/20 px-1 text-[#c9f7e4]">low</mark> and was similar in the vaccine and placebo groups.”
          </p>
          <div className="flex flex-wrap items-center gap-2.5 border-t border-ink-line pt-4">
            <Chip t="rt">❌ Not supported</Chip>
            <span className="font-mono text-[13px] text-muted">70% → not found in the source</span>
          </div>
        </div>
      </div>
    </Section>
  );
}

const verdicts: { t: Tone; name: string; text: string; bar: string }[] = [
  { t: "ok", name: "VERIFIED", text: "Found, and the details match the record.", bar: "border-t-emerald-400" },
  { t: "mm", name: "MISMATCH", text: "Real, but the year, journal, authors or pages are wrong. A corrected citation is supplied.", bar: "border-t-amber-400" },
  { t: "nf", name: "NOT FOUND", text: "Could not verify in any database. Never called “fake”: many books and reports aren't indexed.", bar: "border-t-slate-400" },
  { t: "rt", name: "RETRACTED", text: "The paper was retracted or withdrawn, with a link to the notice.", bar: "border-t-red-400" },
  { t: "dl", name: "DEAD LINK", text: "The link returns an error or no longer exists.", bar: "border-t-violet-400" },
  { t: "uc", name: "UNCHECKABLE", text: "Couldn't be checked right now, with the reason. Uncertainty is never reported as a problem.", bar: "border-t-cyan-400" },
];

function Verdicts() {
  return (
    <Section className="pt-0!">
      <Head center eyebrow="Six clear verdicts" title="No vague scores. Just what was found." sub="Every item gets one verdict, and every verdict links to the record it came from." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {verdicts.map((v) => (
          <div key={v.name} className={`reveal rounded-2xl border border-t-3 border-ink-line bg-ink-850 p-5.5 ${v.bar}`}>
            <h3 className={`mb-1.5 font-mono text-[15px] font-bold tracking-wide ${tone[v.t].split(" ")[0]}`}>{v.name}</h3>
            <p className="text-[14.5px] text-muted">{v.text}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function How() {
  const flow = [
    ["01 · Read", "Claude extracts", "References, quotes, links and citing sentences, from PDFs (including two-column papers), Word documents and pasted text."],
    ["02 · Look up", "SourceCheck verifies", "Seven deterministic tools query Crossref, OpenAlex, PubMed, Europe PMC and Unpaywall, and score every candidate match."],
    ["03 · Report", "You get evidence", "One report, problems first. Each finding links to its record or quotes its source, with a suggested fix."],
  ];
  const tools = ["verify_reference", "verify_reference_list", "check_retraction", "check_claim", "find_quote", "check_url", "analyze_writing"];
  return (
    <Section id="how" className="border-y border-ink-line bg-ink-900">
      <Head
        eyebrow="How it works"
        title="Judgment in the model. Facts from the databases."
        sub="Claude reads your document and writes the report. Every lookup is done by plain code with no AI in it, so the same reference always gets the same verdict."
      />
      <div className="grid gap-4 md:grid-cols-3">
        {flow.map(([n, t, p]) => (
          <Card key={n}>
            <span className="font-mono text-[13px] text-brand-light">{n}</span>
            <h3 className="mt-3 mb-2 text-[19px] font-bold">{t}</h3>
            <p className="text-[15px] text-muted">{p}</p>
          </Card>
        ))}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Card>
          <h4 className="mb-2 font-bold">The tools</h4>
          <p className="text-[15px] text-muted">An open-source MCP server, hosted for you. Nothing to install or run.</p>
          <div className="mt-3.5 flex flex-wrap gap-2">
            {tools.map((t) => (
              <code key={t} className="rounded-[7px] border border-ink-line bg-[#0b1325] px-2 py-1 font-mono text-[12.5px] text-[#c6d0e3]">{t}</code>
            ))}
          </div>
        </Card>
        <Card>
          <h4 className="mb-2 font-bold">Built to never cry wolf</h4>
          <p className="text-[15px] text-muted">
            If any database fails or rate-limits a request, the item is <b className="text-fg">Uncheckable</b>, never “not found”. Wrongly calling a real
            paper fake is the worst mistake a checker can make, so SourceCheck is designed and tested against it.
          </p>
        </Card>
      </div>
    </Section>
  );
}

function Numbers() {
  const nums = [
    ["50/50", "references given the correct verdict"],
    ["100%", "precision and recall on every verdict"],
    ["0", "real papers marked “not found”. The build fails if one ever is."],
    ["175", "automated tests, run on every change"],
  ];
  return (
    <Section>
      <Head
        center
        eyebrow="Tested, not promised"
        title="Measured on a public evaluation set"
        sub="50 references: 20 real, 12 real with wrong details, 6 retracted and 12 fabricated. The set and the scripts are in the repository."
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {nums.map(([big, p]) => (
          <Card key={big} className="px-5.5 py-6.5">
            <div className="bg-linear-to-r from-white to-[#9fc0ff] bg-clip-text text-[44px] leading-none font-extrabold tracking-[-0.04em] text-transparent">{big}</div>
            <p className="mt-2.5 text-[14.5px] text-muted">{p}</p>
          </Card>
        ))}
      </div>
      <p className="mt-4.5 text-center text-sm text-dim">
        Results on recorded responses from the live databases. Real documents are messier, so treat every verdict as evidence to check, not a ruling.
      </p>
    </Section>
  );
}

function Who() {
  const who = [
    ["Students", "Check a thesis or essay before you submit it."],
    ["Researchers", "Catch wrong details and retracted papers before review."],
    ["Editors and reviewers", "Screen a manuscript's reference list in minutes."],
    ["Teachers", "See which sources can't be verified, with evidence, not a score."],
    ["Writers and analysts", "Ship reports, articles and AI drafts with sources that hold up."],
  ];
  return (
    <Section className="pt-0!">
      <Head eyebrow="Who it's for" title="Anyone whose name goes on the document" />
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        {who.map(([t, p]) => (
          <Card key={t} className="p-5.5">
            <h3 className="mb-1.5 font-bold">{t}</h3>
            <p className="text-sm text-muted">{p}</p>
          </Card>
        ))}
      </div>
    </Section>
  );
}

const Y = () => <span className="font-bold text-emerald-400">✓</span>;
const D = () => <span className="text-dim">—</span>;

function Compare() {
  const rows: [string, ReactNode, ReactNode, ReactNode][] = [
    ["Is the reference real?", <Y key="y" />, <D key="d" />, <><Y /> Crossref, OpenAlex, PubMed</>],
    ["Are the details right?", "Sometimes", <D key="d" />, <><Y /> Field by field, corrected citation</>],
    ["Retracted?", "Rarely", <D key="d" />, <><Y /> Retraction Watch data</>],
    ["Does the source say what you claim?", <D key="d1" />, <D key="d2" />, <><Y /> Passages quoted, numbers checked</>],
    ["Quotes and links", "Sometimes", <D key="d" />, <><Y /> Open full text, live link checks</>],
    ["AI writing", <D key="d" />, "A percentage", <>Patterns with locations, <b>no score</b></>],
    ["Evidence for each finding", "Varies", "No", <><Y /> Every finding links to its record</>],
  ];
  return (
    <Section className="pt-0!">
      <Head eyebrow="What makes it different" title="More than a reference checker. Fairer than an AI detector." />
      <div className="reveal overflow-x-auto rounded-2xl border border-ink-line bg-ink-850">
        <table className="w-full min-w-170 border-collapse text-[15px]">
          <thead>
            <tr className="bg-white/2 text-left text-[13px] text-muted">
              <th className="px-4.5 py-3.5 font-semibold" />
              <th className="px-4.5 py-3.5 font-semibold">Typical reference checker</th>
              <th className="px-4.5 py-3.5 font-semibold">Typical AI detector</th>
              <th className="bg-brand/7 px-4.5 py-3.5 font-semibold text-brand-light">SourceCheck</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([q, a, b, us]) => (
              <tr key={q} className="border-t border-ink-line">
                <td className="px-4.5 py-3.5 font-medium">{q}</td>
                <td className="px-4.5 py-3.5 text-muted">{a}</td>
                <td className="px-4.5 py-3.5 text-muted">{b}</td>
                <td className="bg-brand/7 px-4.5 py-3.5">{us}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function Privacy() {
  const items = [
    { icon: I.Lock, t: "Read-only", p: "Your files are never changed. Corrected copies are new files, made only when you ask." },
    { icon: I.Bin, t: "Stores nothing", p: "No accounts, no telemetry and no logs of what you check. Only reference details go to the databases, never your sentences." },
    { icon: I.Shield, t: "Safe fetching", p: "Fetched pages are cleaned of instruction-like text and labelled untrusted before Claude sees them. Private network addresses are refused." },
  ];
  return (
    <Section id="privacy" className="pt-0!">
      <Head eyebrow="Privacy" title="Your document stays yours" />
      <div className="grid gap-4 md:grid-cols-3">
        {items.map(({ icon: Icon, t, p }) => (
          <Card key={t}>
            <h3 className="mb-2 flex items-center gap-2.5 text-[17px] font-bold"><Icon className="size-5 text-emerald-400" />{t}</h3>
            <p className="text-[15px] text-muted">{p}</p>
          </Card>
        ))}
      </div>
    </Section>
  );
}

function Start() {
  const code = "relative mt-3 overflow-x-auto rounded-[10px] border border-ink-line bg-[#0a1222] px-4 py-3.5 font-mono text-[13.5px] whitespace-pre text-[#d5def0]";
  const copy = "absolute top-2 right-2 cursor-pointer rounded-[7px] border border-ink-line2 bg-ink-800 px-2.5 py-1 font-sans text-xs font-semibold text-muted hover:text-fg";
  return (
    <Section id="start" className="border-y border-ink-line bg-[radial-gradient(700px_300px_at_50%_0%,rgba(79,140,255,.16),transparent_70%)] bg-ink-900">
      <Head center eyebrow="Get started" title="Free. Nothing to set up." sub="SourceCheck is in the Claude plugin directory for the Claude apps, Cowork and Claude Code." />
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <h3 className="mb-1 text-xl font-bold">Claude apps and Cowork</h3>
          <p className="mb-4 text-sm text-dim">Web, desktop and mobile</p>
          <ol className="list-decimal space-y-1.5 pl-5 text-muted">
            <li>Open the <b className="text-fg">plugin directory</b> in Claude.</li>
            <li>Search for <b className="text-fg">SourceCheck</b> and add it.</li>
            <li>Attach a document and ask: <b className="text-fg">“Check the sources in this.”</b></li>
          </ol>
        </Card>
        <Card>
          <h3 className="mb-1 text-xl font-bold">Claude Code</h3>
          <p className="text-sm text-dim">In your terminal</p>
          <div className={code}>{INSTALL}<CopyButton text={INSTALL} className={copy} goal="Copied install command" /></div>
          <p className="mt-3 text-sm text-dim">Then run <b className="text-fg">/sourcecheck thesis.pdf</b>, or just ask Claude to check a file.</p>
        </Card>
      </div>
      <div className="reveal mt-5">
        <div className="grid items-center gap-5 rounded-2xl border border-ink-line bg-ink-850 p-6 sm:grid-cols-[1fr_auto]">
          <p className="text-muted"><b className="text-fg">Try it in ten seconds.</b> Paste this into Claude after adding SourceCheck. The first reference is real; the second was made up for this test.</p>
          <CopyButton text={TEST_PROMPT} label="Copy test prompt" className={`${btnGhost} cursor-pointer px-4 py-2.5`} />
        </div>
        <div className={`${code} whitespace-pre-wrap`}>{TEST_PROMPT}</div>
      </div>
    </Section>
  );
}

function Faq() {
  const faq: [string, ReactNode][] = [
    ["Is it free?", "Yes. SourceCheck is free and open source under the MIT license. The databases it uses are free public services, so there's no API key or account."],
    ["Does “not found” mean a reference is fake?", "No. It means no matching record was found in Crossref, OpenAlex or PubMed. Many real books, reports, theses, court cases and web pages aren't indexed there. SourceCheck always says “could not verify” and gives the reason."],
    ["Is it an AI detector like Turnitin?", "No. No tool can reliably tell whether a person or an AI wrote a text, so SourceCheck never gives a percentage. It points out concrete writing patterns with locations, and the strongest evidence it offers is about sources: references and quotes that can't be verified."],
    ["Which files can it read?", "PDF (including two-column papers), Word (.docx), Markdown, plain text and BibTeX, or text pasted into the chat."],
    ["Can it check paywalled papers?", "Reference details and retractions, yes. For claim and quote checks it uses the abstract and any legally open full text. If only the abstract is available and it doesn't cover the claim, the result is “can't assess”, never “not supported”."],
    ["What happens to my document?", "Claude reads it in your conversation as usual. The lookup server receives only the items to check, such as a reference, a link or a citing sentence. It stores nothing and logs no request contents."],
    ["Who made it?", <>SourceCheck is built and maintained by <a className="text-brand-light hover:underline" href={AUTHOR}>Suryanshu Verma</a>. Found a wrong verdict? <a className="text-brand-light hover:underline" href={`${REPO}/issues`}>Open an issue</a>: it becomes an evaluation case.</>],
  ];
  return (
    <Section id="faq">
      <Head center eyebrow="FAQ" title="Questions people ask" />
      <div className="mx-auto grid max-w-205 gap-2.5">
        {faq.map(([q, a]) => (
          <details key={q} className="reveal group rounded-[14px] border border-ink-line bg-ink-850 px-5 open:border-ink-line2">
            <summary className="flex cursor-pointer list-none justify-between gap-4 py-4.5 text-[16.5px] font-semibold">
              {q}
              <span aria-hidden className="text-xl leading-none text-muted transition group-open:rotate-45">+</span>
            </summary>
            <p className="mb-4.5 text-muted">{a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

function Final() {
  return (
    <Section className="pt-10! pb-28 text-center">
      <div className="reveal">
        <h2 className="mb-4 text-[clamp(32px,4.2vw,50px)] leading-[1.1] font-extrabold tracking-[-0.03em]">Send it with sources that hold up.</h2>
        <p className="mx-auto max-w-2xl text-lg text-muted">Add SourceCheck to Claude and check your next document before anyone else does.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <a href="#start" className={`${btnPrimary} px-5 py-3 text-base`}>Get SourceCheck free</a>
          <a href={REPO} className={`${btnGhost} px-5 py-3 text-base`}><I.GitHub className="size-4.5" /> Star on GitHub</a>
        </div>
      </div>
    </Section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-ink-line pt-9 pb-12 text-sm text-dim">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-7 gap-y-4 px-6">
        <a href="#top" className="flex items-center gap-2 font-bold text-fg">
          <Image src="/logo.png" alt="" width={22} height={22} className="rounded-md" unoptimized />
          SourceCheck
        </a>
        <span>Made by <a className="text-muted hover:text-fg" href={AUTHOR}>Suryanshu Verma</a> · MIT license</span>
        <div className="flex flex-wrap gap-5 sm:ml-auto">
          {[["GitHub", REPO], ["Blog post", BLOG], ["Privacy", `${REPO}/blob/main/plugin/README.md#privacy`], ["Report an issue", `${REPO}/issues`]].map(([l, h]) => (
            <a key={l} href={h} className="text-muted hover:text-fg">{l}</a>
          ))}
        </div>
      </div>
    </footer>
  );
}

export default function Home() {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[99] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-black">Skip to content</a>
      <Nav />
      <main id="main">
        <Hero />
        <Strip />
        <Problem />
        <Features />
        <Demo />
        <Claims />
        <Verdicts />
        <How />
        <Numbers />
        <Who />
        <Compare />
        <Privacy />
        <Start />
        <Faq />
        <Final />
      </main>
      <Footer />
      <RevealOnScroll />
    </>
  );
}
