"""Routing (min time & min interchanges) and DMRC fare calculation engine."""

from __future__ import annotations

import heapq
import math
from typing import Literal

from .data_loader import MetroGraph
from .models import FareBreakdown, RouteLeg, RoutePlan, RouteStop, StationSummary

INTERCHANGE_TRANSFER_PENALTY_SECS = 100_000
BOARDING_BUFFER_SECS = 60


def _to_station_summary(st: dict) -> StationSummary:
    return StationSummary(
        id=st["id"],
        name=st["name"],
        name_hi=st.get("name_hi", ""),
        lat=st["lat"],
        lon=st["lon"],
        lines=st["lines"],
        is_interchange=st["is_interchange"],
        layout=st.get("layout", "Unknown"),
    )


def calculate_fare(
    graph: MetroGraph,
    from_id: str,
    to_id: str,
    total_distance_km: float,
    used_lines: list[str],
    is_sunday_or_holiday: bool = False,
) -> FareBreakdown:
    fares_cfg = graph.raw["fares"]
    idx_map = graph.fare_station_idx
    base_fare: float | None = None
    source = "gtfs_fare_matrix"

    if from_id in idx_map and to_id in idx_map:
        row = fares_cfg["matrix"][idx_map[from_id]]
        ch = row[idx_map[to_id]]
        if ch != fares_cfg["unknown_char"]:
            price_idx = ord(ch) - int(fares_cfg["char_offset"])
            if 0 <= price_idx < len(fares_cfg["prices"]):
                base_fare = float(fares_cfg["prices"][price_idx])

    if base_fare is None:
        source = "dmrc_distance_slabs"
        slabs = fares_cfg["dmrc_slabs"]["sun_holiday" if is_sunday_or_holiday else "mon_sat"]
        base_fare = float(slabs[-1]["fare"])
        for slab in slabs:
            if total_distance_km <= slab["max_km"]:
                base_fare = float(slab["fare"])
                break
    elif is_sunday_or_holiday:
        # Apply DMRC Sunday/National Holiday 1-slab discount if purely DMRC standard lines
        agencies = {graph.lines_by_id[lid]["agency_id"] for lid in used_lines if lid in graph.lines_by_id}
        if agencies == {"dmrc"}:
            sunday_drop = {21.0: 11.0, 32.0: 21.0, 43.0: 32.0, 54.0: 43.0, 64.0: 54.0}
            base_fare = sunday_drop.get(base_fare, base_fare)

    smart_card = round(base_fare * 0.9, 2)
    off_peak = round(base_fare * 0.8, 2)

    return FareBreakdown(
        currency="INR",
        token_fare=base_fare,
        smart_card_fare=smart_card,
        off_peak_smart_card_fare=off_peak,
        is_sunday_or_holiday=is_sunday_or_holiday,
        source=source,
    )


