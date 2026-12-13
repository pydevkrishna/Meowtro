export type RouteMode = 'min_time' | 'min_interchange';

export interface GateInfo {
  gate: string;
  towards: string;
}

export interface ScheduleWindow {
  first_train: string;
  last_train: string;
  min_headway_mins: number | null;
  max_headway_mins: number | null;
}

export interface StationTiming {
  line_id: string;
  line_name?: string;
  line_color?: string;
  direction_id: string;
  towards: string;
  platform?: string;
  schedule: Record<string, ScheduleWindow>;
}

export interface LineInfo {
  id: string;
  agency_id: string;
  short_name: string;
  name: string;
  color: string;
  text_color: string;
  route_type: number;
}

export interface StationInfo {
  id: string;
  name: string;
  name_hi?: string;
  lat: number;
  lon: number;
  lines: string[];
  platforms: string[];
  is_interchange: boolean;
  layout: string;
  gates?: GateInfo[];
  facilities?: string[];
  parking?: boolean | null;
}

export interface RouteStop {
  station_id: string;
  name: string;
  lat: number;
  lon: number;
  is_interchange: boolean;
}

export interface RouteLeg {
  line_id: string;
  line_name: string;
  line_color: string;
  line_text_color: string;
  towards: string;
  platform: string;
  from_station_id: string;
  from_station_name: string;
  to_station_id: string;
  to_station_name: string;
  duration_mins: number;
  distance_km: number;
  stops_count: number;
  stops: RouteStop[];
  transfer_after_mins?: number | null;
}

export interface FareBreakdown {
  currency: string;
  token_fare: number;
  smart_card_fare: number;
  off_peak_smart_card_fare: number;
  is_sunday_or_holiday: boolean;
  source: string;
}

export interface RoutePlan {
  mode: RouteMode;
  from_station: StationInfo;
  to_station: StationInfo;
  total_time_mins: number;
  total_stops: number;
  interchanges: number;
  total_distance_km: number;
  fare: FareBreakdown;
  legs: RouteLeg[];
}

export interface PopularRouteItem {
  from_id: string;
  to_id: string;
  from_name: string;
  to_name: string;
  label: string;
  min_time_mins: number | null;
  interchanges: number | null;
  token_fare: number | null;
  smart_card_fare: number | null;
  lines: string[];
}

export interface MetroBundle {
  version: string;
  valid_from: string;
  valid_to: string;
  lines: LineInfo[];
  line_sequences: Record<string, { direction_id: string; towards: string; stations: string[] }[]>;
  line_shapes: Record<string, [number, number][]>;
  stations: StationInfo[];
  platform_nodes: { id: string; station_id: string; line_id: string }[];
  edges: { from: string; to: string; line_id: string; time_secs: number; distance_km: number }[];
  transfers: { from: string; to: string; time_secs: number }[];
  timings: Record<string, StationTiming[]>;
  fares: {
    prices: number[];
    station_ids: string[];
    matrix: string[];
    char_offset: number;
    unknown_char: string;
    dmrc_slabs: {
      mon_sat: { max_km: number; fare: number }[];
      sun_holiday: { max_km: number; fare: number }[];
    };
  };
  popular_routes: { from_id: string; to_id: string; label: string }[];
}
