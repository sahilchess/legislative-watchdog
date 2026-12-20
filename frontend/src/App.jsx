import { useEffect, useMemo, useState } from 'react'

const API = '/api'

const DEFAULT_TOPICS = [
  'student loans',
  'housing',
  'healthcare',
  'AI',
  'climate',
  'consumer protection',
  'school funding',
]

const SEEN_KEY = 'capitolwatch.seen.v1'

function loadSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}')
  } catch {
    return {}
  }
}

export default function App() {
  const [topics, setTopics] = useState(() => {
    const saved = localStorage.getItem('capitolwatch.topics')
    return saved ? JSON.parse(saved) : DEFAULT_TOPICS
  })
  const [draft, setDraft] = useState('')
  const [items, setItems] = useState(null)
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [seen, setSeen] = useState(loadSeen)
  const [expanded, setExpanded] = useState(null)
  const [details, setDetails] = useState({}) // key -> {status:'loading'|'ok'|'err', data}

  const topicParam = topics.join(',')

  async function check() {
    if (!topics.length) {
      setError('Add at least one topic to watch.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API}/bills?topics=${encodeURIComponent(topicParam)}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Fetch failed')
      setItems(data.items)
      setMeta({ scanned: data.scanned, congress: data.congress, matched: data.matched, source: data.source, note: data.note })
      const next = { ...loadSeen() }
      data.items.forEach((b) => { next[b.key] = Date.now() })
      localStorage.setItem(SEEN_KEY, JSON.stringify(next))
      setSeen(next)
      setDetails({})
      setExpanded(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function toggleBill(b) {
    if (expanded === b.key) {
      setExpanded(null)
      return
    }
    setExpanded(b.key)
    if (details[b.key]?.status === 'ok' || details[b.key]?.status === 'loading') return
    setDetails((d) => ({ ...d, [b.key]: { status: 'loading' } }))
    const [congress, type, num] = b.key.split('/')
    try {
      const res = await fetch(`${API}/bill/${congress}/${type}/${num}`)
      const data = await res.json()
      setDetails((d) => ({
        ...d,
        [b.key]: res.ok ? { status: 'ok', data } : { status: 'err' },
      }))
    } catch {
      setDetails((d) => ({ ...d, [b.key]: { status: 'err' } }))
    }
  }

  useEffect(() => {
    localStorage.setItem('capitolwatch.topics', JSON.stringify(topics))
  }, [topics])

  function addTopic() {
    const t = draft.trim().toLowerCase()
    if (t && !topics.includes(t)) setTopics([...topics, t])
    setDraft('')
  }

  function removeTopic(t) {
    setTopics(topics.filter((x) => x !== t))
  }

  const newCount = useMemo(
    () => (items || []).filter((b) => !seen[b.key]).length,
    [items, seen],
  )

  return (
    <div className="min-h-screen">
      <header className="border-b border-rule">
        <div className="mx-auto flex max-w-3xl items-baseline justify-between px-6 py-5">
          <span className="font-serif text-xl font-semibold tracking-tight text-ink">
            Capitol Watch
          </span>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-ink-faint">
            {meta ? `${meta.congress}th Congress · scanned ${meta.scanned} recent bills` : 'federal bills, plain English'}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 pb-24 pt-12">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-alert">Topic watchdog</p>
        <h1 className="mt-4 font-serif text-4xl font-semibold leading-[1.1] tracking-tight text-ink sm:text-5xl">
          Know what Congress is doing about what you care about.
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
          Pick topics. Capitol Watch scans the most recently updated bills in
          Congress, pulls the ones that touch your interests, and shows you the
          sponsor, where the bill stands, and what it actually does — in
          plain English, not legislative jargon.
        </p>

        <section className="mt-10">
          <h2 className="text-sm font-medium uppercase tracking-wider text-ink-faint">Topics to watch</h2>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {topics.map((t) => (
              <span
                key={t}
                className="flex items-center gap-1.5 border border-rule bg-white px-3 py-1.5 text-sm text-ink"
              >
                {t}
                <button
                  onClick={() => removeTopic(t)}
                  className="text-ink-faint hover:text-alert"
                  aria-label={`remove ${t}`}
                >
                  ×
                </button>
              </span>
            ))}
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addTopic()}
              placeholder="add a topic…"
              className="border border-dashed border-rule bg-transparent px-3 py-1.5 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-ink"
            />
          </div>

          <div className="mt-5 flex items-center gap-4">
            <button
              onClick={check}
              disabled={loading}
              className="bg-alert px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#7a191e] disabled:opacity-50"
            >
              {loading ? 'Scanning bills…' : items ? 'Check for updates' : 'Scan Congress'}
            </button>
            {items && (
              <span className="text-sm text-ink-soft">
                {items.length} bills matched · {newCount} new since last check
                {meta?.source === 'snapshot' && ' · snapshot data'}
              </span>
            )}
          </div>

          {error && (
            <p className="mt-4 border-l-2 border-alert bg-alert-soft px-4 py-3 text-sm text-alert">
              {error}
            </p>
          )}
        </section>

        {items && meta?.source === 'snapshot' && (
          <p className="mt-6 border-l-2 border-amber bg-paper px-4 py-3 text-sm text-amber">
            Live Congress.gov feed is rate-limited right now — showing a bundled
            snapshot of recent legislation instead. {meta.note ? `(${meta.note})` : ''}
          </p>
        )}

        {items && (
          <section className="mt-12">
            {items.length === 0 && (
              <p className="border border-rule bg-white px-4 py-6 text-sm text-ink-soft">
                No bills in the recent window match your topics. Try broader
                keywords — matching is on bill titles.
              </p>
            )}
            <ol className="divide-y divide-rule border-y border-rule">
              {items.map((b) => {
                const isNew = !seen[b.key]
                const open = expanded === b.key
                const det = details[b.key]
                const d = det?.status === 'ok' ? det.data : null
                return (
                  <li key={b.key} className="py-5">
                    <div className="flex items-baseline gap-3">
                      <span className="shrink-0 font-mono text-xs font-semibold text-alert">
                        {b.number}
                      </span>
                      <button
                        onClick={() => toggleBill(b)}
                        className="text-left font-serif text-lg font-medium leading-snug text-ink hover:underline decoration-rule underline-offset-4"
                      >
                        {b.title}
                      </button>
                      {isNew && (
                        <span className="shrink-0 bg-alert px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                          new
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-soft sm:pl-10">
                      {d?.sponsor && (
                        <span>
                          {d.sponsor.name}
                          {d.sponsor.party && (
                            <span className="text-ink-faint"> ({d.sponsor.party}-{d.sponsor.state})</span>
                          )}
                        </span>
                      )}
                      {b.latest_action && (
                        <span className="text-ink-faint">
                          latest: {b.latest_action}
                          {b.latest_action_date ? ` · ${b.latest_action_date}` : ''}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5 sm:pl-10">
                      {b.matched_topics.map((t) => (
                        <span key={t} className="bg-paper px-2 py-0.5 font-mono text-[11px] text-ink-soft ring-1 ring-rule">
                          {t}
                        </span>
                      ))}
                    </div>

                    {open && (
                      <div className="mt-4 border-l-2 border-rule pl-4 sm:ml-10">
                        {det?.status === 'loading' && (
                          <p className="text-sm italic text-ink-faint">Loading details…</p>
                        )}
                        {det?.status === 'err' && (
                          <p className="text-sm italic text-ink-faint">
                            Couldn't load details right now — the bill is still on{' '}
                            <a href={b.url} target="_blank" rel="noreferrer" className="underline">Congress.gov</a>.
                          </p>
                        )}
                        {d && (
                          <>
                            {d.summary ? (
                              <p className="text-sm leading-relaxed text-ink-soft">{d.summary}</p>
                            ) : (
                              <p className="text-sm italic text-ink-faint">
                                No official summary published yet — the title and latest
                                action are the most specific description available.
                              </p>
                            )}
                            {d.sponsors_all?.length > 1 && (
                              <p className="mt-2 text-xs text-ink-faint">
                                Also sponsored by: {d.sponsors_all.slice(1).map((s) => s.name).join(', ')}
                              </p>
                            )}
                            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                              {b.url && (
                                <a
                                  href={b.url.replace('format=json', '')}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-ink underline decoration-alert underline-offset-4 hover:text-alert"
                                >
                                  Full bill on Congress.gov ↗
                                </a>
                              )}
                              {b.introduced && (
                                <span className="text-ink-faint">introduced {b.introduced}</span>
                              )}
                              {d.policy_area && (
                                <span className="text-ink-faint">policy area: {d.policy_area}</span>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        )}

        <section className="mt-16 border-t border-rule pt-8">
          <h2 className="font-serif text-xl font-semibold text-ink">How it works</h2>
          <div className="mt-4 grid gap-6 text-sm leading-relaxed text-ink-soft sm:grid-cols-3">
            <div>
              <p className="font-medium text-ink">1 · You pick topics</p>
              <p className="mt-1">Student loans, housing, whatever you actually care about — not a generic news feed.</p>
            </div>
            <div>
              <p className="font-medium text-ink">2 · It watches Congress</p>
              <p className="mt-1">Scans the ~150 most recently updated bills in the current Congress and matches titles against your topics.</p>
            </div>
            <div>
              <p className="font-medium text-ink">3 · You get the gist</p>
              <p className="mt-1">Sponsor, party, latest action, official summary — click a bill for details. No jargon decoding required.</p>
            </div>
          </div>
          <p className="mt-6 text-xs leading-relaxed text-ink-faint">
            Data from the official{' '}
            <a href="https://api.congress.gov" target="_blank" rel="noreferrer" className="underline decoration-rule underline-offset-2 hover:text-ink-soft">
              Congress.gov API
            </a>
            . Federal bills only for now — state legislatures are the next layer.
            Bills are matched on titles, so very short or vague titles may be missed.
          </p>
        </section>
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-3xl flex-wrap items-baseline justify-between gap-2 px-6 py-6 text-xs text-ink-faint">
          <span>Capitol Watch — built for Blind Spot 2026</span>
          <span>Topics and seen-state stay in your browser</span>
        </div>
      </footer>
    </div>
  )
}
