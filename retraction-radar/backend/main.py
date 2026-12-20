"""Retraction Radar backend.

Checks a list of references (DOIs, titles, or raw reference-list text / files)
against OpenAlex and reports:
  - whether each cited work has been retracted
  - total citation count
  - how many RETRACTED papers cite it (citation-contagion signal)

Endpoints:
  POST /api/lookup     { "text": "..." } -> { items: [...], stats: {...} }
  POST /api/export     { "items": [...] } -> CSV report
"""

import csv
import io
import re
from urllib.parse import quote

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

app = FastAPI(title="Retraction Radar")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

OPENALEX = "https://api.openalex.org"
MAILTO = "retraction-radar@example.org"  # polite pool
TIMEOUT = 20.0
MAX_ITEMS = 60

DOI_RE = re.compile(r"10\.\d{4,9}/[^\s\"'<>]+", re.IGNORECASE)


def clean_doi(raw: str) -> str:
    doi = raw.rstrip(".,;:!?\"'")
    # strip trailing ')' only while they'd be unbalanced (DOIs may contain parens)
    while doi.endswith(")") and doi.count(")") > doi.count("("):
        doi = doi[:-1]
    return doi.rstrip("}].,;:!?\"'")


class LookupRequest(BaseModel):
    text: str


class ExportRequest(BaseModel):
    items: list[dict]


def extract_dois(text: str) -> list[str]:
    dois = []
    for m in DOI_RE.finditer(text):
        doi = clean_doi(m.group(0))
        if doi.lower() not in {d.lower() for d in dois}:
            dois.append(doi)
    return dois


def non_doi_lines(text: str) -> list[str]:
    """Lines that look like titles/citations rather than DOIs or bib plumbing."""
    lines = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or DOI_RE.search(line):
            continue
        # skip bib/ris/csv plumbing
        if re.match(r"^(@\w+|%[A-Z]|[A-Z][A-Z0-9_]*\s*=|author,|title,|doi,)", line, re.I):
            # still keep the value part of 'title = "..."' style entries
            m = re.match(r'^\w+\s*=\s*"?(.+?)"?\s*$', line)
            if m and re.match(r"^(title|TI|T1)\b", line.split("=")[0].strip(), re.I):
                lines.append(m.group(1).strip().rstrip("."))
            continue
        if len(line) > 8:
            lines.append(line[:300])
    # dedupe
    seen, out = set(), []
    for l in lines:
        k = l.lower()
        if k not in seen:
            seen.add(k)
            out.append(l)
    return out[:MAX_ITEMS]


async def openalex_get(client: httpx.AsyncClient, url: str, params: dict | None = None):
    p = {"mailto": MAILTO, **(params or {})}
    r = await client.get(url, params=p)
    r.raise_for_status()
    return r.json()


async def resolve_doi(client: httpx.AsyncClient, doi: str) -> dict | None:
    url = f"{OPENALEX}/works/doi:{quote(doi, safe='')}"
    try:
        return await openalex_get(client, url)
    except httpx.HTTPStatusError as e:
        if e.response.status_code == 404:
            return None
        raise


async def search_title(client: httpx.AsyncClient, title: str) -> dict | None:
    data = await openalex_get(
        client,
        f"{OPENALEX}/works",
        {"search": title, "per-page": 1, "select": "id,doi,display_name,publication_year,primary_location,cited_by_count,is_retracted,type"},
    )
    results = data.get("results", [])
    return results[0] if results else None


def work_summary(work: dict, query: str) -> dict:
    loc = work.get("primary_location") or {}
    source = (loc.get("source") or {}).get("display_name") or ""
    return {
        "query": query,
        "found": True,
        "openalex_id": (work.get("id") or "").rsplit("/", 1)[-1],
        "title": work.get("display_name"),
        "year": work.get("publication_year"),
        "venue": source,
        "type": work.get("type"),
        "doi": (work.get("doi") or "").replace("https://doi.org/", "") or None,
        "cited_by": work.get("cited_by_count", 0),
        "is_retracted": bool(work.get("is_retracted")),
        "retracted_citers": None,  # filled below
    }


async def count_retracted_citers(client: httpx.AsyncClient, openalex_id: str) -> int | None:
    try:
        data = await openalex_get(
            client,
            f"{OPENALEX}/works",
            {
                "filter": f"cites:{openalex_id},is_retracted:true",
                "per-page": 1,
                "select": "id",
            },
        )
        return data.get("meta", {}).get("count", 0)
    except Exception:
        return None


@app.post("/api/lookup")
async def lookup(req: LookupRequest):
    text = req.text.strip()
    if not text:
        raise HTTPException(400, "Empty input")

    dois = extract_dois(text)
    titles = non_doi_lines(text)
    queries = [(d, "doi") for d in dois] + [(t, "title") for t in titles]
    if not queries:
        raise HTTPException(400, "No DOIs or citations found in input")
    if len(queries) > MAX_ITEMS:
        queries = queries[:MAX_ITEMS]

    items = []
    async with httpx.AsyncClient(timeout=TIMEOUT) as client:
        for query, kind in queries:
            try:
                work = await resolve_doi(client, query) if kind == "doi" else await search_title(client, query)
            except Exception:
                work = None
            if work is None:
                items.append({"query": query, "kind": kind, "found": False})
                continue
            item = work_summary(work, query)
            item["kind"] = kind
            if item["cited_by"]:
                item["retracted_citers"] = await count_retracted_citers(client, item["openalex_id"])
            else:
                item["retracted_citers"] = 0
            items.append(item)

    found = [i for i in items if i.get("found")]
    stats = {
        "total": len(items),
        "found": len(found),
        "retracted": sum(1 for i in found if i.get("is_retracted")),
        "not_found": sum(1 for i in items if not i.get("found")),
        "retracted_citers_total": sum(i.get("retracted_citers") or 0 for i in found),
    }
    return {"items": items, "stats": stats}


@app.post("/api/export")
async def export(req: ExportRequest):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([
        "query", "matched_title", "year", "venue", "doi", "type",
        "cited_by", "is_retracted", "retracted_papers_citing_it",
    ])
    for i in req.items:
        if not i.get("found"):
            w.writerow([i.get("query"), "NOT FOUND", "", "", "", "", "", "", ""])
            continue
        w.writerow([
            i.get("query"), i.get("title"), i.get("year"), i.get("venue"),
            i.get("doi"), i.get("type"), i.get("cited_by"),
            "yes" if i.get("is_retracted") else "no",
            i.get("retracted_citers") if i.get("retracted_citers") is not None else "",
        ])
    return Response(
        buf.getvalue(), media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="retraction-radar-report.csv"'},
    )


@app.get("/api/health")
async def health():
    return {"ok": True}
