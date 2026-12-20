"""Capitol Watch backend — topic-based federal legislation monitor.

GET /api/bills?topics=...      -> recent bills matched against topics (1 API call, cached)
GET /api/bill/{congress}/{type}/{number} -> sponsor + summary detail (lazy, cached)
"""

import json
import re
import time
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Capitol Watch")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

API = "https://api.congress.gov/v3"
KEY = "DEMO_KEY"
CONGRESS = 119
LIST_LIMIT = 150
MAX_MATCHES = 40
CACHE_TTL = 15 * 60  # seconds

_list_cache: dict = {"ts": 0, "bills": []}
_detail_cache: dict[str, tuple[float, dict]] = {}

LABELS = {
    "H": "H.R.", "S": "S.", "HR": "H.R.", "HRES": "H.Res.", "SRES": "S.Res.",
    "HJRES": "H.J.Res.", "SJRES": "S.J.Res.", "HCONRES": "H.Con.Res.",
    "SCONRES": "S.Con.Res.",
}


async def congress_get(client: httpx.AsyncClient, path: str, params: dict | None = None):
    p = {"api_key": KEY, "format": "json", **(params or {})}
    r = await client.get(f"{API}/{path}", params=p)
    r.raise_for_status()
    return r.json()


async def recent_bills(client: httpx.AsyncClient) -> list[dict]:
    if time.time() - _list_cache["ts"] < CACHE_TTL and _list_cache["bills"]:
        return _list_cache["bills"]
    data = await congress_get(
        client,
        "bill",
        {"congress": CONGRESS, "limit": LIST_LIMIT, "sort": "updateDate desc"},
    )
    bills = data.get("bills", [])
    _list_cache["ts"] = time.time()
    _list_cache["bills"] = bills
    return bills


def keywords_for(topics: list[str]) -> list[tuple[str, list[str]]]:
    out = []
    for t in topics:
        label = t.strip()
        if not label:
            continue
        words = [w for w in re.split(r"[^a-z0-9]+", label.lower()) if len(w) > 2]
        pats = [rf"\b{re.escape(label.lower())}\b"] + [
            rf"\b{re.escape(w)}\w*\b" for w in words
        ]
        out.append((label, pats))
    return out


def matched_topics(title: str, topic_pats: list[tuple[str, list[str]]]) -> list[str]:
    low = title.lower()
    return [label for label, pats in topic_pats if any(re.search(p, low) for p in pats)]


def normalize_list_bill(b: dict, matched: list[str]) -> dict:
    t = b["type"].lower()
    return {
        "key": f"{CONGRESS}/{t}/{b['number']}",
        "number": f"{LABELS.get(b['type'].upper(), b['type'].upper() + '.')} {b['number']}",
        "title": b.get("title", ""),
        "introduced": b.get("introducedDate"),
        "latest_action": (b.get("latestAction") or {}).get("text", ""),
        "latest_action_date": (b.get("latestAction") or {}).get("actionDate"),
        "matched_topics": matched,
        "url": b.get("url"),
    }


def sponsor_of(detail: dict) -> dict | None:
    sponsors = detail.get("sponsors") or []
    if not sponsors:
        return None
    s = sponsors[0]
    name = s.get("fullName") or s.get("bioguideId") or ""
    m = re.search(r"\[([A-Z])-(\w+)\]", name)
    party, state = (m.group(1), m.group(2)) if m else ("", "")
    clean = re.sub(r"\s*\[[^\]]*\]", "", name)
    clean = re.sub(r"^(Sen\.|Rep\.|Hon\.)\s*", "", clean).strip()
    return {"name": clean or name, "party": party, "state": state}


