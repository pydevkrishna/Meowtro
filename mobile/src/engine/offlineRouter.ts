import bundledData from '../../assets/metro_data.json';
import {
  FareBreakdown,
  LineInfo,
  MetroBundle,
  PopularRouteItem,
  RouteLeg,
  RouteMode,
  RoutePlan,
  StationInfo,
  StationTiming,
} from '../types/metro';

const INTERCHANGE_PENALTY_SECS = 100_000;
const BOARDING_BUFFER_SECS = 60;

interface AdjEdge {
  to: string;
  timeSecs: number;
  distKm: number;
  isTransfer: boolean;
  lineId: string;
}

class OfflineMetroIndex {
  bundle: MetroBundle;
  stationsById: Record<string, StationInfo> = {};
  linesById: Record<string, LineInfo> = {};
  nodeToStation: Record<string, string> = {};
  adjacency: Record<string, AdjEdge[]> = {};
  fareStationIdx: Record<string, number> = {};
  directionLookup: Record<string, string> = {};
  platformLookup: Record<string, string> = {};

  constructor(bundle: MetroBundle) {
    this.bundle = bundle;
    this.rebuild(bundle);
  }

  rebuild(bundle: MetroBundle) {
    this.bundle = bundle;
    this.stationsById = {};
    this.linesById = {};
    this.nodeToStation = {};
    this.adjacency = {};
    this.fareStationIdx = {};
    this.directionLookup = {};
    this.platformLookup = {};

    for (const s of bundle.stations) {
      this.stationsById[s.id] = s;
    }
    for (const l of bundle.lines) {
      this.linesById[l.id] = l;
    }
    const nodeToLine: Record<string, string> = {};
    for (const p of bundle.platform_nodes) {
      this.nodeToStation[p.id] = p.station_id;
      nodeToLine[p.id] = p.line_id;
    }
    for (const e of bundle.edges) {
      if (!this.adjacency[e.from]) this.adjacency[e.from] = [];
      this.adjacency[e.from].push({
        to: e.to,
        timeSecs: e.time_secs,
        distKm: e.distance_km,
        isTransfer: false,
        lineId: e.line_id,
      });
    }
    for (const t of bundle.transfers) {
      if (!this.adjacency[t.from]) this.adjacency[t.from] = [];
      this.adjacency[t.from].push({
        to: t.to,
        timeSecs: t.time_secs,
        distKm: 0,
        isTransfer: true,
        lineId: nodeToLine[t.to] || '',
      });
    }
    bundle.fares.station_ids.forEach((sid, idx) => {
      this.fareStationIdx[sid] = idx;
    });

    for (const [lineId, seqs] of Object.entries(bundle.line_sequences || {})) {
      for (const seqObj of seqs) {
        const sts = seqObj.stations;
        for (let i = 0; i < sts.length - 1; i++) {
          this.directionLookup[`${lineId}|${sts[i]}|${sts[i + 1]}`] = seqObj.towards;
        }
      }
    }

    for (const [stId, entries] of Object.entries(bundle.timings || {})) {
      for (const entry of entries) {
        if (entry.platform) {
          this.platformLookup[`${stId}|${entry.line_id}|${entry.towards}`] = entry.platform;
        }
      }
    }
  }

  calculateFare(
    fromId: string,
    toId: string,
    totalDistKm: number,
    usedLines: string[],
    isSundayOrHoliday: boolean
  ): FareBreakdown {
    const faresCfg = this.bundle.fares;
    const oi = this.fareStationIdx[fromId];
    const di = this.fareStationIdx[toId];
    let baseFare: number | null = null;
    let source = 'gtfs_fare_matrix';

    if (oi !== undefined && di !== undefined) {
      const ch = faresCfg.matrix[oi]?.[di];
      if (ch && ch !== faresCfg.unknown_char) {
        const priceIdx = ch.charCodeAt(0) - faresCfg.char_offset;
        if (priceIdx >= 0 && priceIdx < faresCfg.prices.length) {
          baseFare = faresCfg.prices[priceIdx];
        }
      }
    }

    if (baseFare === null) {
      source = 'dmrc_distance_slabs';
      const slabs = isSundayOrHoliday ? faresCfg.dmrc_slabs.sun_holiday : faresCfg.dmrc_slabs.mon_sat;
      baseFare = slabs[slabs.length - 1].fare;
      for (const slab of slabs) {
        if (totalDistKm <= slab.max_km) {
          baseFare = slab.fare;
          break;
        }
      }
    } else if (isSundayOrHoliday) {
      const agencies = new Set(
        usedLines.map((lid) => this.linesById[lid]?.agency_id).filter(Boolean)
      );
      if (agencies.size === 1 && agencies.has('dmrc')) {
        const drop: Record<number, number> = { 21: 11, 32: 21, 43: 32, 54: 43, 64: 54 };
        baseFare = drop[baseFare] ?? baseFare;
      }
    }

    return {
      currency: 'INR',
      token_fare: baseFare,
      smart_card_fare: Math.round(baseFare * 0.9 * 100) / 100,
      off_peak_smart_card_fare: Math.round(baseFare * 0.8 * 100) / 100,
      is_sunday_or_holiday: isSundayOrHoliday,
      source,
    };
  }

