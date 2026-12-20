import { useRef, useState } from 'react'

const API = '/api'

export default function App() {
  const [docs, setDocs] = useState(null) // [{filename,title,pages,tables,error,_file}]
  const [activeDoc, setActiveDoc] = useState(0)
  const [activeTable, setActiveTable] = useState(0)
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState(null)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef(null)

  function filesFrom(list) {
    return Array.from(list || []).filter((f) => {
      const n = f.name.toLowerCase()
      return n.endsWith('.pdf') || n.endsWith('.zip')
    })
  }

  async function extract(fileList) {
    if (!fileList.length) return
    setLoading(true)
    setError(null)
    setDocs(null)
    setActiveDoc(0)
    setActiveTable(0)
    setFiles(fileList)
    const fd = new FormData()
    fileList.forEach((f) => fd.append('files', f))
    try {
      const res = await fetch(`${API}/extract`, { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || 'Extraction failed')
      // tag docs that came straight from a picked file so single-table export works
      data.documents.forEach((d) => {
        const direct = fileList.find((f) => f.name === d.filename)
        if (direct) d._file = direct
      })
      setDocs(data.documents)
      const total = data.documents.reduce((n, d) => n + (d.tables?.length || 0), 0)
      if (!total) setError('No tables detected in any of the uploaded files.')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function pick(list) {
    const fs = filesFrom(list)
    if (!fs.length) {
      setError('Please choose PDF or ZIP files.')
      return
    }
    extract(fs)
  }

  async function download(format) {
    const doc = docs[activeDoc]
    if (!doc?._file) return
    const fd = new FormData()
    fd.append('file', doc._file)
    fd.append('table_index', activeTable)
    fd.append('format', format)
    const res = await fetch(`${API}/export`, { method: 'POST', body: fd })
    if (!res.ok) {
      const d = await res.json().catch(() => ({}))
      setError(d.detail || 'Export failed')
      return
    }
    saveBlob(await res.blob(), res.headers.get('content-disposition'), `table.${format}`)
  }

  async function exportAll() {
    if (!files.length) return
    setExporting(true)
    setError(null)
    const fd = new FormData()
    files.forEach((f) => fd.append('files', f))
    try {
      const res = await fetch(`${API}/export-all`, { method: 'POST', body: fd })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.detail || 'Export failed')
      }
      saveBlob(await res.blob(), res.headers.get('content-disposition'), 'tablelift-export.zip')
    } catch (e) {
      setError(e.message)
    } finally {
      setExporting(false)
    }
  }

  function saveBlob(blob, cd, fallback) {
    const name = cd?.match(/filename="?([^";]+)"?/)?.[1] || fallback
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
  }

  const doc = docs?.[activeDoc]
  const table = doc?.tables?.[activeTable]
  const totalTables = docs?.reduce((n, d) => n + (d.tables?.length || 0), 0) || 0

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-emerald-700 font-bold text-white">T</span>
            <span className="text-lg font-semibold tracking-tight">TableLift</span>
          </div>
          <span className="text-xs uppercase tracking-widest text-stone-500">PDFs → datasets</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <section className="mb-8 max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Get the data out of the PDFs.
          </h1>
          <p className="mt-3 text-stone-600">
            Drop in one paper — or a whole folder of them as a ZIP. TableLift finds
            every table in every document, rebuilds it as clean rows and columns,
            and exports per-table CSV/JSON or one combined dataset with provenance.
          </p>
        </section>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files) }}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed px-6 py-12 text-center transition ${
            dragging ? 'border-emerald-600 bg-emerald-50' : 'border-stone-300 bg-white hover:border-stone-400'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.zip"
            multiple
            className="hidden"
            onChange={(e) => pick(e.target.files)}
          />
          {loading ? (
            <p className="text-stone-600">Scanning {files.map((f) => f.name).join(', ')} for tables…</p>
          ) : files.length ? (
            <p className="text-stone-700">
              <span className="font-medium">{files.map((f) => f.name).join(', ')}</span>
              <span className="block text-sm text-stone-500">
                {docs ? `${docs.length} document${docs.length === 1 ? '' : 's'} · ${totalTables} table${totalTables === 1 ? '' : 's'} found` : 'click or drop to replace'}
              </span>
            </p>
          ) : (
            <p className="text-stone-600">
              <span className="font-medium text-stone-900">Drop PDFs or a ZIP here</span> or click to browse
              <span className="mt-1 block text-sm text-stone-500">Multiple files and ZIP archives supported. Processed locally — files never leave this machine.</span>
            </p>
          )}
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        {docs && docs.length > 0 && (
          <section className="mt-10">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                {docs.map((d, i) => {
                  const n = d.tables?.length || 0
                  const bad = d.error
                  return (
                    <button
                      key={i}
                      onClick={() => { setActiveDoc(i); setActiveTable(0) }}
                      title={d.title || d.filename}
                      className={`max-w-56 truncate rounded-md px-3 py-1.5 text-left text-sm font-medium transition ${
                        i === activeDoc
                          ? 'bg-emerald-700 text-white'
                          : bad
                            ? 'bg-red-50 text-red-700 ring-1 ring-red-200 hover:bg-red-100'
                            : 'bg-white text-stone-700 ring-1 ring-stone-300 hover:bg-stone-100'
                      }`}
                    >
                      {d.filename.split('/').pop()}
                      <span className="ml-1.5 text-xs opacity-70">
                        {bad ? '⚠' : `${n} tbl`}
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="ml-auto flex gap-2">
                {doc?._file && table && (
                  <>
                    <button
                      onClick={() => download('csv')}
                      className="rounded-md bg-stone-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-stone-700"
                    >
                      CSV
                    </button>
                    <button
                      onClick={() => download('json')}
                      className="rounded-md bg-white px-4 py-1.5 text-sm font-medium text-stone-900 ring-1 ring-stone-300 hover:bg-stone-100"
                    >
                      JSON
                    </button>
                  </>
                )}
                <button
                  onClick={exportAll}
                  disabled={exporting || !totalTables}
                  className="rounded-md bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  {exporting ? 'Exporting…' : `Export all → ZIP (${totalTables} tables)`}
                </button>
              </div>
            </div>

            {doc?.error && (
              <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{doc.filename}: {doc.error}</p>
            )}

            {doc && !doc.error && doc.tables.length === 0 && (
              <p className="rounded-lg bg-stone-100 px-4 py-3 text-sm text-stone-600">
                No tables detected in {doc.filename}.
              </p>
            )}

            {doc && doc.tables.length > 0 && (
              <>
                {doc.title && (
                  <p className="mb-2 text-sm text-stone-500">
                    <span className="text-stone-700">{doc.title}</span>
                    {' · '}{doc.pages} pages
                  </p>
                )}
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {doc.tables.map((t, i) => (
                    <button
                      key={i}
                      onClick={() => setActiveTable(i)}
                      className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                        i === activeTable ? 'bg-stone-900 text-white' : 'bg-white text-stone-700 ring-1 ring-stone-300 hover:bg-stone-100'
                      }`}
                    >
                      T{i + 1} <span className="opacity-70">p.{t.page}</span>
                    </button>
                  ))}
                </div>

                {table && (
                  <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
                    <table className="min-w-full divide-y divide-stone-200 text-sm">
                      <thead className="bg-stone-100">
                        <tr>
                          {table.rows[0].map((h, i) => (
                            <th key={i} className="px-3 py-2 text-left font-semibold text-stone-700">
                              {h || `Col ${i + 1}`}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {table.rows.slice(1).map((r, ri) => (
                          <tr key={ri} className={ri % 2 ? 'bg-stone-50' : ''}>
                            {r.map((c, ci) => (
                              <td key={ci} className="whitespace-nowrap px-3 py-1.5 text-stone-600">
                                {c}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </main>

      <footer className="border-t border-stone-200 py-6 text-center text-xs text-stone-400">
        TableLift — built for Blind Spot 2026
      </footer>
    </div>
  )
}
