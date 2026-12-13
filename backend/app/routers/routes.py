"""Route planning (min time, min interchange, fare) and popular routes endpoints."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request

from ..models import PopularRouteItem, RoutePlanResponse
from ..router_engine import find_route

router = APIRouter(prefix="/routes", tags=["routing"])


@router.get("/plan", response_model=RoutePlanResponse)
def plan_route(
    request: Request,
    from_id: str = Query(..., description="Origin station ID"),
    to_id: str = Query(..., description="Destination station ID"),
    mode: Literal["min_time", "min_interchange", "both"] = Query(default="both"),
    is_sunday_or_holiday: bool = Query(default=False),
    include_rrts: bool = Query(default=False, description="Include Namo Bharat RRTS corridor"),
) -> RoutePlanResponse:
    graph = request.app.state.graph

    if from_id not in graph.stations_by_id:
        raise HTTPException(status_code=404, detail=f"Origin station '{from_id}' not found.")
    if to_id not in graph.stations_by_id:
        raise HTTPException(status_code=404, detail=f"Destination station '{to_id}' not found.")
    if from_id == to_id:
        raise HTTPException(status_code=400, detail="Origin and destination stations must be different.")

    # Record search popularity
    pair = (from_id, to_id)
    graph.search_counts[pair] = graph.search_counts.get(pair, 0) + 1

    min_time_plan = (
        find_route(
            graph,
            from_id,
            to_id,
            mode="min_time",
            is_sunday_or_holiday=is_sunday_or_holiday,
            include_rrts=include_rrts,
        )
        if mode in ("min_time", "both")
        else None
    )
    min_interchange_plan = (
        find_route(
            graph,
            from_id,
            to_id,
            mode="min_interchange",
            is_sunday_or_holiday=is_sunday_or_holiday,
            include_rrts=include_rrts,
        )
        if mode in ("min_interchange", "both")
        else None
    )

    if min_time_plan is None and min_interchange_plan is None:
        raise HTTPException(status_code=404, detail="No metro route found between these stations.")

    return RoutePlanResponse(
        min_time=min_time_plan,
        min_interchange=min_interchange_plan,
    )


@router.get("/popular", response_model=list[PopularRouteItem])
def popular_routes(
    request: Request,
    limit: int = Query(default=8, ge=1, le=20),
) -> list[PopularRouteItem]:
    graph = request.app.state.graph
    preset_labels = {
        (r["from_id"], r["to_id"]): r["label"]
        for r in graph.raw.get("popular_routes", [])
    }

    ranked = sorted(graph.search_counts.items(), key=lambda kv: kv[1], reverse=True)[:limit]
    items: list[PopularRouteItem] = []

    for (from_id, to_id), _score in ranked:
        st_from = graph.stations_by_id.get(from_id)
        st_to = graph.stations_by_id.get(to_id)
        if not st_from or not st_to:
            continue
        plan = find_route(graph, from_id, to_id, mode="min_time")
        label = preset_labels.get((from_id, to_id), f"{st_from['name']} ↔ {st_to['name']}")
        items.append(
            PopularRouteItem(
                from_id=from_id,
                to_id=to_id,
                from_name=st_from["name"],
                to_name=st_to["name"],
                label=label,
                min_time_mins=plan.total_time_mins if plan else None,
                interchanges=plan.interchanges if plan else None,
                token_fare=plan.fare.token_fare if plan else None,
                smart_card_fare=plan.fare.smart_card_fare if plan else None,
                lines=[leg.line_id for leg in plan.legs] if plan else [],
            )
        )
    return items
