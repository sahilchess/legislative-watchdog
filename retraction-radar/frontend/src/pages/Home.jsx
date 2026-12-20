import Checker from '../components/Checker.jsx'

export default function Home({ onNavigate }) {
  return (
    <div>
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-alert">Research integrity</p>
      <h1 className="mt-4 font-serif text-4xl font-semibold leading-[1.1] tracking-tight text-ink sm:text-5xl">
        Cited 3,542 times — after it was retracted.
      </h1>
      <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
        Retracted papers keep getting cited for years. Reviewers can't catch it
        by eye, and most reference managers don't check. Retraction Radar reads
        your reference list and tells you which sources have been pulled — and
        which of your citations sit downstream of retracted work.
      </p>

      <section className="mt-14">
        <h2 className="font-serif text-2xl font-semibold text-ink">Check a reference list</h2>
        <p className="mt-2 text-sm text-ink-soft">
          Paste DOIs or titles, or upload a <code className="font-mono text-[13px]">.bib</code>,{' '}
          <code className="font-mono text-[13px]">.ris</code>, <code className="font-mono text-[13px]">.txt</code>, or{' '}
          <code className="font-mono text-[13px]">.csv</code> file. Up to 60 entries per check.
        </p>
        <div className="mt-5">
          <Checker />
        </div>
      </section>

      <section className="mt-16 border-t border-rule pt-10">
        <h2 className="font-serif text-2xl font-semibold text-ink">What is a DOI?</h2>
        <p className="mt-4 leading-relaxed text-ink-soft">
          A <strong className="font-medium text-ink">DOI</strong> (Digital Object Identifier) is a
          permanent ID for a published work — think of it as a passport number for a paper.
          It looks like <code className="font-mono text-[13px] text-ink">10.1038/nature12373</code> and
          resolves to the paper even if it changes journals, publishers, or URLs.
          Because it's permanent and unique, it's the most reliable way to identify a source —
          which is why Retraction Radar keys its checks on DOIs wherever it can find them.
        </p>
        <p className="mt-3 leading-relaxed text-ink-soft">
          No DOIs handy? Paste plain-text titles or a formatted reference list instead —
          entries without DOIs are matched by title search and marked as lower-confidence.
        </p>
      </section>

      <section className="mt-16 border-t border-rule pt-10">
        <h2 className="font-serif text-2xl font-semibold text-ink">What the results mean</h2>
        <dl className="mt-5 space-y-5 text-sm leading-relaxed">
          <div>
            <dt className="font-medium text-ink">Cited by</dt>
            <dd className="mt-1 text-ink-soft">
              Total papers that cite this work in OpenAlex. High counts are normal —
              retracted papers often have huge citation counts precisely because the
              retraction came late.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-ink">Retracted citers</dt>
            <dd className="mt-1 text-ink-soft">
              How many <em>retracted</em> papers cite this work. Non-zero values suggest a
              citation chain propagating findings that have themselves been pulled —
              worth a closer look at who is citing whom.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-ink">Status</dt>
            <dd className="mt-1 text-ink-soft">
              <span className="font-mono text-xs uppercase tracking-wider text-alert">retracted</span> means
              the publisher or index has flagged the work as retracted.{' '}
              <span className="font-mono text-xs uppercase tracking-wider text-ink-faint">unmatched</span> means
              OpenAlex couldn't confidently identify the entry — usually a typo or an
              obscure source.
            </dd>
          </div>
        </dl>
        <p className="mt-6 text-sm text-ink-soft">
          Want the full workflow — what to paste, what to do with the CSV?{' '}
          <button onClick={() => onNavigate('use')} className="text-ink underline decoration-alert underline-offset-4">
            See how to use it
          </button>
          .
        </p>
      </section>

      <section className="mt-16 border-t border-rule pt-10">
        <h2 className="font-serif text-2xl font-semibold text-ink">Why this exists</h2>
        <div className="mt-5 space-y-4 text-sm leading-relaxed text-ink-soft">
          <p>
            Roughly one in a few thousand papers gets retracted — but the citations don't
            stop. Studies of the literature find retracted papers cited thousands of times
            <em>after</em> retraction, because nothing in the normal writing workflow checks.
            Retraction Watch maintains the canonical list, but it's a journalism project,
            not a tool — there's no way to run your own bibliography through it.
          </p>
          <p>
            Retraction Radar is that missing check. It's deliberately small: paste, check,
            export. No accounts, no uploads stored, no paywall — the whole pipeline runs
            on your machine against a free public index.
          </p>
        </div>
      </section>
    </div>
  )
}
