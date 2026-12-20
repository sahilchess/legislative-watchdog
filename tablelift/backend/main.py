"""TableLift backend: batch-extract tables from research-paper PDFs.

Accepts multiple PDFs or ZIP archives (of PDFs) — e.g. a systematic review's
PDF collection — and returns structured table data with provenance.

Endpoints:
  POST /api/extract     files[] (pdf or zip) -> {documents: [{filename, title, pages, tables}]}
  POST /api/export      file + table_index + format -> CSV/JSON for one table
  POST /api/export-all  files[] -> ZIP of per-table CSVs + manifest + combined CSV
"""

import csv
import io
import json
import re
import zipfile
from pathlib import Path

import pdfplumber
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

app = FastAPI(title="TableLift")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_FILE_SIZE = 50 * 1024 * 1024   # per uploaded file
MAX_TOTAL_SIZE = 200 * 1024 * 1024  # all uploads combined
MAX_PDFS = 100                      # PDFs extracted per request
MAX_ZIP_MEMBERS = 500


def clean_cell(text: str) -> str:
    if text is None:
        return ""
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"\*+$", "", text).strip()
    return text


def detect_title(page) -> str | None:
    chars = [c for c in page.chars if c["top"] < page.height * 0.35]
    if not chars:
        return None
    max_size = max(c["size"] for c in chars)
    big = sorted(
        (c for c in chars if c["size"] >= max_size - 0.5),
        key=lambda c: (round(c["top"], 1), c["x0"]),
    )
    lines = []
    for c in big:
        if lines and abs(c["top"] - lines[-1][0]) < 2:
            lines[-1][1].append(c)
        else:
            lines.append([c["top"], [c]])
    parts = []
    for _, cs in lines[:3]:
        cs.sort(key=lambda c: c["x0"])
        line, prev = "", None
        for c in cs:
            line += c["text"] if prev is None or c["x0"] - prev < 2 else " " + c["text"]
            prev = c["x1"]
        if line.strip():
            parts.append(line.strip())
    return " ".join(parts)[:300] or None


def extract_tables(pdf_bytes: bytes) -> dict:
    tables = []
    title = None
    page_count = 0
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        page_count = len(pdf.pages)
        if pdf.pages:
            title = detect_title(pdf.pages[0])
        for pageno, page in enumerate(pdf.pages, start=1):
            try:
                found = page.extract_tables()
            except Exception:
                found = []
            for raw in found:
                rows = [[clean_cell(c) for c in (row or [])] for row in raw]
                rows = [r for r in rows if any(r)]
                if not rows:
                    continue
                width = max(len(r) for r in rows)
                rows = [r + [""] * (width - len(r)) for r in rows]
                col_has_data = [any(r[i] for r in rows) for i in range(width)]
                keep = [i for i, ok in enumerate(col_has_data) if ok]
                rows = [[r[i] for i in keep] for r in rows]
                if len(rows) < 2 or len(rows[0]) < 2:
                    continue
                tables.append({"page": pageno, "rows": rows})
    return {"title": title, "pages": page_count, "tables": tables}


async def collect_pdfs(files: list[UploadFile]) -> list[tuple[str, bytes]]:
    """Read uploads; expand .zip archives one level into member PDFs."""
    pdfs: list[tuple[str, bytes]] = []
    total = 0
    for f in files:
        name = f.filename or "upload"
        data = await f.read()
        total += len(data)
        if total > MAX_TOTAL_SIZE:
            raise HTTPException(413, "Total upload too large (max 200 MB)")
        lower = name.lower()
        if lower.endswith(".zip"):
            try:
                zf = zipfile.ZipFile(io.BytesIO(data))
            except zipfile.BadZipFile:
                raise HTTPException(400, f"{name} is not a valid ZIP file")
            members = [m for m in zf.infolist() if not m.is_dir()]
            if len(members) > MAX_ZIP_MEMBERS:
                raise HTTPException(400, f"{name} has too many files (max {MAX_ZIP_MEMBERS})")
            for m in members:
                if len(pdfs) >= MAX_PDFS:
                    raise HTTPException(400, f"Too many PDFs (max {MAX_PDFS})")
                mname = m.filename
                if not mname.lower().endswith(".pdf"):
                    continue
                if m.file_size > MAX_FILE_SIZE:
                    continue
                member = zf.read(m)
                total += len(member)
                if total > MAX_TOTAL_SIZE:
                    raise HTTPException(413, "Total upload too large (max 200 MB)")
                label = f"{Path(name).stem}/{Path(mname).name}"
                pdfs.append((label, member))
        elif lower.endswith(".pdf"):
            if len(data) > MAX_FILE_SIZE:
                raise HTTPException(413, f"{name} too large (max 50 MB)")
            if not data.startswith(b"%PDF"):
                raise HTTPException(400, f"{name} is not a valid PDF")
            pdfs.append((name, data))
        else:
            raise HTTPException(400, f"Unsupported file type: {name} (PDF or ZIP only)")
    if not pdfs:
        raise HTTPException(400, "No PDFs found in upload")
    return pdfs


