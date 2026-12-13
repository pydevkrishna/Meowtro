# Meowtro — Ad-Free Delhi Metro App

Personal, ad-free Delhi NCR Metro route planner, interactive map, fare calculator, and station guide.

## Project Structure

- `data-pipeline/` — Python pipeline that converts GTFS static feeds (`metro-india-metro.zip` or OTD Delhi GTFS) + station layout metadata into a compact, offline-ready `metro_data.json`.
- `backend/` — Lightweight Python **FastAPI** service (deployable on free hosting like Render / Koyeb) for routing, fare calculation, station/platform details, train timings, popular routes, and serving OTA data updates.
- `mobile/` — **React Native (Expo)** Android app with offline-bundled routing & map, ready to build as a sideloadable `.apk` via EAS Build.
