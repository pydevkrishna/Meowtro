"""Comprehensive API tests for Meowtro FastAPI backend."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app


def test_health_and_data_version():
    with TestClient(app) as client:
        root_res = client.get("/")
        assert root_res.status_code == 200
        assert root_res.json()["app"] == "Meowtro API"

        res = client.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["stations"] >= 260
        assert body["lines"] >= 11

        ver = client.get("/data/version")
        assert ver.status_code == 200
        assert ver.json()["stations_count"] == body["stations"]


def test_station_search_and_details():
    with TestClient(app) as client:
        res = client.get("/stations", params={"q": "rajiv"})
        assert res.status_code == 200
        matches = res.json()
        assert any(s["id"] == "rajiv_chowk" for s in matches)

        detail = client.get("/stations/rajiv_chowk")
        assert detail.status_code == 200
        d = detail.json()
        assert d["name"] == "Rajiv Chowk"
        assert d["is_interchange"] is True
        assert set(["blue", "yellow"]).issubset(set(d["lines"]))
        assert len(d["gates"]) > 0
        assert len(d["timings"]) >= 2
        assert "MF" in d["timings"][0]["schedule"]
        assert "SU" in d["timings"][0]["schedule"]


def test_route_plan_min_time_and_min_interchange():
    with TestClient(app) as client:
        # Kashmere Gate to Hauz Khas (Yellow Line direct vs Violet+Magenta interchange)
        res = client.get(
            "/routes/plan",
            params={"from_id": "kashmere_gate", "to_id": "hauz_khas", "mode": "both"},
        )
        assert res.status_code == 200
        data = res.json()
        mt = data["min_time"]
        mi = data["min_interchange"]
        assert mt is not None
        assert mi is not None
        assert mi["interchanges"] <= mt["interchanges"]
        assert mt["total_time_mins"] <= mi["total_time_mins"]
        assert mt["fare"]["token_fare"] >= 11.0
        assert mt["fare"]["smart_card_fare"] < mt["fare"]["token_fare"]
        assert mt["fare"]["off_peak_smart_card_fare"] < mt["fare"]["smart_card_fare"]
        assert mt["legs"][0]["platform"].startswith("Platform ")


def test_route_plan_sunday_discount_and_airport_express():
    with TestClient(app) as client:
        weekday = client.get(
            "/routes/plan",
            params={"from_id": "rajiv_chowk", "to_id": "millennium_city_centre", "is_sunday_or_holiday": False},
        ).json()["min_time"]
        sunday = client.get(
            "/routes/plan",
            params={"from_id": "rajiv_chowk", "to_id": "millennium_city_centre", "is_sunday_or_holiday": True},
        ).json()["min_time"]
        assert sunday["fare"]["token_fare"] <= weekday["fare"]["token_fare"]
        assert sunday["fare"]["is_sunday_or_holiday"] is True

        # Airport Express route
        airport = client.get(
            "/routes/plan",
            params={"from_id": "new_delhi", "to_id": "igi_airport", "mode": "min_time"},
        )
        assert airport.status_code == 200
        ap = airport.json()["min_time"]
        assert ap["interchanges"] == 0
        assert ap["legs"][0]["line_id"] == "airport"


def test_popular_routes_and_map_endpoint():
    with TestClient(app) as client:
        pop = client.get("/routes/popular")
        assert pop.status_code == 200
        items = pop.json()
        assert len(items) >= 5
        assert items[0]["min_time_mins"] is not None
        assert items[0]["token_fare"] is not None

        map_res = client.get("/map")
        assert map_res.status_code == 200
        m = map_res.json()
        assert len(m["lines"]) >= 11
        assert len(m["stations"]) >= 260
        assert len(m["line_shapes"]) >= 11


def test_route_plan_errors():
    with TestClient(app) as client:
        same = client.get("/routes/plan", params={"from_id": "rajiv_chowk", "to_id": "rajiv_chowk"})
        assert same.status_code == 400
        missing = client.get("/routes/plan", params={"from_id": "unknown_st", "to_id": "rajiv_chowk"})
        assert missing.status_code == 404