  findRoute(
    fromId: string,
    toId: string,
    mode: RouteMode = 'min_time',
    isSundayOrHoliday = false,
    includeRrts = false
  ): RoutePlan | null {
    const fromSt = this.stationsById[fromId];
    const toSt = this.stationsById[toId];
    if (!fromSt || !toSt || fromId === toId || !fromSt.platforms.length) return null;

    const effectiveRrts =
      includeRrts ||
      (fromSt.lines.length === 1 && fromSt.lines[0] === 'rrts') ||
      (toSt.lines.length === 1 && toSt.lines[0] === 'rrts');

    const bestCost: Record<string, number> = {};
    const bestReal: Record<string, number> = {};
    const parent: Record<string, { u: string; edge: AdjEdge } | null> = {};
    const heap: { cost: number; real: number; node: string }[] = [];

    const pushHeap = (item: { cost: number; real: number; node: string }) => {
      heap.push(item);
      let idx = heap.length - 1;
      while (idx > 0) {
        const p = (idx - 1) >> 1;
        if (heap[p].cost <= heap[idx].cost) break;
        [heap[p], heap[idx]] = [heap[idx], heap[p]];
        idx = p;
      }
    };

    const popHeap = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        let idx = 0;
        while (true) {
          let smallest = idx;
          const l = 2 * idx + 1;
          const r = 2 * idx + 2;
          if (l < heap.length && heap[l].cost < heap[smallest].cost) smallest = l;
          if (r < heap.length && heap[r].cost < heap[smallest].cost) smallest = r;
          if (smallest === idx) break;
          [heap[idx], heap[smallest]] = [heap[smallest], heap[idx]];
          idx = smallest;
        }
      }
      return top;
    };

    for (const plat of fromSt.platforms) {
      bestCost[plat] = 0;
      bestReal[plat] = 0;
      parent[plat] = null;
      pushHeap({ cost: 0, real: 0, node: plat });
    }

    let targetNode: string | null = null;
    while (heap.length > 0) {
      const { cost, real, node: u } = popHeap();
      if (cost > (bestCost[u] ?? Infinity)) continue;
      if (this.nodeToStation[u] === toId) {
        targetNode = u;
        break;
      }
      for (const edge of this.adjacency[u] || []) {
        if (!effectiveRrts && edge.lineId === 'rrts') continue;
        const stepCost = edge.isTransfer
          ? mode === 'min_interchange'
            ? INTERCHANGE_PENALTY_SECS + edge.timeSecs
            : edge.timeSecs + BOARDING_BUFFER_SECS
          : edge.timeSecs;

        const nextCost = cost + stepCost;
        const nextReal = real + edge.timeSecs;
        if (nextCost < (bestCost[edge.to] ?? Infinity)) {
          bestCost[edge.to] = nextCost;
          bestReal[edge.to] = nextReal;
          parent[edge.to] = { u, edge };
          pushHeap({ cost: nextCost, real: nextReal, node: edge.to });
        }
      }
    }

    if (!targetNode) return null;

    const steps: { u: string; edge: AdjEdge }[] = [];
    let cur: string | null = targetNode;
    while (cur && parent[cur]) {
      const prevStep: { u: string; edge: AdjEdge } = parent[cur]!;
      steps.push(prevStep);
      cur = prevStep.u;
    }
    steps.reverse();

    const legs: RouteLeg[] = [];
    let currentRide: { u: string; edge: AdjEdge }[] = [];

    const flushLeg = (transferAfterSecs: number | null) => {
      if (!currentRide.length) return;
      const lid = currentRide[0].edge.lineId;
      const lineMeta = this.linesById[lid];
      const firstStId = this.nodeToStation[currentRide[0].u];
      const secondStId = this.nodeToStation[currentRide[0].edge.to];
      const lastStId = this.nodeToStation[currentRide[currentRide.length - 1].edge.to];
      const towards =
        this.directionLookup[`${lid}|${firstStId}|${secondStId}`] ||
        this.stationsById[lastStId]?.name ||
        lineMeta?.name ||
        lid;
      const platform =
        this.platformLookup[`${firstStId}|${lid}|${towards}`] || 'Platform 1';

      const stopIds = [firstStId, ...currentRide.map((s) => this.nodeToStation[s.edge.to])];
      const stops = stopIds.map((sid) => {
        const st = this.stationsById[sid];
        return {
          station_id: sid,
          name: st.name,
          lat: st.lat,
          lon: st.lon,
          is_interchange: st.is_interchange,
        };
      });
      const legSecs = currentRide.reduce((acc, s) => acc + s.edge.timeSecs, 0);
      const legDist = Math.round(currentRide.reduce((acc, s) => acc + s.edge.distKm, 0) * 100) / 100;

      legs.push({
        line_id: lid,
        line_name: lineMeta?.name ?? lid,
        line_color: lineMeta?.color ?? '#1A6DD1',
        line_text_color: lineMeta?.text_color ?? '#FFFFFF',
        towards,
        platform,
        from_station_id: firstStId,
        from_station_name: this.stationsById[firstStId].name,
        to_station_id: lastStId,
        to_station_name: this.stationsById[lastStId].name,
        duration_mins: Math.max(1, Math.ceil(legSecs / 60)),
        distance_km: legDist,
        stops_count: stops.length - 1,
        stops,
        transfer_after_mins: transferAfterSecs ? Math.ceil(transferAfterSecs / 60) : null,
      });
      currentRide = [];
    };

    for (const s of steps) {
      if (s.edge.isTransfer) {
        flushLeg(s.edge.timeSecs);
      } else {
        if (currentRide.length && currentRide[currentRide.length - 1].edge.lineId !== s.edge.lineId) {
          flushLeg(null);
        }
        currentRide.push(s);
      }
    }
    flushLeg(null);

    const totalDistKm = Math.round(legs.reduce((a, l) => a + l.distance_km, 0) * 100) / 100;
    const totalStops = legs.reduce((a, l) => a + l.stops_count, 0);
    const interchanges = Math.max(0, legs.length - 1);

    return {
      mode,
      from_station: fromSt,
      to_station: toSt,
      total_time_mins: Math.max(1, Math.ceil((bestReal[targetNode] || 60) / 60)),
      total_stops: totalStops,
      interchanges,
      total_distance_km: totalDistKm,
      fare: this.calculateFare(
        fromId,
        toId,
        totalDistKm,
        legs.map((l) => l.line_id),
        isSundayOrHoliday
      ),
      legs,
    };
  }

  getStationTimings(stationId: string): StationTiming[] {
    const raw = this.bundle.timings[stationId] || [];
    return raw.map((t) => {
      const lm = this.linesById[t.line_id];
      return {
        ...t,
        line_name: lm?.name ?? t.line_id,
        line_color: lm?.color ?? '#1A6DD1',
      };
    });
  }

  getPopularRoutes(): PopularRouteItem[] {
    return (this.bundle.popular_routes || [])
      .map((pr) => {
        const f = this.stationsById[pr.from_id];
        const t = this.stationsById[pr.to_id];
        if (!f || !t) return null;
        const plan = this.findRoute(pr.from_id, pr.to_id, 'min_time', false, false);
        return {
          from_id: pr.from_id,
          to_id: pr.to_id,
          from_name: f.name,
          to_name: t.name,
          label: pr.label,
          min_time_mins: plan?.total_time_mins ?? null,
          interchanges: plan?.interchanges ?? null,
          token_fare: plan?.fare.token_fare ?? null,
          smart_card_fare: plan?.fare.smart_card_fare ?? null,
          lines: plan?.legs.map((l) => l.line_id) ?? [],
        };
      })
      .filter(Boolean) as PopularRouteItem[];
  }

  findNearestStation(lat: number, lon: number): { station: StationInfo; distanceKm: number } | null {
    let best: StationInfo | null = null;
    let bestDist = Infinity;
    for (const s of this.bundle.stations) {
      const d = haversineKm(lat, lon, s.lat, s.lon);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    return best ? { station: best, distanceKm: Math.round(bestDist * 100) / 100 } : null;
  }
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dp = toRad(lat2 - lat1);
  const dl = toRad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const offlineMetro = new OfflineMetroIndex(bundledData as unknown as MetroBundle);