def stem_of(name: str) -> str:
    return re.sub(r"[^\w\-]+", "_", Path(name).stem)[:80] or "paper"


@app.post("/api/extract")
async def extract(files: list[UploadFile] = File(...)):
    pdfs = await collect_pdfs(files)
    documents = []
    for name, data in pdfs:
        doc = {"filename": name, "title": None, "pages": 0, "tables": []}
        try:
            result = extract_tables(data)
            doc.update(result)
        except Exception as e:
            doc["error"] = f"Could not parse PDF: {e}"
        documents.append(doc)
    return {"documents": documents}


@app.post("/api/export")
async def export(
    file: UploadFile = File(...),
    table_index: int = Form(...),
    format: str = Form("csv"),
):
    data = await file.read()
    if not data.startswith(b"%PDF"):
        raise HTTPException(400, "File is not a valid PDF")
    result = extract_tables(data)
    if table_index < 0 or table_index >= len(result["tables"]):
        raise HTTPException(404, f"Table index {table_index} out of range")
    rows = result["tables"][table_index]["rows"]
    header, body = rows[0], rows[1:]
    fname = f"{stem_of(file.filename or 'table')}-t{table_index + 1}-p{result['tables'][table_index]['page']}"

    if format == "json":
        records = [dict(zip(header, r)) for r in body]
        payload = json.dumps(
            {"source": file.filename, "page": result["tables"][table_index]["page"],
             "columns": header, "rows": records},
            indent=2,
        )
        return Response(
            payload, media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{fname}.json"'},
        )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(header)
    writer.writerows(body)
    return Response(
        buf.getvalue(), media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{fname}.csv"'},
    )


def table_csv(rows: list[list[str]]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerows(rows)
    return buf.getvalue()


@app.post("/api/export-all")
async def export_all(files: list[UploadFile] = File(...)):
    """ZIP containing: one CSV per table, a manifest.csv, and combined_long.csv."""
    pdfs = await collect_pdfs(files)
    zbuf = io.BytesIO()
    manifest_rows = [["source_file", "table_index", "page", "rows", "cols"]]
    combined_rows: list[list[str]] = []
    max_cols = 0
    table_count = 0

    with zipfile.ZipFile(zbuf, "w", zipfile.ZIP_DEFLATED) as zout:
        for name, data in pdfs:
            try:
                result = extract_tables(data)
            except Exception as e:
                manifest_rows.append([name, "", "", "", f"ERROR: {e}"])
                continue
            base = stem_of(name)
            for ti, table in enumerate(result["tables"], start=1):
                rows = table["rows"]
                header, body = rows[0], rows[1:]
                width = len(header)
                arc = f"tables/{base}__t{ti}__p{table['page']}.csv"
                zout.writestr(arc, table_csv(rows))
                manifest_rows.append(
                    [name, ti, table["page"], len(body), width]
                )
                table_count += 1
                max_cols = max(max_cols, width)
                for ri, r in enumerate(body, start=1):
                    combined_rows.append(
                        [name, table["page"], ti, ri] + r + [""] * (width - len(r))
                    )

        zout.writestr("manifest.csv", table_csv(manifest_rows))
        combined_header = ["source_file", "page", "table_index", "row_index"] + [
            f"col_{i + 1}" for i in range(max_cols)
        ]
        zout.writestr("combined_long.csv", table_csv([combined_header] + combined_rows))

    zbuf.seek(0)
    return Response(
        zbuf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="tablelift-export.zip"'},
    )


@app.get("/api/health")
async def health():
    return {"ok": True}
