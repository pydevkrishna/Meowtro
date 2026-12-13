import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemePalette } from '../theme';
import { RouteMode, RoutePlan } from '../types/metro';

interface Props {
  minTime: RoutePlan | null;
  minInterchange: RoutePlan | null;
  selectedMode: RouteMode;
  theme: ThemePalette;
  onSelectMode: (mode: RouteMode) => void;
  onOpenStation: (stationId: string) => void;
  onOpenOnMap: () => void;
  onSetAlarm: (plan: RoutePlan) => void;
}

export const RouteResultView: React.FC<Props> = ({
  minTime,
  minInterchange,
  selectedMode,
  theme,
  onSelectMode,
  onOpenStation,
  onOpenOnMap,
  onSetAlarm,
}) => {
  const [expandedLegs, setExpandedLegs] = useState<Record<number, boolean>>({});
  const activePlan = selectedMode === 'min_time' ? minTime : minInterchange;

  if (!activePlan) {
    return (
      <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Ionicons name="paw-outline" size={28} color={theme.pink} />
        <Text style={[styles.emptyText, { color: theme.textMuted }]}>
          No metro route found between these stations.
        </Text>
      </View>
    );
  }

  const toggleLeg = (idx: number) => {
    setExpandedLegs((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <View style={styles.wrap}>
      {/* Mode Comparison Tabs */}
      <View style={styles.modeRow}>
        <TouchableOpacity
          style={[
            styles.modeCard,
            { backgroundColor: theme.card, borderColor: theme.border },
            selectedMode === 'min_time' && {
              borderColor: theme.accent,
              backgroundColor: theme.accentSoft,
            },
          ]}
          onPress={() => onSelectMode('min_time')}
        >
          <View style={styles.modeHeader}>
            <Ionicons
              name="flash"
              size={15}
              color={selectedMode === 'min_time' ? theme.accent : theme.textMuted}
            />
            <Text
              style={[
                styles.modeLabel,
                { color: selectedMode === 'min_time' ? theme.accent : theme.textMuted },
              ]}
            >
              Fastest
            </Text>
          </View>
          {minTime && (
            <Text style={[styles.modeMetric, { color: theme.text }]}>
              {minTime.total_time_mins} min · {minTime.interchanges}{' '}
              {minTime.interchanges === 1 ? 'switch' : 'switches'}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.modeCard,
            { backgroundColor: theme.card, borderColor: theme.border },
            selectedMode === 'min_interchange' && {
              borderColor: theme.pink,
              backgroundColor: theme.pinkSoft,
            },
          ]}
          onPress={() => onSelectMode('min_interchange')}
        >
          <View style={styles.modeHeader}>
            <Ionicons
              name="git-compare"
              size={15}
              color={selectedMode === 'min_interchange' ? theme.pink : theme.textMuted}
            />
            <Text
              style={[
                styles.modeLabel,
                { color: selectedMode === 'min_interchange' ? theme.pink : theme.textMuted },
              ]}
            >
              Comfy (Min Switch)
            </Text>
          </View>
          {minInterchange && (
            <Text style={[styles.modeMetric, { color: theme.text }]}>
              {minInterchange.total_time_mins} min · {minInterchange.interchanges}{' '}
              {minInterchange.interchanges === 1 ? 'switch' : 'switches'}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Journey Summary & Fare Card */}
      <View style={[styles.summaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.summaryTop}>
          <View style={{ flex: 1 }}>
            <View style={styles.timeRow}>
              <Text style={[styles.bigTime, { color: theme.text }]}>
                {activePlan.total_time_mins} min
              </Text>
              <View style={[styles.purrBadge, { backgroundColor: theme.pinkSoft }]}>
                <Ionicons name="paw" size={11} color={theme.pink} />
                <Text style={[styles.purrText, { color: theme.pink }]}>Purr-fect route</Text>
              </View>
            </View>
            <Text style={[styles.subMeta, { color: theme.textMuted }]}>
              {activePlan.total_stops} stops · {activePlan.interchanges}{' '}
              {activePlan.interchanges === 1 ? 'interchange' : 'interchanges'} ·{' '}
              {activePlan.total_distance_km} km
            </Text>
          </View>

          <View style={styles.quickActionChips}>
            <TouchableOpacity
              style={[styles.mapChip, { backgroundColor: theme.warningSoft }]}
              onPress={() => onSetAlarm(activePlan)}
            >
              <Ionicons name="alarm-outline" size={15} color={theme.warning} />
              <Text style={[styles.mapChipText, { color: theme.warning }]}>Alarm</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.mapChip, { backgroundColor: theme.accentSoft }]}
              onPress={onOpenOnMap}
            >
              <Ionicons name="map" size={15} color={theme.accent} />
              <Text style={[styles.mapChipText, { color: theme.accent }]}>Map</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.fareBox, { backgroundColor: theme.surfaceAlt }]}>
          <View style={styles.fareItem}>
            <Text style={[styles.fareLabel, { color: theme.textMuted }]}>Token / QR</Text>
            <Text style={[styles.fareVal, { color: theme.text }]}>
              ₹{activePlan.fare.token_fare}
            </Text>
          </View>
          <View style={[styles.fareDivider, { backgroundColor: theme.border }]} />
          <View style={styles.fareItem}>
            <Text style={[styles.fareLabel, { color: theme.textMuted }]}>Smart Card</Text>
            <Text style={[styles.fareVal, { color: theme.success }]}>
              ₹{activePlan.fare.smart_card_fare}
            </Text>
          </View>
          <View style={[styles.fareDivider, { backgroundColor: theme.border }]} />
          <View style={styles.fareItem}>
            <Text style={[styles.fareLabel, { color: theme.textMuted }]}>Off-Peak</Text>
            <Text style={[styles.fareVal, { color: theme.accent }]}>
              ₹{activePlan.fare.off_peak_smart_card_fare}
            </Text>
          </View>
        </View>

        {activePlan.fare.is_sunday_or_holiday && (
          <Text style={[styles.sourceText, { color: theme.textDim }]}>
            Sunday / Holiday fare applied
          </Text>
        )}
      </View>

      {/* Leg-by-Leg Metro Timeline */}
      <View style={[styles.timelineCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Journey Steps</Text>
        {activePlan.legs.map((leg, idx) => {
          const expanded = !!expandedLegs[idx];
          const midStops = leg.stops.slice(1, -1);
          return (
            <View key={`${leg.line_id}-${idx}`} style={styles.legBlock}>
              <View style={styles.legHeaderRow}>
                <View style={[styles.lineDot, { backgroundColor: leg.line_color }]} />
                <View style={styles.legHeaderText}>
                  <View style={styles.stationTopLine}>
                    <TouchableOpacity onPress={() => onOpenStation(leg.from_station_id)}>
                      <Text style={[styles.stationLink, { color: theme.text }]}>
                        {leg.from_station_name}
                      </Text>
                    </TouchableOpacity>
                    <View style={[styles.platformBadge, { backgroundColor: theme.accentSoft }]}>
                      <Text style={[styles.platformText, { color: theme.accent }]}>
                        {leg.platform || 'Platform 1'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.lineBadgeRow}>
                    <View style={[styles.lineTag, { backgroundColor: leg.line_color }]}>
                      <Text style={[styles.lineTagText, { color: leg.line_text_color }]}>
                        {leg.line_name}
                      </Text>
                    </View>
                    <Text style={[styles.towardsText, { color: theme.textMuted }]}>
                      Towards {leg.towards}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.legBodyRow}>
                <View style={[styles.verticalBar, { backgroundColor: leg.line_color }]} />
                <View style={styles.legBodyContent}>
                  <TouchableOpacity
                    style={[styles.stopsToggle, { backgroundColor: theme.surfaceAlt }]}
                    onPress={() => midStops.length > 0 && toggleLeg(idx)}
                    disabled={midStops.length === 0}
                  >
                    <Text style={[styles.stopsToggleText, { color: theme.textMuted }]}>
                      {leg.stops_count} {leg.stops_count === 1 ? 'stop' : 'stops'} ·{' '}
                      {leg.duration_mins} min
                    </Text>
                    {midStops.length > 0 && (
                      <Ionicons
                        name={expanded ? 'chevron-up' : 'chevron-down'}
                        size={15}
                        color={theme.textMuted}
                      />
                    )}
                  </TouchableOpacity>

                  {expanded && (
                    <View style={styles.midStopsList}>
                      {midStops.map((st) => (
                        <TouchableOpacity
                          key={st.station_id}
                          style={styles.midStopRow}
                          onPress={() => onOpenStation(st.station_id)}
                        >
                          <View
                            style={[
                              styles.smallDot,
                              { borderColor: leg.line_color, backgroundColor: theme.bg },
                            ]}
                          />
                          <Text style={[styles.midStopName, { color: theme.textMuted }]}>
                            {st.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.legHeaderRow}>
                <View style={[styles.lineDot, { backgroundColor: leg.line_color }]} />
                <TouchableOpacity onPress={() => onOpenStation(leg.to_station_id)}>
                  <Text style={[styles.stationLink, { color: theme.text }]}>
                    {leg.to_station_name}
                  </Text>
                </TouchableOpacity>
              </View>

              {idx < activePlan.legs.length - 1 && (
                <View style={[styles.interchangeBanner, { backgroundColor: theme.warningSoft }]}>
                  <Ionicons name="walk" size={16} color={theme.warning} />
                  <Text style={[styles.interchangeText, { color: theme.warning }]}>
                    Hop off & switch to {activePlan.legs[idx + 1].line_name} (
                    {activePlan.legs[idx + 1].platform || 'Platform 1'}) at {leg.to_station_name}
                    {leg.transfer_after_mins ? ` (~${leg.transfer_after_mins} min walk)` : ''}
                  </Text>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  emptyCard: {
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
  },
  emptyText: { fontSize: 14, fontWeight: '600' },
  modeRow: { flexDirection: 'row', gap: 10 },
  modeCard: {
    flex: 1,
    borderRadius: 18,
    padding: 13,
    borderWidth: 1.5,
  },
  modeHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  modeLabel: { fontSize: 12, fontWeight: '800' },
  modeMetric: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  summaryCard: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    gap: 12,
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  bigTime: { fontSize: 28, fontWeight: '900' },
  purrBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  purrText: { fontSize: 11, fontWeight: '800' },
  subMeta: { fontSize: 13, marginTop: 3, fontWeight: '600' },
  quickActionChips: { flexDirection: 'row', gap: 6 },
  mapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
  },
  mapChipText: { fontWeight: '800', fontSize: 12 },
  fareBox: {
    flexDirection: 'row',
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 8,
  },
  fareItem: { flex: 1, alignItems: 'center' },
  fareLabel: { fontSize: 11, fontWeight: '600' },
  fareVal: { fontSize: 17, fontWeight: '900', marginTop: 2 },
  fareDivider: { width: 1 },
  sourceText: { fontSize: 11, fontWeight: '600' },
  timelineCard: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 12 },
  legBlock: { marginBottom: 4 },
  legHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  lineDot: { width: 14, height: 14, borderRadius: 7, marginTop: 3 },
  legHeaderText: { flex: 1 },
  stationTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  stationLink: { fontSize: 15, fontWeight: '800' },
  platformBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  platformText: { fontSize: 11, fontWeight: '800' },
  lineBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 },
  lineTag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  lineTagText: { fontSize: 11, fontWeight: '800' },
  towardsText: { fontSize: 12, fontWeight: '600' },
  legBodyRow: { flexDirection: 'row', paddingLeft: 5, gap: 17 },
  verticalBar: { width: 4, borderRadius: 2, marginVertical: 4, minHeight: 28 },
  legBodyContent: { flex: 1, paddingVertical: 8 },
  stopsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stopsToggleText: { fontSize: 12, fontWeight: '700' },
  midStopsList: { marginTop: 8, gap: 6, paddingLeft: 4 },
  midStopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  smallDot: { width: 8, height: 8, borderRadius: 4, borderWidth: 2 },
  midStopName: { fontSize: 13, fontWeight: '600' },
  interchangeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    padding: 11,
    marginVertical: 12,
  },
  interchangeText: { fontSize: 12, fontWeight: '700', flex: 1 },
});
