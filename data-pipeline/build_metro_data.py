"""Build compact offline-ready metro_data.json for Meowtro from GTFS feeds."""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path
from typing import Any

DEFAULT_GTFS_URL = (
    "https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/delhi/metro-india-metro.zip"
)
DEFAULT_LAYOUT_URL = (
    "https://raw.githubusercontent.com/dhirajt/delhi-metro-stations/master/metro.json"
)

# Curated station facility/gate enrichments (extendable without touching GTFS)
CURATED_STATION_DETAILS: dict[str, dict[str, Any]] = {
    "rajiv_chowk": {
        "parking": False,
        "gates": [
            {"gate": "Gate 1", "towards": "Panchkuian Road / Connaught Place Block A"},
            {"gate": "Gate 2", "towards": "Connaught Place Inner Circle / Block B"},
            {"gate": "Gate 3", "towards": "Palika Bazar / Block C"},
            {"gate": "Gate 4", "towards": "Baba Kharak Singh Marg / Block D"},
            {"gate": "Gate 5", "towards": "Janpath / Block E"},
            {"gate": "Gate 6", "towards": "Connaught Place Block F & G"},
            {"gate": "Gate 7", "towards": "Barakhamba Road / Statesman House"},
            {"gate": "Gate 8", "towards": "Minto Road / Outer Circle"},
        ],
        "facilities": ["Lifts", "Escalators", "Drinking Water", "Restrooms", "ATM", "Customer Care"],
    },
    "kashmere_gate": {
        "parking": True,
        "gates": [
            {"gate": "Gate 1", "towards": "ISBT Kashmere Gate / Inter-State Bus Terminal"},
            {"gate": "Gate 2", "towards": "Lothian Road / St. Stephen's College"},
            {"gate": "Gate 3", "towards": "Mori Gate / Boulevard Road"},
            {"gate": "Gate 4", "towards": "Tis Hazari Court Road"},
            {"gate": "Gate 5", "towards": "Ring Road / Yamuna Bazar"},
            {"gate": "Gate 6", "towards": "ISBT Departure Block"},
        ],
        "facilities": ["Lifts", "Escalators", "Parking", "Restrooms", "Drinking Water", "Food Kiosks"],
    },
    "new_delhi": {
        "parking": True,
        "gates": [
            {"gate": "Gate 1", "towards": "New Delhi Railway Station (Ajmeri Gate)"},
            {"gate": "Gate 2", "towards": "Bhavbhuti Marg / Airport Express Concourse"},
            {"gate": "Gate 3", "towards": "Kamla Market / Minto Road"},
        ],
        "facilities": ["Lifts", "Escalators", "Baggage Check-in (Airport Line)", "Parking", "Restrooms"],
    },
    "hauz_khas": {
        "parking": True,
        "gates": [
            {"gate": "Gate 1", "towards": "Outer Ring Road / Panchsheel Enclave"},
            {"gate": "Gate 2", "towards": "IIT Delhi / Jia Sarai"},
            {"gate": "Gate 3", "towards": "Sarvapriya Vihar / Aurobindo Marg"},
        ],
        "facilities": ["Lifts", "Escalators", "Parking", "Restrooms", "Drinking Water"],
    },
    "igi_airport": {
        "parking": True,
        "gates": [
            {"gate": "Gate 1", "towards": "Terminal 3 Arrivals & Departures"},
            {"gate": "Gate 2", "towards": "Aerocity / Airport Approach Road"},
        ],
        "facilities": ["Lifts", "Escalators", "Luggage Trolleys", "Flight Info Displays", "Restrooms"],
    },
    "chandni_chowk": {
        "parking": False,
        "gates": [
            {"gate": "Gate 1", "towards": "Old Delhi Railway Station"},
            {"gate": "Gate 2", "towards": "Town Hall / Chandni Chowk Main Market"},
            {"gate": "Gate 3", "towards": "Gandhi Maidan / HC Sen Marg"},
            {"gate": "Gate 5", "towards": "Fountain Chowk / Sis Ganj Gurudwara"},
        ],
        "facilities": ["Lifts", "Escalators", "Drinking Water", "Customer Care"],
    },
    "botanical_garden": {
        "parking": True,
        "gates": [
            {"gate": "Gate 1", "towards": "Noida Sector 37 / Amity Side"},
            {"gate": "Gate 2", "towards": "Noida Bus Stand / Express Highway"},
        ],
        "facilities": ["Lifts", "Escalators", "Parking", "Restrooms", "Drinking Water"],
    },
    "anand_vihar": {
        "parking": True,
        "gates": [
            {"gate": "Gate 1", "towards": "Anand Vihar ISBT"},
            {"gate": "Gate 2", "towards": "Anand Vihar Terminal Railway Station"},
        ],
        "facilities": ["Lifts", "Escalators", "Parking", "Restrooms", "Drinking Water"],
    },
}

