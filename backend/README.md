# Meowtro Backend (FastAPI)

Lightweight Python FastAPI backend for **Meowtro**, serving:
- Route planning (`min_time` & `min_interchange`)
- DMRC fare calculation (Token, Sunday/Holiday discount, Smart Card 10% & Off-Peak 20%)
- Station details (platforms, gates, parking, facilities, weekday/Sat/Sun first & last train timings)
- Interactive map geometry (`lines`, `line_shapes`, `stations`)
- Commonly searched routes & OTA dataset bundle (`/data/version`, `/data/bundle`)

## Run Locally

```powershell
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

Interactive Swagger docs will be at `http://localhost:8000/docs`.

## Run Tests

```powershell
cd backend
python -m pytest -v
```

## Updating with Official OTD Delhi GTFS Data

Once you have a GTFS snapshot from [Open Transit Data Delhi](https://otd.delhi.gov.in/), drop the zip at `data-pipeline/raw/otd_dmrc.zip` and run:

```powershell
python data-pipeline/build_metro_data.py --gtfs-zip data-pipeline/raw/otd_dmrc.zip --no-download --output backend/data/metro_data.json
```

## Free Hosting (Vercel)

`backend/vercel.json` and `backend/api/index.py` are ready for Vercel:

```powershell
cd backend
npx vercel --prod
```

Or import the GitHub repo in the Vercel dashboard and set **Root Directory** to `backend`.
