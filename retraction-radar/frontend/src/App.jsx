import { useState } from 'react'
import Home from './pages/Home.jsx'
import Use from './pages/Use.jsx'

export default function App() {
  const [page, setPage] = useState('home')

  return (
    <div className="min-h-screen">
      <header className="border-b border-rule">
        <div className="mx-auto flex max-w-3xl items-baseline justify-between px-6 py-5">
          <button
            onClick={() => setPage('home')}
            className="font-serif text-xl font-semibold tracking-tight text-ink"
          >
            Retraction Radar
          </button>
          <nav className="flex items-baseline gap-6 text-sm">
            <button
              onClick={() => setPage('home')}
              className={page === 'home' ? 'text-ink underline decoration-alert underline-offset-4' : 'text-ink-soft hover:text-ink'}
            >
              Check
            </button>
            <button
              onClick={() => setPage('use')}
              className={page === 'use' ? 'text-ink underline decoration-alert underline-offset-4' : 'text-ink-soft hover:text-ink'}
            >
              How to use
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 pb-24 pt-14">
        {page === 'home' ? <Home onNavigate={setPage} /> : <Use />}
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-3xl flex-wrap items-baseline justify-between gap-2 px-6 py-6 text-xs text-ink-faint">
          <span>Retraction Radar — built for Blind Spot 2026</span>
          <span>Data: OpenAlex · Runs locally, references never stored</span>
        </div>
      </footer>
    </div>
  )
}
