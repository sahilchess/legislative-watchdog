import { useRef, useState } from 'react'

const API = '/api'

const SAMPLE = `10.1016/S0140-6736(97)11096-0
10.1038/nature12373
Ileal-lymphoid-nodular hyperplasia, non-specific colitis, and pervasive developmental disorder
10.1016/j.cell.2006.02.039`

export default function Checker() {
  const [text, setText] = useState('')
  const [items, setItems] = useState(null)
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const fileRef = useRef(null)

  async function lookup() {
    if (!text.trim()) {
      setError('Paste DOIs, titles, or a reference list first.')
      return
    }
    setLoading(true)
    setError(null)
    setItems(null)
    setStats(null)
    try {
      const res = await fetch(`${API}/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Lookup failed')
      setItems(data.items)
      setStats(data.stats)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function loadFile(f) {
    if (!f) return
    const content = await f.text()
    setText((prev) => (prev.trim() ? prev + '\n' : '') + content)
  }

  async function exportCsv() {
    if (!items) return
    const res = await fetch(`${API}/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    })
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'retraction-radar-report.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div className="border border-rule bg-white">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'Paste DOIs, titles, or a reference list here — one per line works best.\n\nDOIs are detected anywhere in the text, including inside .bib and .ris files.'}
          rows={9}
          className="w-full resize-y border-0 bg-transparent p-4 font-mono text-[13px] leading-relaxed text-ink outline-none placeholder:text-ink-faint"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule px-4 py-3">
          <button
            onClick={lookup}
            disabled={loading}
            className="bg-alert px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#7a191e] disabled:opacity-50"
          >
            {loading ? 'Checking against OpenAlex…' : 'Check references'}
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="text-sm text-ink-soft underline decoration-rule underline-offset-4 hover:text-ink"
          >
            Upload .bib / .ris / .txt / .csv
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".bib,.ris,.txt,.csv"
            className="hidden"
            onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = '' }}
          />
          <button
            onClick={() => setText(SAMPLE)}
            className="ml-auto text-sm text-ink-faint underline decoration-rule underline-offset-4 hover:text-ink-soft"
          >
            Load a sample list
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-4 border-l-2 border-alert bg-alert-soft px-4 py-3 text-sm text-alert">
          {error}
        </p>
      )}

      {stats && items && (
        <div className="mt-10">
          <dl className="grid grid-cols-2 gap-px border border-rule bg-rule sm:grid-cols-4">
            <Stat label="References" value={stats.total} />
            <Stat label="Matched" value={stats.found} />
            <Stat label="Retracted" value={stats.retracted} danger />
            <Stat label="Not found" value={stats.not_found} />
          </dl>

          <div className="mt-6 flex flex-wrap items-baseline justify-between gap-3">
            <p className="max-w-xl text-sm leading-relaxed text-ink-soft">
              {stats.retracted > 0
                ? `${stats.retracted} retracted source${stats.retracted === 1 ? '' : 's'} in this list. Every citation to ${stats.retracted === 1 ? 'it' : 'them'} needs replacing — reviewers and readers cannot tell the difference.`
                : stats.retracted_citers_total > 0
                  ? `No retracted sources here, but ${stats.retracted_citers_total} retracted paper${stats.retracted_citers_total === 1 ? '' : 's'} cite work in this list.`
                  : 'Nothing retracted in this list.'}
            </p>
            <button
              onClick={exportCsv}
              className="border border-ink px-4 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-ink hover:text-paper"
            >
              Export CSV
            </button>
          </div>

          <div className="mt-4 overflow-x-auto border border-rule bg-white">
            <table className="min-w-full divide-y divide-rule text-sm">
              <thead>
                <tr className="bg-paper text-left text-xs uppercase tracking-wider text-ink-faint">
                  <th className="px-3 py-2.5 font-medium">#</th>
                  <th className="px-3 py-2.5 font-medium">You cited</th>
                  <th className="px-3 py-2.5 font-medium">Matched paper</th>
                  <th className="px-3 py-2.5 text-right font-medium">Cited by</th>
                  <th className="px-3 py-2.5 text-right font-medium">Retracted citers</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {items.map((it, i) => (
                  <tr key={i} className={it.is_retracted ? 'bg-alert-soft' : ''}>
                    <td className="px-3 py-2.5 text-ink-faint tabular-nums">{i + 1}</td>
                    <td className="max-w-56 truncate px-3 py-2.5 font-mono text-xs text-ink-soft" title={it.query}>
                      {it.query}
                    </td>
                    <td className="px-3 py-2.5">
                      {it.found ? (
                        <div>
                          <a
                            href={`https://openalex.org/${it.openalex_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-ink underline decoration-rule underline-offset-2 hover:decoration-ink"
                          >
                            {it.title}
                          </a>
                          <div className="mt-0.5 font-mono text-xs text-ink-faint">
                            {[it.year, it.venue, it.doi && `doi:${it.doi}`].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-soft">
                      {it.found ? it.cited_by?.toLocaleString() : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {it.found && it.retracted_citers > 0 ? (
                        <span className="font-semibold text-amber">{it.retracted_citers}</span>
                      ) : it.found ? (
                        <span className="text-ink-faint">0</span>
                      ) : '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      {!it.found ? (
                        <span className="font-mono text-xs uppercase tracking-wider text-ink-faint">unmatched</span>
                      ) : it.is_retracted ? (
                        <span className="bg-alert px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wider text-white">retracted</span>
                      ) : (
                        <span className="bg-ok-soft px-2 py-0.5 font-mono text-xs uppercase tracking-wider text-ok">ok</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-ink-faint">
            “Retracted citers” counts papers that are themselves retracted and cite this work —
            a signal that a citation chain may be propagating retracted findings.
            Data from{' '}
            <a href="https://openalex.org" target="_blank" rel="noreferrer" className="underline decoration-rule underline-offset-2 hover:text-ink-soft">
              OpenAlex
            </a>
            .
          </p>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, danger }) {
  return (
    <div className="bg-white px-4 py-3">
      <dt className="text-xs uppercase tracking-wider text-ink-faint">{label}</dt>
      <dd className={`mt-1 font-serif text-3xl tabular-nums ${danger && value > 0 ? 'text-alert' : 'text-ink'}`}>
        {value}
      </dd>
    </div>
  )
}
