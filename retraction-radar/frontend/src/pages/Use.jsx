import Checker from '../components/Checker.jsx'

export default function Use() {
  return (
    <div>
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-alert">Guide</p>
      <h1 className="mt-4 font-serif text-4xl font-semibold leading-[1.1] tracking-tight text-ink">
        How to use Retraction Radar
      </h1>

      <section className="mt-10">
        <h2 className="font-serif text-xl font-semibold text-ink">1 · Get your references in one place</h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          Retraction Radar accepts anything text-based. Easiest paths:
        </p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
          <li>
            <strong className="font-medium text-ink">From a reference manager</strong> — export
            your bibliography as <code className="font-mono text-[13px]">.bib</code> (Zotero, Mendeley,
            JabRef) or <code className="font-mono text-[13px]">.ris</code> (EndNote, most managers).
            DOIs inside are picked up automatically.
          </li>
          <li>
            <strong className="font-medium text-ink">From a manuscript</strong> — copy the reference
            list as plain text. One entry per line works best.
          </li>
          <li>
            <strong className="font-medium text-ink">By hand</strong> — paste DOIs or titles,
            separated by newlines.
          </li>
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="font-serif text-xl font-semibold text-ink">2 · Paste or upload, then check</h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          Drop the file into the box below (or paste text directly) and press
          “Check references”. Each entry is looked up in OpenAlex — the free,
          open index of ~250M works — one request at a time. A 60-reference
          list takes roughly a minute.
        </p>
        <div className="mt-5">
          <Checker />
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-serif text-xl font-semibold text-ink">3 · Read the report</h2>
        <div className="mt-4 overflow-x-auto border border-rule bg-white">
          <table className="min-w-full divide-y divide-rule text-sm">
            <thead>
              <tr className="bg-paper text-left text-xs uppercase tracking-wider text-ink-faint">
                <th className="px-3 py-2.5 font-medium">Column</th>
                <th className="px-3 py-2.5 font-medium">What it tells you</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-ink-soft">
              <tr>
                <td className="px-3 py-2.5 font-mono text-xs text-ink">You cited</td>
                <td className="px-3 py-2.5">The entry exactly as you submitted it.</td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-mono text-xs text-ink">Matched paper</td>
                <td className="px-3 py-2.5">
                  The OpenAlex record it resolved to, with year, venue, and DOI.
                  Click through to verify it's the right paper — title matching
                  is fuzzy for entries without DOIs.
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-mono text-xs text-ink">Cited by</td>
                <td className="px-3 py-2.5">How many papers cite this work.</td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-mono text-xs text-ink">Retracted citers</td>
                <td className="px-3 py-2.5">
                  Papers that are themselves retracted and cite this work.
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-mono text-xs text-ink">Status</td>
                <td className="px-3 py-2.5">
                  <span className="font-mono text-xs uppercase tracking-wider text-alert">retracted</span>,{' '}
                  <span className="font-mono text-xs uppercase tracking-wider text-ok">ok</span>, or{' '}
                  <span className="font-mono text-xs uppercase tracking-wider text-ink-faint">unmatched</span>.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-serif text-xl font-semibold text-ink">4 · Act on it</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
          <li>
            <strong className="font-medium text-ink">retracted</strong> — replace the citation. The
            retraction notice itself is usually citable instead, or find a non-retracted
            source making the same claim.
          </li>
          <li>
            <strong className="font-medium text-ink">unmatched</strong> — check the entry for typos,
            or look it up manually. OpenAlex doesn't index everything (mostly English-language,
            mostly post-2000 work).
          </li>
          <li>
            <strong className="font-medium text-ink">retracted citers &gt; 0</strong> — not an error,
            but a flag. It means retracted papers cite this source; if your claim depends on
            that chain, trace it.
          </li>
        </ul>
        <p className="mt-4 text-sm leading-relaxed text-ink-soft">
          Hit <strong className="font-medium text-ink">Export CSV</strong> to keep the report —
          one row per reference, ready to attach to a review checklist or drop into a
          spreadsheet.
        </p>
      </section>

      <section className="mt-12 border-t border-rule pt-8">
        <h2 className="font-serif text-xl font-semibold text-ink">Limits, honestly</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
          <li>Checks run against OpenAlex, which mirrors publisher retraction notices — coverage is good but not identical to Retraction Watch.</li>
          <li>Title matching can pick the wrong paper for common titles; always click through on unmatched or surprising results.</li>
          <li>Up to 60 entries per check. For longer bibliographies, split the list.</li>
          <li>Everything runs locally — your reference list is sent to OpenAlex for lookup but never stored.</li>
        </ul>
      </section>
    </div>
  )
}
