"""Pydantic response and domain models for Meowtro API."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class GateInfo(BaseModel):
    gate: str
    towards: str


class ScheduleWindow(BaseModel):
    first_train: str
    last_train: str
    min_headway_mins: float | None = None
    max_headway_mins: float | None = None


class StationTiming(BaseModel):
    line_id: str
    line_name: str
    line_color: str
    direction_id: str
    towards: str
    platform: str = "Platform 1"
    schedule: dict[str, ScheduleWindow]


class LineSummary(BaseModel):
    id: str
    agency_id: str
    short_name: str
    name: str
    color: str
    text_color: str
    route_type: int


class StationSummary(BaseModel):
    id: str
    name: str
    name_hi: str = ""
    lat: float
    lon: float
    lines: list[str]
    is_interchange: bool
    layout: str = "Unknown"


class StationDetail(StationSummary):
    platforms: list[str]
    gates: list[GateInfo] = Field(default_factory=list)
    facilities: list[str] = Field(default_factory=list)
    parking: bool | None = None
    timings: list[StationTiming] = Field(default_factory=list)


class RouteStop(BaseModel):
    station_id: str
    name: str
    lat: float
    lon: float
    is_interchange: bool


class RouteLeg(BaseModel):
    line_id: str
    line_name: str
    line_color: str
    line_text_color: str
    towards: str
    platform: str = "Platform 1"
    from_station_id: str
    from_station_name: str
    to_station_id: str
    to_station_name: str
    duration_mins: int
    distance_km: float
    stops_count: int
    stops: list[RouteStop]
    transfer_after_mins: int | None = None


class FareBreakdown(BaseModel):
    currency: str = "INR"
    token_fare: float
    smart_card_fare: float
    off_peak_smart_card_fare: float
    is_sunday_or_holiday: bool = False
    source: str = "gtfs_fare_matrix"


class RoutePlan(BaseModel):
    mode: Literal["min_time", "min_interchange"]
    from_station: StationSummary
    to_station: StationSummary
    total_time_mins: int
    total_stops: int
    interchanges: int
    total_distance_km: float
    fare: FareBreakdown
    legs: list[RouteLeg]


class RoutePlanResponse(BaseModel):
    min_time: RoutePlan | None = None
    min_interchange: RoutePlan | None = None


class PopularRouteItem(BaseModel):
    from_id: str
    to_id: str
    from_name: str
    to_name: str
    label: str
    min_time_mins: int | None = None
    interchanges: int | None = None
    token_fare: float | None = None
    smart_card_fare: float | None = None
    lines: list[str] = Field(default_factory=list)