def find_route(
    graph: MetroGraph,
    from_id: str,
    to_id: str,
    mode: Literal["min_time", "min_interchange"] = "min_time",
    is_sunday_or_holiday: bool = False,
    include_rrts: bool = False,
) -> RoutePlan | None:
    if from_id not in graph.stations_by_id or to_id not in graph.stations_by_id:
        return None
    if from_id == to_id:
        return None

    origin_platforms = graph.stations_by_id[from_id]["platforms"]
    if not origin_platforms:
        return None

    # Auto-enable RRTS if either endpoint is exclusively an RRTS station
    from_lines = set(graph.stations_by_id[from_id]["lines"])
    to_lines = set(graph.stations_by_id[to_id]["lines"])
    effective_include_rrts = include_rrts or from_lines == {"rrts"} or to_lines == {"rrts"}

    # Dijkstra state: (cost, real_time_secs, node_id)
    pq: list[tuple[int, int, str]] = []
    best_cost: dict[str, int] = {}
    best_real_time: dict[str, int] = {}
    parent: dict[str, tuple[str, int, float, bool, str] | None] = {}

    for p in origin_platforms:
        best_cost[p] = 0
        best_real_time[p] = 0
        parent[p] = None
        heapq.heappush(pq, (0, 0, p))

    target_node: str | None = None

    while pq:
        cost, real_t, u = heapq.heappop(pq)
        if cost > best_cost.get(u, 10**18):
            continue

        if graph.node_to_station.get(u) == to_id:
            target_node = u
            break

        for v, t_secs, dist_km, is_transfer, line_id in graph.adjacency.get(u, []):
            if not effective_include_rrts and line_id == "rrts":
                continue
            if is_transfer:
                step_cost = (
                    INTERCHANGE_TRANSFER_PENALTY_SECS + t_secs
                    if mode == "min_interchange"
                    else t_secs + BOARDING_BUFFER_SECS
                )
            else:
                step_cost = t_secs

            new_cost = cost + step_cost
            new_real = real_t + t_secs

            if new_cost < best_cost.get(v, 10**18):
                best_cost[v] = new_cost
                best_real_time[v] = new_real
                parent[v] = (u, t_secs, dist_km, is_transfer, line_id)
                heapq.heappush(pq, (new_cost, new_real, v))

    if target_node is None:
        return None

    # Reconstruct step list
    steps: list[tuple[str, str, int, float, bool, str]] = []
    cur = target_node
    while parent.get(cur) is not None:
        prev_u, t_secs, dist_km, is_transfer, line_id = parent[cur]  # type: ignore[misc]
        steps.append((prev_u, cur, t_secs, dist_km, is_transfer, line_id))
        cur = prev_u
    steps.reverse()

    # Group non-transfer ride steps into legs by line_id
    legs: list[RouteLeg] = []
    current_ride_steps: list[tuple[str, str, int, float, str]] = []

    def flush_leg(transfer_after_secs: int | None = None) -> None:
        if not current_ride_steps:
            return
        lid = current_ride_steps[0][4]
        line_meta = graph.lines_by_id[lid]
        first_st_id = graph.node_to_station[current_ride_steps[0][0]]
        last_st_id = graph.node_to_station[current_ride_steps[-1][1]]

        # Determine direction headsign from first segment (or fallback)
        second_st_id = graph.node_to_station[current_ride_steps[0][1]]
        towards = graph.direction_lookup.get(
            (lid, first_st_id, second_st_id),
            graph.stations_by_id[last_st_id]["name"],
        )
        platform = graph.platform_lookup.get((first_st_id, lid, towards), "Platform 1")

        stop_ids = [first_st_id] + [graph.node_to_station[s[1]] for s in current_ride_steps]
        stops = [
            RouteStop(
                station_id=sid,
                name=graph.stations_by_id[sid]["name"],
                lat=graph.stations_by_id[sid]["lat"],
                lon=graph.stations_by_id[sid]["lon"],
                is_interchange=graph.stations_by_id[sid]["is_interchange"],
            )
            for sid in stop_ids
        ]
        leg_secs = sum(s[2] for s in current_ride_steps)
        leg_dist = round(sum(s[3] for s in current_ride_steps), 2)

        legs.append(
            RouteLeg(
                line_id=lid,
                line_name=line_meta["name"],
                line_color=line_meta["color"],
                line_text_color=line_meta["text_color"],
                towards=towards,
                platform=platform,
                from_station_id=first_st_id,
                from_station_name=graph.stations_by_id[first_st_id]["name"],
                to_station_id=last_st_id,
                to_station_name=graph.stations_by_id[last_st_id]["name"],
                duration_mins=max(1, math.ceil(leg_secs / 60)),
                distance_km=leg_dist,
                stops_count=len(stops) - 1,
                stops=stops,
                transfer_after_mins=math.ceil(transfer_after_secs / 60) if transfer_after_secs else None,
            )
        )
        current_ride_steps.clear()

    for u, v, t_secs, dist_km, is_transfer, line_id in steps:
        if is_transfer:
            flush_leg(transfer_after_secs=t_secs)
        else:
            if current_ride_steps and current_ride_steps[-1][4] != line_id:
                flush_leg(transfer_after_secs=None)
            current_ride_steps.append((u, v, t_secs, dist_km, line_id))
    flush_leg(transfer_after_secs=None)

    total_time_secs = best_real_time[target_node]
    total_distance_km = round(sum(l.distance_km for l in legs), 2)
    total_stops = sum(l.stops_count for l in legs)
    interchanges = max(0, len(legs) - 1)
    used_lines = [l.line_id for l in legs]

    fare = calculate_fare(
        graph=graph,
        from_id=from_id,
        to_id=to_id,
        total_distance_km=total_distance_km,
        used_lines=used_lines,
        is_sunday_or_holiday=is_sunday_or_holiday,
    )

    return RoutePlan(
        mode=mode,
        from_station=_to_station_summary(graph.stations_by_id[from_id]),
        to_station=_to_station_summary(graph.stations_by_id[to_id]),
        total_time_mins=max(1, math.ceil(total_time_secs / 60)),
        total_stops=total_stops,
        interchanges=interchanges,
        total_distance_km=total_distance_km,
        fare=fare,
        legs=legs,
    )
