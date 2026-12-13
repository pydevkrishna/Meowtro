import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { offlineMetro } from '../engine/offlineRouter';
import { ThemePalette } from '../theme';

interface Props {
  stationId: string | null;
  theme: ThemePalette;
  onClose: () => void;
  onSetOrigin: (stationId: string) => void;
  onSetDest: (stationId: string) => void;
}

type DayKey = 'MF' | 'SA' | 'SU';

export const StationDetailSheet: React.FC<Props> = ({
  stationId,
  theme,
  onClose,
  onSetOrigin,
  onSetDest,
}) => {
  const [day, setDay] = useState<DayKey>('MF');

  if (!stationId) return null;
  const station = offlineMetro.stationsById[stationId];
  if (!station) return null;

  const timings = offlineMetro.getStationTimings(stationId);

  return (
    <Modal visible={!!stationId} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <TouchableOpacity
            onPress={onClose}
            style={[styles.backBtn, { backgroundColor: theme.surfaceAlt }]}
          >
            <Ionicons name="arrow-back" size={20} color={theme.text} />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {station.name}
            </Text>
            {!!station.name_hi && (
              <Text style={[styles.hindi, { color: theme.textMuted }]}>{station.name_hi}</Text>
            )}
          </View>
          <View style={{ width: 34 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          {/* Quick Actions */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[
                styles.actionBtn,
                { backgroundColor: theme.accentSoft, borderColor: theme.accent },
              ]}
              onPress={() => {
                onSetOrigin(station.id);
                onClose();
              }}
            >
              <Ionicons name="locate" size={16} color={theme.accent} />
              <Text style={[styles.actionText, { color: theme.accent }]}>Start Here</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.actionBtn,
                { backgroundColor: theme.successSoft, borderColor: theme.success },
              ]}
              onPress={() => {
                onSetDest(station.id);
                onClose();
              }}
            >
              <Ionicons name="flag" size={16} color={theme.success} />
              <Text style={[styles.actionText, { color: theme.success }]}>Go Here</Text>
            </TouchableOpacity>
          </View>

          {/* Lines & Platform Metadata */}
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Lines & Station Info</Text>
            <View style={styles.chipRow}>
              {station.lines.map((lid) => {
                const l = offlineMetro.linesById[lid];
                return (
                  <View
                    key={lid}
                    style={[styles.lineChip, { backgroundColor: l?.color || theme.accent }]}
                  >
                    <Text style={[styles.lineChipText, { color: l?.text_color || '#FFFFFF' }]}>
                      {l?.name || lid}
                    </Text>
                  </View>
                );
              })}
            </View>
            <View style={styles.metaGrid}>
              <View style={[styles.metaItem, { backgroundColor: theme.surfaceAlt }]}>
                <Text style={[styles.metaLabel, { color: theme.textMuted }]}>Layout</Text>
                <Text style={[styles.metaVal, { color: theme.text }]}>
                  {station.layout !== 'Unknown' ? station.layout : 'Metro Station'}
                </Text>
              </View>
              <View style={[styles.metaItem, { backgroundColor: theme.surfaceAlt }]}>
                <Text style={[styles.metaLabel, { color: theme.textMuted }]}>Platforms</Text>
                <Text style={[styles.metaVal, { color: theme.text }]}>
                  {station.platforms.length} line platforms
                </Text>
              </View>
              <View style={[styles.metaItem, { backgroundColor: theme.surfaceAlt }]}>
                <Text style={[styles.metaLabel, { color: theme.textMuted }]}>Interchange</Text>
                <Text style={[styles.metaVal, { color: theme.text }]}>
                  {station.is_interchange ? 'Yes' : 'No'}
                </Text>
              </View>
              <View style={[styles.metaItem, { backgroundColor: theme.surfaceAlt }]}>
                <Text style={[styles.metaLabel, { color: theme.textMuted }]}>Parking</Text>
                <Text style={[styles.metaVal, { color: theme.text }]}>
                  {station.parking === true
                    ? 'Available'
                    : station.parking === false
                    ? 'No'
                    : 'Check at gate'}
                </Text>
              </View>
            </View>
          </View>

          {/* Train Timings */}
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.timingsHeader}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                First & Last Train Timings
              </Text>
              <View style={styles.dayTabs}>
                {(
                  [
                    ['MF', 'Mon–Fri'],
                    ['SA', 'Sat'],
                    ['SU', 'Sun'],
                  ] as [DayKey, string][]
                ).map(([k, label]) => (
                  <TouchableOpacity
                    key={k}
                    onPress={() => setDay(k)}
                    style={[
                      styles.dayTab,
                      { backgroundColor: theme.surfaceAlt },
                      day === k && {
                        backgroundColor: theme.accentSoft,
                        borderWidth: 1,
                        borderColor: theme.accent,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayTabText,
                        { color: day === k ? theme.accent : theme.textMuted },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {timings.length === 0 ? (
              <Text style={[styles.muted, { color: theme.textMuted }]}>
                No timetable entries found for this station.
              </Text>
            ) : (
              timings.map((t, idx) => {
                const win = t.schedule[day] || t.schedule.MF;
                return (
                  <View
                    key={`${t.line_id}-${t.direction_id}-${idx}`}
                    style={[styles.timingRow, { borderTopColor: theme.border }]}
                  >
                    <View style={styles.timingLeft}>
                      <View
                        style={[styles.colorBar, { backgroundColor: t.line_color || theme.accent }]}
                      />
                      <View style={{ flex: 1 }}>
                        <View style={styles.timingTopRow}>
                          <Text style={[styles.timingLine, { color: theme.text }]}>{t.line_name}</Text>
                          {!!t.platform && (
                            <View style={[styles.platPill, { backgroundColor: theme.accentSoft }]}>
                              <Text style={[styles.platPillText, { color: theme.accent }]}>
                                {t.platform}
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={[styles.timingTowards, { color: theme.textMuted }]}>
                          Towards {t.towards}
                        </Text>
                        {win?.min_headway_mins ? (
                          <Text style={[styles.headway, { color: theme.accent }]}>
                            Every {win.min_headway_mins}–{win.max_headway_mins} min
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    {win ? (
                      <View style={styles.timingTimes}>
                        <Text style={[styles.timeVal, { color: theme.text }]}>
                          First {win.first_train}
                        </Text>
                        <Text style={[styles.timeVal, { color: theme.text }]}>
                          Last {win.last_train}
                        </Text>
                      </View>
                    ) : (
                      <Text style={[styles.muted, { color: theme.textMuted }]}>N/A</Text>
                    )}
                  </View>
                );
              })
            )}
          </View>

          {/* Gates & Exits */}
          {station.gates && station.gates.length > 0 && (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>Gates & Exits</Text>
              {station.gates.map((g) => (
                <View key={g.gate} style={[styles.gateRow, { borderTopColor: theme.border }]}>
                  <Text style={[styles.gateNum, { color: theme.accent }]}>{g.gate}</Text>
                  <Text style={[styles.gateTowards, { color: theme.text }]}>{g.towards}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Facilities */}
          {station.facilities && station.facilities.length > 0 && (
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>Facilities</Text>
              <View style={styles.chipRow}>
                {station.facilities.map((f) => (
                  <View key={f} style={[styles.facChip, { backgroundColor: theme.surfaceAlt }]}>
                    <Text style={[styles.facText, { color: theme.textMuted }]}>{f}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: { flex: 1, alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '800' },
  hindi: { fontSize: 13 },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 12,
    borderWidth: 1,
  },
  actionText: { fontWeight: '800', fontSize: 14 },
  card: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    gap: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lineChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  lineChipText: { fontSize: 12, fontWeight: '800' },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metaItem: {
    width: '47%',
    borderRadius: 14,
    padding: 11,
  },
  metaLabel: { fontSize: 11, fontWeight: '600' },
  metaVal: { fontSize: 13, fontWeight: '800', marginTop: 2 },
  timingsHeader: { gap: 10 },
  dayTabs: { flexDirection: 'row', gap: 6 },
  dayTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  dayTabText: { fontSize: 12, fontWeight: '700' },
  timingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  timingLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, paddingRight: 8 },
  colorBar: { width: 4, height: 38, borderRadius: 2 },
  timingTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  platPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  platPillText: { fontSize: 10, fontWeight: '800' },
  timingLine: { fontSize: 13, fontWeight: '800' },
  timingTowards: { fontSize: 12 },
  headway: { fontSize: 11, marginTop: 2, fontWeight: '700' },
  timingTimes: { alignItems: 'flex-end' },
  timeVal: { fontSize: 12, fontWeight: '800' },
  muted: { fontSize: 13 },
  gateRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  gateNum: { fontWeight: '800', fontSize: 13, width: 64 },
  gateTowards: { fontSize: 13, flex: 1 },
  facChip: {
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  facText: { fontSize: 12, fontWeight: '700' },
});
