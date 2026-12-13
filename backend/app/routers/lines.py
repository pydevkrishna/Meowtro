"""Lines and interactive map geometry endpoints."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from ..models import LineSummary

router = APIRouter(tags=["lines & map"])


@router.get("/lines", response_model=list[LineSummary])
def list_lines(request: Request) -> list[LineSummary]:
    graph = request.app.state.graph
    return [LineSummary(**l) for l in graph.raw["lines"]]


@router.get("/lines/{line_id}")
def get_line(line_id: str, request: Request) -> dict:
    graph = request.app.state.graph
    line = graph.lines_by_id.get(line_id)
    if not line:
        raise HTTPException(status_code=404, detail=f"Line '{line_id}' not found.")
    return {
        **line,
        "sequences": graph.raw.get("line_sequences", {}).get(line_id, []),
        "shape": graph.raw.get("line_shapes", {}).get(line_id, []),
    }


@router.get("/map")
def get_map_data(request: Request) -> dict:
    graph = request.app.state.graph
    return {
        "lines": graph.raw["lines"],
        "line_shapes": graph.raw.get("line_shapes", {}),
        "stations": [
            {
                "id": s["id"],
                "name": s["name"],
                "lat": s["lat"],
                "lon": s["lon"],
                "lines": s["lines"],
                "is_interchange": s["is_interchange"],
            }
            for s in graph.raw["stations"]
        ],
    }
