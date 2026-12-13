"""Station search, details, platforms, gates, and train timings endpoints."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Request

from ..models import StationDetail, StationSummary, StationTiming

router = APIRouter(prefix="/stations", tags=["stations"])


@router.get("", response_model=list[StationSummary])
def search_stations(
    request: Request,
    q: str = Query(default="", description="Case-insensitive substring match on station name or ID"),
    line_id: str | None = Query(default=None, description="Filter stations by line ID"),
    interchange_only: bool = Query(default=False, description="Return only interchange stations"),
) -> list[StationSummary]:
    graph = request.app.state.graph
    needle = q.strip().lower()
    results: list[StationSummary] = []

    for st in graph.raw["stations"]:
        if line_id and line_id not in st["lines"]:
            continue
        if interchange_only and not st["is_interchange"]:
            continue
        if needle and needle not in st["name"].lower() and needle not in st["id"].lower():
            continue
        results.append(
            StationSummary(
                id=st["id"],
                name=st["name"],
                name_hi=st.get("name_hi", ""),
                lat=st["lat"],
                lon=st["lon"],
                lines=st["lines"],
                is_interchange=st["is_interchange"],
                layout=st.get("layout", "Unknown"),
            )
        )
    return results


@router.get("/{station_id}", response_model=StationDetail)
def get_station_detail(station_id: str, request: Request) -> StationDetail:
    graph = request.app.state.graph
    st = graph.stations_by_id.get(station_id)
    if not st:
        raise HTTPException(status_code=404, detail=f"Station '{station_id}' not found.")

    raw_timings = graph.raw.get("timings", {}).get(station_id, [])
    timings: list[StationTiming] = []
    for t in raw_timings:
        line_meta = graph.lines_by_id.get(t["line_id"], {})
        timings.append(
            StationTiming(
                line_id=t["line_id"],
                line_name=line_meta.get("name", t["line_id"]),
                line_color=line_meta.get("color", "#1A6DD1"),
                direction_id=t["direction_id"],
                towards=t["towards"],
                platform=t.get("platform", "Platform 1"),
                schedule=t["schedule"],
            )
        )

    return StationDetail(
        id=st["id"],
        name=st["name"],
        name_hi=st.get("name_hi", ""),
        lat=st["lat"],
        lon=st["lon"],
        lines=st["lines"],
        is_interchange=st["is_interchange"],
        layout=st.get("layout", "Unknown"),
        platforms=st["platforms"],
        gates=st.get("gates", []),
        facilities=st.get("facilities", []),
        parking=st.get("parking"),
        timings=timings,
    )