@app.get("/api/bills")
async def bills(topics: str = Query(..., description="comma-separated topics")):
    topic_list = [t.strip() for t in topics.split(",") if t.strip()][:8]
    if not topic_list:
        raise HTTPException(400, "Provide at least one topic")
    pats = keywords_for(topic_list)

    async with httpx.AsyncClient(timeout=30) as client:
        try:
            recent = await recent_bills(client)
        except httpx.HTTPStatusError as e:
            if e.response.status_code == 429:
                return snapshot_fallback(pats, "Congress.gov rate limit — showing bundled snapshot of recent legislation")
            raise HTTPException(502, f"Congress.gov error: {e}")
        except Exception as e:
            raise HTTPException(502, f"Congress.gov unreachable: {e}")

        items = []
        for b in recent:
            hits = matched_topics(b.get("title", ""), pats)
            if hits:
                items.append(normalize_list_bill(b, hits))
            if len(items) >= MAX_MATCHES:
                break

        return {
            "congress": CONGRESS,
            "scanned": len(recent),
            "matched": len(items),
            "items": items,
            "source": "live",
        }


def snapshot_fallback(pats, note: str):
    """Serve the bundled snapshot of real legislation when the live API is down."""
    snap_path = Path(__file__).parent / "snapshot.json"
    try:
        snap = json.loads(snap_path.read_text())
    except Exception:
        raise HTTPException(502, note)
    items = []
    for it in snap.get("items", []):
        hits = matched_topics(it.get("title", ""), pats)
        if hits:
            it = dict(it)
            it["matched_topics"] = hits
            items.append(it)
    return {
        "congress": snap.get("congress", CONGRESS),
        "scanned": len(snap.get("items", [])),
        "matched": len(items),
        "items": items[:MAX_MATCHES],
        "source": "snapshot",
        "note": note,
    }


@app.get("/api/bill/{congress}/{bill_type}/{number}")
async def bill_detail(congress: int, bill_type: str, number: str):
    key = f"{congress}/{bill_type.lower()}/{number}"
    hit = _detail_cache.get(key)
    if hit and time.time() - hit[0] < CACHE_TTL:
        return hit[1]
    async with httpx.AsyncClient(timeout=30) as client:
        try:
            data = await congress_get(client, f"bill/{key}")
        except httpx.HTTPStatusError as e:
            if e.response.status_code == 429:
                snap = snapshot_detail(key)
                if snap:
                    return snap
                raise HTTPException(429, "Rate limited — try again shortly")
            raise HTTPException(502, f"Congress.gov error: {e}")
        except Exception as e:
            raise HTTPException(502, f"Congress.gov unreachable: {e}")
    bill = data.get("bill", {})
    out = {
        "key": key,
        "title": bill.get("title"),
        "sponsor": sponsor_of(bill),
        "sponsors_all": [
            {"name": re.sub(r"\s*\[[^\]]*\]", "", s.get("fullName", "")),
             "party_state": (re.search(r"\[([^\]]+)\]", s.get("fullName", "")) or [None, ""])[1]}
            for s in (bill.get("sponsors") or [])[:10]
        ],
        "summary": ((bill.get("summary") or {}).get("text") or "")[:1500] or None,
        "latest_action": (bill.get("latestAction") or {}).get("text"),
        "latest_action_date": (bill.get("latestAction") or {}).get("actionDate"),
        "introduced": bill.get("introducedDate"),
        "origin_chamber": bill.get("originChamber"),
        "policy_area": ((bill.get("policyArea") or {}).get("name")),
        "url": bill.get("url"),
    }
    _detail_cache[key] = (time.time(), out)
    return out


def snapshot_detail(key: str) -> dict | None:
    """Return bundled detail for a snapshot bill, else None."""
    snap_path = Path(__file__).parent / "snapshot.json"
    try:
        snap = json.loads(snap_path.read_text())
    except Exception:
        return None
    for it in snap.get("items", []):
        if it.get("key") == key:
            return {
                "key": key,
                "title": it.get("title"),
                "sponsor": None,
                "sponsors_all": [],
                "summary": it.get("desc") if it.get("snapshot_kind") == "proposed" else None,
                "latest_action": it.get("latest_action"),
                "latest_action_date": it.get("latest_action_date"),
                "introduced": it.get("introduced"),
                "origin_chamber": None,
                "policy_area": None,
                "url": it.get("url"),
            }
    return None


@app.get("/api/health")
async def health():
    return {"ok": True}
