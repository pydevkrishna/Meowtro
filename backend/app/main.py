"""Main FastAPI application entry point for Meowtro."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .data_loader import load_metro_graph
from .routers import health, lines, routes, stations


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.graph = load_metro_graph()
    yield


app = FastAPI(
    title="Meowtro API",
    description="Ad-free Delhi NCR Metro routing, fares, timings, and station details API.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(lines.router)
app.include_router(stations.router)
app.include_router(routes.router)

# Preload graph immediately so serverless runtimes (e.g. Vercel) work even if ASGI lifespan is bypassed
app.state.graph = load_metro_graph()