POPULAR_ROUTES = [
    {"from_id": "rajiv_chowk", "to_id": "millennium_city_centre", "label": "Rajiv Chowk ↔ Millennium City Centre"},
    {"from_id": "new_delhi", "to_id": "igi_airport", "label": "New Delhi ↔ IGI Airport (T3)"},
    {"from_id": "kashmere_gate", "to_id": "hauz_khas", "label": "Kashmere Gate ↔ Hauz Khas"},
    {"from_id": "noida_electronic_city", "to_id": "rajiv_chowk", "label": "Noida Electronic City ↔ Rajiv Chowk"},
    {"from_id": "anand_vihar", "to_id": "new_delhi", "label": "Anand Vihar ↔ New Delhi"},
    {"from_id": "chandni_chowk", "to_id": "qutab_minar", "label": "Chandni Chowk ↔ Qutab Minar"},
    {"from_id": "botanical_garden", "to_id": "janakpuri_west", "label": "Botanical Garden ↔ Janakpuri West"},
    {"from_id": "central_secretariat", "to_id": "khan_market", "label": "Central Secretariat ↔ Khan Market"},
]

# Verified DMRC platform allocations: station_id -> {(line_id, towards_substring_lower): "Platform X"}
VERIFIED_PLATFORMS: dict[str, dict[tuple[str, str], str]] = {
    "rajiv_chowk": {
        ("yellow", "millennium"): "Platform 1",
        ("yellow", "samaypur"): "Platform 2",
        ("blue", "noida"): "Platform 3",
        ("blue", "vaishali"): "Platform 3",
        ("blue", "dwarka"): "Platform 4",
        ("blue_branch", "vaishali"): "Platform 3",
        ("blue_branch", "dwarka"): "Platform 4",
    },
    "kashmere_gate": {
        ("yellow", "millennium"): "Platform 1",
        ("yellow", "samaypur"): "Platform 2",
        ("red", "rithala"): "Platform 3",
        ("red", "shaheed"): "Platform 4",
        ("violet", "raja nahar"): "Platform 5",
        ("violet", "kashmere"): "Platform 6",
    },
    "hauz_khas": {
        ("yellow", "millennium"): "Platform 1",
        ("yellow", "samaypur"): "Platform 2",
        ("magenta", "botanical"): "Platform 3",
        ("magenta", "janakpuri"): "Platform 4",
        ("magenta", "krishna"): "Platform 4",
    },
    "mandi_house": {
        ("blue", "noida"): "Platform 1",
        ("blue", "vaishali"): "Platform 1",
        ("blue", "dwarka"): "Platform 2",
        ("blue_branch", "vaishali"): "Platform 1",
        ("blue_branch", "dwarka"): "Platform 2",
        ("violet", "raja nahar"): "Platform 3",
        ("violet", "kashmere"): "Platform 4",
    },
    "central_secretariat": {
        ("yellow", "millennium"): "Platform 1",
        ("yellow", "samaypur"): "Platform 2",
        ("violet", "raja nahar"): "Platform 3",
        ("violet", "kashmere"): "Platform 4",
    },
    "botanical_garden": {
        ("blue", "noida"): "Platform 1",
        ("blue", "dwarka"): "Platform 2",
        ("magenta", "botanical"): "Platform 3",
        ("magenta", "janakpuri"): "Platform 4",
        ("magenta", "krishna"): "Platform 4",
    },
    "janakpuri_west": {
        ("blue", "noida"): "Platform 1",
        ("blue", "vaishali"): "Platform 1",
        ("blue", "dwarka"): "Platform 2",
        ("magenta", "botanical"): "Platform 3",
        ("magenta", "krishna"): "Platform 4",
    },
    "anand_vihar": {
        ("blue_branch", "vaishali"): "Platform 1",
        ("blue_branch", "dwarka"): "Platform 2",
        ("pink", "shiv"): "Platform 3",
        ("pink", "majlis"): "Platform 4",
        ("pink_branch", "shiv"): "Platform 3",
        ("pink_branch", "majlis"): "Platform 4",
    },
}


def resolve_platform_label(
    station_id: str,
    station_lines: list[str],
    line_id: str,
    direction_id: str,
    towards: str,
) -> str:
    overrides = VERIFIED_PLATFORMS.get(station_id, {})
    tw_low = towards.lower()
    for (lid, substr), plat in overrides.items():
        if lid == line_id and substr in tw_low:
            return plat
    # Standard DMRC convention: 2 platforms per line stacked at interchanges
    try:
        line_slot = station_lines.index(line_id)
    except ValueError:
        line_slot = 0
    dir_offset = 0 if str(direction_id) == "0" else 1
    return f"Platform {line_slot * 2 + dir_offset + 1}"


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def parse_gtfs_secs(time_str: str) -> int:
    parts = time_str.strip().split(":")
    return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])


