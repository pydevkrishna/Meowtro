"""Load and index metro_data.json for fast in-memory querying and routing."""

from __future__ import annotations

import json
import os
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class MetroGraph:
    raw: dict[str, Any]
    stations_by_id: dict[str, dict[str, Any]]
    lines_by_id: dict[str, dict[str, Any]]
    node_to_station: dict[str, str]
    node_to_line: dict[str, str]
    # adjacency[node_id] -> list of (neighbor_node, time_secs, distance_km, is_transfer, line_id)
    adjacency: dict[str, list[tuple[str, int, float, bool, str]]] = field(default_factory=dict)
    fare_station_idx: dict[str, int] = field(default_factory=dict)
    direction_lookup: dict[tuple[str, str, str], str] = field(default_factory=dict)
    platform_lookup: dict[tuple[str, str, str], str] = field(default_factory=dict)
    search_counts: dict[tuple[str, str], int] = field(default_factory=dict)


def resolve_data_path() -> Path:
    env_path = os.getenv("METRO_DATA_PATH")
    if env_path and Path(env_path).exists():
        return Path(env_path)

    backend_root = Path(__file__).resolve().parent.parent
    bundled = backend_root / "data" / "metro_data.json"
    if bundled.exists():
        return bundled

    pipeline_out = backend_root.parent / "data-pipeline" / "output" / "metro_data.json"
    if pipeline_out.exists():
        return pipeline_out

    raise FileNotFoundError("Could not locate metro_data.json in backend/data or data-pipeline/output.")


def load_metro_graph(data_path: Path | None = None) -> MetroGraph:
    path = data_path or resolve_data_path()
    raw = json.loads(path.read_text(encoding="utf-8"))

    stations_by_id = {s["id"]: s for s in raw["stations"]}
    lines_by_id = {l["id"]: l for l in raw["lines"]}

    node_to_station: dict[str, str] = {}
    node_to_line: dict[str, str] = {}
    for p in raw["platform_nodes"]:
        node_to_station[p["id"]] = p["station_id"]
        node_to_line[p["id"]] = p["line_id"]

    adjacency: dict[str, list[tuple[str, int, float, bool, str]]] = defaultdict(list)
    for e in raw["edges"]:
        adjacency[e["from"]].append((e["to"], int(e["time_secs"]), float(e["distance_km"]), False, e["line_id"]))

    for t in raw["transfers"]:
        to_line = node_to_line.get(t["to"], "")
        adjacency[t["from"]].append((t["to"], int(t["time_secs"]), 0.0, True, to_line))

    fare_station_idx = {sid: idx for idx, sid in enumerate(raw["fares"]["station_ids"])}

    # Build (line_id, from_station_id, to_station_id) -> headsign lookup
    direction_lookup: dict[tuple[str, str, str], str] = {}
    for line_id, seqs in raw.get("line_sequences", {}).items():
        for seq_obj in seqs:
            towards = seq_obj["towards"]
            sts = seq_obj["stations"]
            for i in range(len(sts) - 1):
                direction_lookup[(line_id, sts[i], sts[i + 1])] = towards

    search_counts: dict[tuple[str, str], int] = {}
    for idx, pr in enumerate(raw.get("popular_routes", [])):
        search_counts[(pr["from_id"], pr["to_id"])] = 100 - idx * 5

    platform_lookup: dict[tuple[str, str, str], str] = {}
    for st_id, entries in raw.get("timings", {}).items():
        for entry in entries:
            plat = entry.get("platform")
            if plat:
                platform_lookup[(st_id, entry["line_id"], entry["towards"])] = plat

    return MetroGraph(
        raw=raw,
        stations_by_id=stations_by_id,
        lines_by_id=lines_by_id,
        node_to_station=node_to_station,
        node_to_line=node_to_line,
        adjacency=dict(adjacency),
        fare_station_idx=fare_station_idx,
        direction_lookup=direction_lookup,
        platform_lookup=platform_lookup,
        search_counts=search_counts,
    )
