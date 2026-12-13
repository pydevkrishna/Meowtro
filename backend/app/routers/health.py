"""Health and OTA dataset endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Request

router = APIRouter(tags=["system"])


@router.get("/")
def root(request: Request) -> dict:
    graph = request.app.state.graph
    return {
        "app": "Meowtro API",
        "status": "ok",
        "version": graph.raw.get("version"),
        "docs": "/docs",
        "health": "/health",
    }


@router.get("/health")
def health(request: Request) -> dict:
    graph = request.app.state.graph
    return {
        "status": "ok",
        "app": "Meowtro API",
        "version": graph.raw.get("version"),
        "stations": len(graph.stations_by_id),
        "lines": len(graph.lines_by_id),
    }


@router.get("/data/version")
def data_version(request: Request) -> dict:
    graph = request.app.state.graph
    return {
        "version": graph.raw.get("version"),
        "valid_from": graph.raw.get("valid_from"),
        "valid_to": graph.raw.get("valid_to"),
        "stations_count": len(graph.stations_by_id),
        "lines_count": len(graph.lines_by_id),
    }


@router.get("/data/bundle")
def data_bundle(request: Request) -> dict:
    return request.app.state.graph.raw