def format_secs(secs: int) -> str:
    h = (secs // 3600) % 24
    m = (secs % 3600) // 60
    return f"{h:02d}:{m:02d}"


def normalize_name(name: str) -> str:
    return "".join(ch for ch in name.lower() if ch.isalnum())


# Common spelling differences between official DMRC GTFS v1 and metro-india-metro
NAME_ALIASES: dict[str, str] = {
    "mansroverpark": "mansarovarpark",
    "seelampur": "seelampur",
    "tisahazari": "tishazari",
    "tishazari": "tishazari",
    "janakpuriwest": "janakpuriwest",
    "janakpurieast": "janakpurieast",
    "hudacitycentre": "millenniumcitycentre",
    "millenniumcitycentregurugram": "millenniumcitycentre",
    "ina": "dillihaatina",
    "dillihaatina": "dillihaatina",
    "pragatimidan": "supremecourt",
    "pragatimaidan": "supremecourt",
    "racecourse": "lokkalyanmarg",
    "udyogbhawan": "udyogbhawan",
    "tuglakabad": "tughlakabad",
    "badarpurborder": "badarpurborder",
    "saritamvihar": "saritavihar",
    "dwarkasector21": "dwarkasector21",
    "igi": "igiairport",
    "igiairport": "igiairport",
    "airportt3": "igiairport",
    "noidacitycentre": "noidacitycentre",
    "botanicalgarden": "botanicalgarden",
    "dwarkamor": "dwarkamor",
    "dwarka": "dwarkakakrola",
    "subhashnagar": "subhashnagar",
    "vaishali": "vaishali",
    "brigadierhoshiyarsingh": "brigadierhoshiyarsingh",
    "shaheedsthalnewbusadda": "shaheedsthal",
    "rajanaharsingh": "rajanaharsingh",
    "dhansabusstand": "dhansabusstand",
    "nangli": "nangli",
    "majlispark": "majlispark",
    "shivvihar": "shivvihar",
    "maujpur": "maujpurbabarpur",
    "maujpurbabarpur": "maujpurbabarpur",
    "delhigate": "delhigate",
    "ito": "ito",
    "jaffrabad": "jafrabad",
    "gokulpuri": "gokulpuri",
    "johrienclave": "johrienclave",
    "vinobapuri": "vinobapuri",
    "ashram": "ashram",
    "hazratnizamuddin": "saraikalekhannizamuddin",
    "mayurvihar1": "mayurvihari",
    "mayurviharpkt1": "mayurviharpocket1",
    "trilokpurisanjaylake": "trilokpurisanjaylake",
    "ipextension": "ipextension",
    "karkarduma": "karkardooma",
    "karkardumacourt": "karkardoomacourt",
    "bhikajicama": "bhikajicamaplace",
    "bhikajicamaplace": "bhikajicamaplace",
    "sirvishweshwaraiamotibagh": "sirvishweshwaraiahmotibagh",
    "durgabaideshmukhsouthcampus": "durgabaideshmukhsouthcampus",
    "delhicantt": "delhicantt",
    "narainavihar": "narainavihar",
    "mayapuri": "mayapuri",
    "esi": "esibasaidarapur",
    "esibasaidarapur": "esibasaidarapur",
    "shakurpur": "shakurpur",
    "shalimarbagh": "shalimarbagh",
    "azadpur": "azadpur",
    "terminal1igiairport": "terminal1igiairport",
    "dabrimorjanakpurisouth": "dabrimor",
    "munirka": "munirka",
    "rkpuram": "rkpuram",
    "iit": "iitdelhi",
    "panchsheelpark": "panchsheelpark",
    "chiragdelhi": "chiragdelhi",
    "greaterkailash": "greaterkailash",
    "nehruenclave": "nehruenclave",
    "kalindikunj": "kalindikunj",
    "okhlabirdsanctuary": "okhlabirdsanctuary",
    "phase3rapidmetro": "phase3",
    "sector5556rapidmetro": "sector5556",
    "cybercityrapidmetro": "indusindbankcybercity",
    "moulsariavenuerapidmetro": "moulsariavenue",
    "belvederetowersrapidmetro": "belvederetowers",
    "phase2rapidmetro": "phase2",
    "vodafonebelvederetowers": "belvederetowers",
    "micromaxmoulsariavenue": "moulsariavenue",
    "phase1rapidmetro": "phase1",
    "sector4243rapidmetro": "sector4243",
    "sector5354rapidmetro": "sector5354",
    "sector54chowkrapidmetro": "sector54chowk",
    "sikandarpurrapidmetro": "sikanderpur",
    "sikandarpur": "sikanderpur",
}


def map_official_line(route_long_name: str) -> str | None:
    upper = route_long_name.upper()
    if upper.startswith("RED_"):
        return "red"
    if upper.startswith("YELLOW_"):
        return "yellow"
    if upper.startswith("BLUE_"):
        return "blue_branch" if "VAISHALI" in upper else "blue"
    if upper.startswith("GREEN_"):
        return "green_branch" if "KIRTI NAGAR" in upper else "green"
    if upper.startswith("VIOLET_"):
        return "violet"
    if upper.startswith("PINK_"):
        return "pink_branch" if "SHIV VIHAR" in upper else "pink"
    if upper.startswith("MAGENTA_"):
        return "magenta"
    if upper.startswith("GRAY_") or upper.startswith("GREY_"):
        return "grey"
    if upper.startswith("ORANGE/") or "AIRPORT" in upper:
        return "airport"
    if upper.startswith("AQUA_"):
        return "aqua"
    if upper.startswith("RAPID_"):
        return "rapid"
    return None


def read_csv_from_zip(zf: zipfile.ZipFile, name: str) -> list[dict[str, str]]:
    if name not in zf.namelist():
        return []
    raw = zf.read(name).decode("utf-8-sig")
    return list(csv.DictReader(io.StringIO(raw)))


def ensure_file(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists():
        print(f"Downloading {url} -> {dest}")
        req = urllib.request.Request(url, headers={"User-Agent": "Meowtro-DataPipeline/1.0"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            dest.write_bytes(resp.read())
    return dest


def load_layout_metadata(layout_path: Path) -> dict[str, dict[str, Any]]:
    if not layout_path.exists():
        return {}
    items = json.loads(layout_path.read_text(encoding="utf-8"))
    out: dict[str, dict[str, Any]] = {}
    for item in items:
        key = normalize_name(item.get("name", ""))
        if key:
            out[key] = item.get("details", {})
    return out


def build_metro_data(gtfs_zip: Path, layout_json: Path | None, output_path: Path) -> dict[str, Any]:
    layout_map = load_layout_metadata(layout_json) if layout_json else {}

    with zipfile.ZipFile(gtfs_zip) as zf:
        feed_info_rows = read_csv_from_zip(zf, "feed_info.txt")
        agencies_rows = read_csv_from_zip(zf, "agency.txt")
        routes_rows = read_csv_from_zip(zf, "routes.txt")
        stops_rows = read_csv_from_zip(zf, "stops.txt")
        trips_rows = read_csv_from_zip(zf, "trips.txt")
        stop_times_rows = read_csv_from_zip(zf, "stop_times.txt")
        frequencies_rows = read_csv_from_zip(zf, "frequencies.txt")
        transfers_rows = read_csv_from_zip(zf, "transfers.txt")
        fare_attr_rows = read_csv_from_zip(zf, "fare_attributes.txt")
        fare_rule_rows = read_csv_from_zip(zf, "fare_rules.txt")
        shapes_rows = read_csv_from_zip(zf, "shapes.txt")
        translations_rows = read_csv_from_zip(zf, "translations.txt")

    # 1. Hindi translations for stops
    hi_names: dict[str, str] = {}
    for row in translations_rows:
        if row.get("table_name") == "stops" and row.get("field_name") == "stop_name" and row.get("language") == "hi":
            hi_names[row["record_id"]] = row["translation"]

    # 2. Lines / routes
    lines: dict[str, dict[str, Any]] = {}
    for row in routes_rows:
        rid = row["route_id"]
        lines[rid] = {
            "id": rid,
            "agency_id": row.get("agency_id", "dmrc"),
            "short_name": row.get("route_short_name", ""),
            "name": row["route_long_name"],
            "color": f"#{row.get('route_color', '1A6DD1').lstrip('#')}",
            "text_color": f"#{row.get('route_text_color', 'FFFFFF').lstrip('#')}",
            "route_type": int(row.get("route_type", 1) or 1),
        }

    # 3. Logical stations vs platform stops
    stop_lookup = {row["stop_id"]: row for row in stops_rows}
    stations: dict[str, dict[str, Any]] = {}
    platform_to_station: dict[str, str] = {}

    # First pass: create parent stations (location_type == '1' or standalone location_type == '0' with no parent)
    for row in stops_rows:
        sid = row["stop_id"]
        loc_type = row.get("location_type", "0") or "0"
        parent = row.get("parent_station", "").strip()
        if loc_type == "1" or (loc_type == "0" and not parent):
            stations[sid] = {
                "id": sid,
                "name": row["stop_name"],
                "name_hi": hi_names.get(sid, ""),
                "lat": round(float(row["stop_lat"]), 6),
                "lon": round(float(row["stop_lon"]), 6),
                "zone_id": row.get("zone_id", "") or sid,
                "lines": [],
                "platforms": [],
                "is_interchange": False,
                "layout": layout_map.get(normalize_name(row["stop_name"]), {}).get("layout", "Unknown"),
                "gates": CURATED_STATION_DETAILS.get(sid, {}).get("gates", []),
                "facilities": CURATED_STATION_DETAILS.get(sid, {}).get("facilities", ["Lifts", "Escalators"]),
                "parking": CURATED_STATION_DETAILS.get(sid, {}).get("parking", None),
            }
            if loc_type == "0":
                platform_to_station[sid] = sid

    # Second pass: map child platform stops to logical stations
    for row in stops_rows:
        sid = row["stop_id"]
        parent = row.get("parent_station", "").strip()
        if parent and parent in stations:
            platform_to_station[sid] = parent
            if not stations[parent]["zone_id"] or stations[parent]["zone_id"] == parent:
                if row.get("zone_id"):
                    stations[parent]["zone_id"] = row["zone_id"]

    # Map zone_id -> station_ids for fare_rules
    zone_to_stations: dict[str, list[str]] = defaultdict(list)
    for sid, st in stations.items():
        zone_to_stations[st["zone_id"]].append(sid)
        # Also map base zone before @agency if present
        base_zone = st["zone_id"].split("@")[0]
        if base_zone != st["zone_id"]:
            zone_to_stations[base_zone].append(sid)
        zone_to_stations[sid].append(sid)

    # 4. Trips + stop_times + frequencies -> graph edges, platform nodes & train timings
    trips_by_id = {row["trip_id"]: row for row in trips_rows}
    stop_times_by_trip: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in stop_times_rows:
        stop_times_by_trip[row["trip_id"]].append(
            {
                "stop_id": row["stop_id"],
                "seq": int(row["stop_sequence"]),
                "arr": parse_gtfs_secs(row["arrival_time"]),
                "dep": parse_gtfs_secs(row["departure_time"]),
            }
        )
    for tid in stop_times_by_trip:
        stop_times_by_trip[tid].sort(key=lambda x: x["seq"])

    freq_by_trip: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in frequencies_rows:
        freq_by_trip[row["trip_id"]].append(
            {
                "start": parse_gtfs_secs(row["start_time"]),
                "end": parse_gtfs_secs(row["end_time"]),
                "headway": int(row["headway_secs"]),
            }
        )

    # Track unique platform nodes: node_id = f"{station_id}:{route_id}"
    # Using canonical node_id makes graph clean even when GTFS uses standalone stop_id without ':line'
    platform_nodes: dict[str, dict[str, Any]] = {}
    gtfs_stop_to_node: dict[tuple[str, str], str] = {}

    def get_platform_node(gtfs_stop_id: str, route_id: str) -> str:
        st_id = platform_to_station.get(gtfs_stop_id, gtfs_stop_id)
        node_id = f"{st_id}:{route_id}"
        gtfs_stop_to_node[(gtfs_stop_id, route_id)] = node_id
        if node_id not in platform_nodes:
            platform_nodes[node_id] = {
                "id": node_id,
                "station_id": st_id,
                "line_id": route_id,
            }
            if st_id in stations:
                if route_id not in stations[st_id]["lines"]:
                    stations[st_id]["lines"].append(route_id)
                if node_id not in stations[st_id]["platforms"]:
                    stations[st_id]["platforms"].append(node_id)
        return node_id

    # Aggregate directed ride edges: (from_node, to_node, line_id) -> list of durations
    edge_durations: dict[tuple[str, str, str], list[int]] = defaultdict(list)
    # Aggregate ordered stops along each (route_id, direction_id, headsign) for line maps & directions
    route_sequences: dict[tuple[str, str, str], list[str]] = {}

    # Track station timings: timings[station_id][(line_id, direction_id, headsign)][service_id]
    timings_agg: dict[str, dict[tuple[str, str, str], dict[str, dict[str, Any]]]] = defaultdict(
        lambda: defaultdict(dict)
    )

    for tid, trip in trips_by_id.items():
        st_list = stop_times_by_trip.get(tid, [])
        if len(st_list) < 2:
            continue
        rid = trip["route_id"]
        service_id = trip["service_id"]
        direction_id = trip.get("direction_id", "0")
        headsign = trip.get("trip_headsign", "").strip() or lines.get(rid, {}).get("name", rid)

        base_dep = st_list[0]["dep"]
        trip_freqs = freq_by_trip.get(tid, [])

        # Save longest stop sequence for this route + direction
        seq_key = (rid, direction_id, headsign)
        station_seq = [platform_to_station.get(s["stop_id"], s["stop_id"]) for s in st_list]
        if seq_key not in route_sequences or len(station_seq) > len(route_sequences[seq_key]):
            route_sequences[seq_key] = station_seq

        for idx, s in enumerate(st_list):
            node_id = get_platform_node(s["stop_id"], rid)
            st_id = platform_to_station.get(s["stop_id"], s["stop_id"])

            # Edges
            if idx + 1 < len(st_list):
                nxt = st_list[idx + 1]
                nxt_node = get_platform_node(nxt["stop_id"], rid)
                dur = max(60, nxt["arr"] - s["dep"])
                edge_durations[(node_id, nxt_node, rid)].append(dur)

            # Timings at this station (skip terminus arrival-only if last stop? Keep last stop for completeness? Actually exclude terminus where you can't board towards headsign)
            if idx < len(st_list) - 1:
                offset = s["dep"] - base_dep
                t_bucket = timings_agg[st_id][(rid, direction_id, headsign)].setdefault(
                    service_id, {"first": None, "last": None, "headways": []}
                )
                if trip_freqs:
                    for fr in trip_freqs:
                        first_t = fr["start"] + offset
                        last_t = fr["end"] + offset
                        if t_bucket["first"] is None or first_t < t_bucket["first"]:
                            t_bucket["first"] = first_t
                        if t_bucket["last"] is None or last_t > t_bucket["last"]:
                            t_bucket["last"] = last_t
                        t_bucket["headways"].append(fr["headway"])
                else:
                    dep_t = s["dep"]
                    if t_bucket["first"] is None or dep_t < t_bucket["first"]:
                        t_bucket["first"] = dep_t
                    if t_bucket["last"] is None or dep_t > t_bucket["last"]:
                        t_bucket["last"] = dep_t

    edges: list[dict[str, Any]] = []
    for (u, v, rid), durs in sorted(edge_durations.items()):
        su = platform_nodes[u]["station_id"]
        sv = platform_nodes[v]["station_id"]
        dist = haversine_km(
            stations[su]["lat"], stations[su]["lon"], stations[sv]["lat"], stations[sv]["lon"]
        )
        avg_dur = round(sum(durs) / len(durs))
        edges.append(
            {
                "from": u,
                "to": v,
                "line_id": rid,
                "time_secs": avg_dur,
                "distance_km": round(dist, 3),
            }
        )

    # 5. Transfers (interchange edges between platforms at the same station or explicitly linked stations)
    transfer_map: dict[tuple[str, str], int] = {}
    for row in transfers_rows:
        f_gtfs = row["from_stop_id"]
        t_gtfs = row["to_stop_id"]
        secs = int(row.get("min_transfer_time") or 240)
        f_st = platform_to_station.get(f_gtfs, f_gtfs)
        t_st = platform_to_station.get(t_gtfs, t_gtfs)
        # Match platform nodes belonging to these GTFS stops
        f_nodes = [n for (gs, _r), n in gtfs_stop_to_node.items() if gs == f_gtfs]
        t_nodes = [n for (gs, _r), n in gtfs_stop_to_node.items() if gs == t_gtfs]
        if not f_nodes and f_st in stations:
            f_nodes = stations[f_st]["platforms"]
        if not t_nodes and t_st in stations:
            t_nodes = stations[t_st]["platforms"]
        for fn in f_nodes:
            for tn in t_nodes:
                if fn != tn:
                    transfer_map[(fn, tn)] = min(transfer_map.get((fn, tn), secs), secs)

    # Ensure every multi-platform station has bidirectional transfer edges among all its platforms
    for st_id, st in stations.items():
        plats = st["platforms"]
        if len(plats) > 1:
            st["is_interchange"] = True
            for i in range(len(plats)):
                for j in range(len(plats)):
                    if i != j and (plats[i], plats[j]) not in transfer_map:
                        transfer_map[(plats[i], plats[j])] = 240

    transfers = [
        {"from": u, "to": v, "time_secs": secs}
        for (u, v), secs in sorted(transfer_map.items())
    ]

    # 6. Station timings formatted cleanly
    station_timings: dict[str, list[dict[str, Any]]] = {}
    for st_id, dir_map in timings_agg.items():
        entries = []
        for (rid, direction_id, headsign), svc_map in sorted(dir_map.items()):
            svc_formatted = {}
            for svc in ("MF", "SA", "SU"):
                if svc in svc_map and svc_map[svc]["first"] is not None:
                    hws = svc_map[svc]["headways"]
                    svc_formatted[svc] = {
                        "first_train": format_secs(svc_map[svc]["first"]),
                        "last_train": format_secs(svc_map[svc]["last"]),
                        "min_headway_mins": round(min(hws) / 60, 1) if hws else None,
                        "max_headway_mins": round(max(hws) / 60, 1) if hws else None,
                    }
            if svc_formatted:
                st_lines = stations.get(st_id, {}).get("lines", [rid])
                entries.append(
                    {
                        "line_id": rid,
                        "direction_id": direction_id,
                        "towards": headsign,
                        "platform": resolve_platform_label(st_id, st_lines, rid, direction_id, headsign),
                        "schedule": svc_formatted,
                    }
                )
        station_timings[st_id] = entries

    # 7. Shapes per line (choose representative longest shape per route_id)
    shape_points: dict[str, list[tuple[int, float, float]]] = defaultdict(list)
    for row in shapes_rows:
        shape_points[row["shape_id"]].append(
            (int(row["shape_pt_sequence"]), round(float(row["shape_pt_lat"]), 5), round(float(row["shape_pt_lon"]), 5))
        )
    for sh_id in shape_points:
        shape_points[sh_id].sort(key=lambda p: p[0])

    line_shapes: dict[str, list[list[float]]] = {}
    route_to_shapes: dict[str, set[str]] = defaultdict(set)
    for trip in trips_by_id.values():
        if trip.get("shape_id"):
            route_to_shapes[trip["route_id"]].add(trip["shape_id"])
    for rid, sh_ids in route_to_shapes.items():
        best_sh = max(sh_ids, key=lambda s: len(shape_points.get(s, [])))
        line_shapes[rid] = [[lat, lon] for _, lat, lon in shape_points[best_sh]]

    # Also attach ordered station sequences to lines
    line_station_sequences: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for (rid, direction_id, headsign), st_seq in sorted(route_sequences.items()):
        line_station_sequences[rid].append(
            {"direction_id": direction_id, "towards": headsign, "stations": st_seq}
        )

    # 8. Compact Fare Matrix
    fare_prices: dict[str, float] = {
        row["fare_id"]: float(row["price"]) for row in fare_attr_rows
    }
    # Distinct sorted integer/float fare values
    unique_prices = sorted(set(fare_prices.values()))
    price_to_idx = {p: idx for idx, p in enumerate(unique_prices)}
    station_ids_sorted = sorted(stations.keys())
    st_idx_map = {sid: idx for idx, sid in enumerate(station_ids_sorted)}

    # Build sparse dict of (i, j) -> price_idx using base-36 or flat string rows
    # Using a compact char table (one printable char per destination, '!' = unknown)
    # 37 unique prices fit cleanly in ASCII 48..122! Let's use chars starting at ASCII 48 ('0' + idx)
    # Wait: 37 prices -> max char 48+36 = 84 ('T'), zero JSON escaping needed!
    unknown_char = "."
    n_st = len(station_ids_sorted)
    matrix_rows: list[list[str]] = [[unknown_char] * n_st for _ in range(n_st)]
    for i in range(n_st):
        # Same station entry/exit minimum fare
        if 11.0 in price_to_idx:
            matrix_rows[i][i] = chr(48 + price_to_idx[11.0])

    for row in fare_rule_rows:
        fid = row["fare_id"]
        price = fare_prices.get(fid)
        if price is None:
            continue
        ch = chr(48 + price_to_idx[price])
        orig_list = zone_to_stations.get(row["origin_id"], [])
        dest_list = zone_to_stations.get(row["destination_id"], [])
        for o_st in orig_list:
            oi = st_idx_map.get(o_st)
            if oi is None:
                continue
            for d_st in dest_list:
                di = st_idx_map.get(d_st)
                if di is not None:
                    matrix_rows[oi][di] = ch

    fare_matrix_rows = ["".join(r) for r in matrix_rows]

    # Filter popular routes to valid station IDs
    valid_popular = [
        r for r in POPULAR_ROUTES if r["from_id"] in stations and r["to_id"] in stations
    ]

    feed_meta = feed_info_rows[0] if feed_info_rows else {}

    # Optional enrichment from official DMRC Static GTFS v1 folder if present
    dmrc_v1_dir = gtfs_zip.parent / "dmrc_static_gtfs_v1"
    if dmrc_v1_dir.exists() and (dmrc_v1_dir / "stop_times.txt").exists():
        enrich_from_official_dmrc_v1(
            dmrc_v1_dir=dmrc_v1_dir,
            stations=stations,
            edges=edges,
            station_timings=station_timings,
            line_station_sequences=line_station_sequences,
        )

    bundle = {
        "version": feed_meta.get("feed_version", "1.0.0"),
        "generated_from": feed_meta.get("feed_publisher_name", "India Metro GTFS"),
        "valid_from": feed_meta.get("feed_start_date", ""),
        "valid_to": feed_meta.get("feed_end_date", ""),
        "agencies": [
            {"id": a["agency_id"], "name": a["agency_name"], "url": a.get("agency_url", "")}
            for a in agencies_rows
        ],
        "lines": list(lines.values()),
        "line_sequences": dict(line_station_sequences),
        "line_shapes": line_shapes,
        "stations": [stations[sid] for sid in station_ids_sorted],
        "platform_nodes": list(platform_nodes.values()),
        "edges": edges,
        "transfers": transfers,
        "timings": station_timings,
        "fares": {
            "prices": unique_prices,
            "station_ids": station_ids_sorted,
            "matrix": fare_matrix_rows,
            "char_offset": 48,
            "unknown_char": unknown_char,
            "dmrc_slabs": {
                "mon_sat": [
                    {"max_km": 2, "fare": 11},
                    {"max_km": 5, "fare": 21},
                    {"max_km": 12, "fare": 32},
                    {"max_km": 21, "fare": 43},
                    {"max_km": 32, "fare": 54},
                    {"max_km": 999, "fare": 64},
                ],
                "sun_holiday": [
                    {"max_km": 2, "fare": 11},
                    {"max_km": 5, "fare": 11},
                    {"max_km": 12, "fare": 21},
                    {"max_km": 21, "fare": 32},
                    {"max_km": 32, "fare": 43},
                    {"max_km": 999, "fare": 54},
                ],
            },
        },
        "popular_routes": valid_popular,
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(bundle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = output_path.stat().st_size / 1024
    print(
        f"Built {output_path} ({size_kb:.1f} KB): "
        f"{len(bundle['stations'])} stations, {len(bundle['lines'])} lines, "
        f"{len(bundle['edges'])} ride edges, {len(bundle['transfers'])} transfers"
    )
    return bundle


def enrich_from_official_dmrc_v1(
    dmrc_v1_dir: Path,
    stations: dict[str, dict[str, Any]],
    edges: list[dict[str, Any]],
    station_timings: dict[str, list[dict[str, Any]]],
    line_station_sequences: dict[str, list[dict[str, Any]]],
) -> None:
    """Merge exact track distances and real scheduled first/last train times from official DMRC GTFS v1."""
    print(f"Enriching with official DMRC GTFS v1 from {dmrc_v1_dir}...")
    name_to_sid: dict[str, str] = {}
    for sid, st in stations.items():
        name_to_sid[normalize_name(st["name"])] = sid

    def resolve_station_id(raw_name: str) -> str | None:
        key = normalize_name(raw_name)
        key = NAME_ALIASES.get(key, key)
        if key in name_to_sid:
            return name_to_sid[key]
        # Strip trailing "(Rapid Metro)" or similar parenthetical suffixes
        base = raw_name.split("(")[0].strip()
        bkey = NAME_ALIASES.get(normalize_name(base), normalize_name(base))
        return name_to_sid.get(bkey)

    with open(dmrc_v1_dir / "routes.txt", encoding="utf-8-sig") as f:
        v1_routes = {r["route_id"]: map_official_line(r["route_long_name"]) for r in csv.DictReader(f)}

    with open(dmrc_v1_dir / "stops.txt", encoding="utf-8-sig") as f:
        v1_stops = {s["stop_id"]: resolve_station_id(s["stop_name"]) for s in csv.DictReader(f)}

    with open(dmrc_v1_dir / "trips.txt", encoding="utf-8-sig") as f:
        v1_trips = {t["trip_id"]: t for t in csv.DictReader(f)}

    # Map (line_id, st_u, st_v) -> (direction_id, towards)
    dir_map: dict[tuple[str, str, str], tuple[str, str]] = {}
    for lid, seqs in line_station_sequences.items():
        for seq_obj in seqs:
            sts = seq_obj["stations"]
            for i in range(len(sts) - 1):
                dir_map[(lid, sts[i], sts[i + 1])] = (seq_obj["direction_id"], seq_obj["towards"])

    svc_map_norm = {"weekday": "MF", "saturday": "SA", "sunday": "SU"}

    # Read stop_times grouped by trip_id
    trip_stops: dict[str, list[tuple[int, str, int, float | None]]] = defaultdict(list)
    with open(dmrc_v1_dir / "stop_times.txt", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            sid = v1_stops.get(row["stop_id"])
            if not sid:
                continue
            dep = parse_gtfs_secs(row["departure_time"])
            seq = int(row["stop_sequence"])
            dist_raw = row.get("shape_dist_traveled", "").strip()
            dist_m = float(dist_raw) if dist_raw else None
            trip_stops[row["trip_id"]].append((seq, sid, dep, dist_m))

    edge_dist_samples: dict[tuple[str, str, str], list[float]] = defaultdict(list)
    # timings[(station_id, line_id, direction_id, towards)][svc] -> (min_dep, max_dep)
    official_timings: dict[tuple[str, str, str, str], dict[str, list[int]]] = defaultdict(
        lambda: defaultdict(list)
    )

    for tid, st_list in trip_stops.items():
        if len(st_list) < 2:
            continue
        st_list.sort(key=lambda x: x[0])
        tr = v1_trips.get(tid)
        if not tr:
            continue
        lid = v1_routes.get(tr["route_id"])
        svc = svc_map_norm.get(tr["service_id"])
        if not lid or not svc:
            continue

        # Determine direction from consecutive matched station pairs
        matched_dir: tuple[str, str] | None = None
        for i in range(len(st_list) - 1):
            u_sid, v_sid = st_list[i][1], st_list[i + 1][1]
            if (lid, u_sid, v_sid) in dir_map:
                matched_dir = dir_map[(lid, u_sid, v_sid)]
                break

        for i in range(len(st_list) - 1):
            _, u_sid, u_dep, u_dist = st_list[i]
            _, v_sid, _, v_dist = st_list[i + 1]
            if u_dist is not None and v_dist is not None and v_dist >= u_dist:
                dkm = (v_dist - u_dist) / 1000.0
                if 0.1 <= dkm <= 15.0:
                    edge_dist_samples[(u_sid, v_sid, lid)].append(dkm)

            if matched_dir:
                did, towards = matched_dir
                official_timings[(u_sid, lid, did, towards)][svc].append(u_dep)

    # Update edge track distances
    updated_edges = 0
    for e in edges:
        u_sid = e["from"].split(":")[0]
        v_sid = e["to"].split(":")[0]
        samples = edge_dist_samples.get((u_sid, v_sid, e["line_id"]))
        if samples:
            e["distance_km"] = round(sum(samples) / len(samples), 3)
            updated_edges += 1

    # Merge official first/last train timings into station_timings
    updated_timings = 0
    for st_id, entries in station_timings.items():
        for entry in entries:
            key = (st_id, entry["line_id"], entry["direction_id"], entry["towards"])
            if key not in official_timings:
                continue
            for svc, deps in official_timings[key].items():
                if not deps:
                    continue
                first_s, last_s = min(deps), max(deps)
                if svc in entry["schedule"]:
                    entry["schedule"][svc]["first_train"] = format_secs(first_s)
                    entry["schedule"][svc]["last_train"] = format_secs(last_s)
                    updated_timings += 1

    print(
        f"Official DMRC GTFS v1 merged: updated {updated_edges} edge track distances "
        f"and {updated_timings} station schedule windows."
    )


def main() -> None:
    root = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description="Build Meowtro offline/backend metro_data.json from GTFS.")
    parser.add_argument(
        "--gtfs-zip",
        type=Path,
        default=root / "raw" / "metro-india-metro.zip",
        help="Path to GTFS zip (downloaded automatically if missing).",
    )
    parser.add_argument(
        "--layout-json",
        type=Path,
        default=root / "raw" / "metro_layout.json",
        help="Optional station layout JSON (Underground/Elevated).",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=root / "output" / "metro_data.json",
        help="Output JSON bundle path.",
    )
    parser.add_argument("--no-download", action="store_true", help="Do not download missing input files.")
    args = parser.parse_args()

    if not args.no_download:
        ensure_file(DEFAULT_GTFS_URL, args.gtfs_zip)
        ensure_file(DEFAULT_LAYOUT_URL, args.layout_json)

    build_metro_data(args.gtfs_zip, args.layout_json, args.output)


if __name__ == "__main__":
    main()
