import React, { useEffect, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemePalette } from '../theme';
import { StationInfo } from '../types/metro';
import { StationPickerModal } from './StationPickerModal';

export type AlarmKind = 'gps' | 'timer';

export interface ActiveAlarm {
  station: StationInfo;
  kind: AlarmKind;
  radiusKm: number;
  targetTimeMs?: number;
  lastDistanceKm?: number | null;
}

interface Props {
  visible: boolean;
  theme: ThemePalette;
  initialStation: StationInfo;
  suggestedMinutes: number;
  activeAlarm: ActiveAlarm | null;
  onArmAlarm: (alarm: ActiveAlarm) => void;
  onCancelAlarm: () => void;
  onClose: () => void;
}

const RADIUS_OPTIONS = [0.5, 1.0, 1.5, 2.0];

export const AlarmModal: React.FC<Props> = ({
  visible,
  theme,
  initialStation,
  suggestedMinutes,
  activeAlarm,
  onArmAlarm,
  onCancelAlarm,
  onClose,
}) => {
  const [station, setStation] = useState<StationInfo>(initialStation);
  const [kind, setKind] = useState<AlarmKind>('gps');
  const [radiusKm, setRadiusKm] = useState<number>(1.0);
  const [timerMins, setTimerMins] = useState<string>(String(Math.max(1, suggestedMinutes)));
  const [pickOpen, setPickOpen] = useState(false);

  useEffect(() => {
    if (visible) {
      setStation(activeAlarm?.station ?? initialStation);
      if (activeAlarm) {
        setKind(activeAlarm.kind);
        setRadiusKm(activeAlarm.radiusKm);
      } else {
        setTimerMins(String(Math.max(1, suggestedMinutes)));
      }
    }
  }, [visible, initialStation, suggestedMinutes, activeAlarm]);

  const remainingTimerText = (() => {
    if (!activeAlarm || activeAlarm.kind !== 'timer' || !activeAlarm.targetTimeMs) return null;
    const secs = Math.max(0, Math.ceil((activeAlarm.targetTimeMs - Date.now()) / 1000));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  })();

  const handleStart = () => {
    const minsNum = Math.max(1, parseInt(timerMins, 10) || 5);
    onArmAlarm({
      station,
      kind,
      radiusKm,
      targetTimeMs: kind === 'timer' ? Date.now() + minsNum * 60_000 : undefined,
      lastDistanceKm: null,
    });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <TouchableOpacity
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: theme.surfaceAlt }]}
          >
            <Ionicons name="close" size={20} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: theme.text }]}>Station Arrival Alarm</Text>
          <View style={{ width: 34 }} />
        </View>

        <View style={styles.body}>
          {activeAlarm && (
            <View
              style={[
                styles.activeCard,
                { backgroundColor: theme.warningSoft, borderColor: theme.warning },
              ]}
            >
              <View style={styles.activeRow}>
                <Ionicons name="alarm" size={22} color={theme.warning} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.activeTitle, { color: theme.text }]}>
                    Armed for {activeAlarm.station.name}
                  </Text>
                  <Text style={[styles.activeSub, { color: theme.textMuted }]}>
                    {activeAlarm.kind === 'gps'
                      ? `Alerts within ${activeAlarm.radiusKm} km${
                          activeAlarm.lastDistanceKm != null
                            ? ` (currently ${activeAlarm.lastDistanceKm.toFixed(2)} km away)`
                            : ''
                        }`
                      : `Timer remaining: ${remainingTimerText}`}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={[styles.cancelBtn, { backgroundColor: theme.dangerSoft }]}
                onPress={onCancelAlarm}
              >
                <Text style={[styles.cancelText, { color: theme.danger }]}>Cancel Alarm</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Target Station Selector */}
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.label, { color: theme.textMuted }]}>ALERT ME BEFORE STATION</Text>
            <TouchableOpacity
              style={[
                styles.stationBox,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
              ]}
              onPress={() => setPickOpen(true)}
            >
              <Ionicons name="train" size={18} color={theme.accent} />
              <Text style={[styles.stationName, { color: theme.text }]}>{station.name}</Text>
              <Ionicons name="chevron-down" size={16} color={theme.textMuted} />
            </TouchableOpacity>

            <Text style={[styles.label, { color: theme.textMuted, marginTop: 8 }]}>ALARM MODE</Text>
            <View style={styles.modeRow}>
              <TouchableOpacity
                style={[
                  styles.modeBtn,
                  { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                  kind === 'gps' && { backgroundColor: theme.accentSoft, borderColor: theme.accent },
                ]}
                onPress={() => setKind('gps')}
              >
                <Ionicons
                  name="location"
                  size={16}
                  color={kind === 'gps' ? theme.accent : theme.textMuted}
                />
                <Text
                  style={[
                    styles.modeText,
                    { color: kind === 'gps' ? theme.accent : theme.text },
                  ]}
                >
                  GPS Proximity
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modeBtn,
                  { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                  kind === 'timer' && { backgroundColor: theme.pinkSoft, borderColor: theme.pink },
                ]}
                onPress={() => setKind('timer')}
              >
                <Ionicons
                  name="timer"
                  size={16}
                  color={kind === 'timer' ? theme.pink : theme.textMuted}
                />
                <Text
                  style={[
                    styles.modeText,
                    { color: kind === 'timer' ? theme.pink : theme.text },
                  ]}
                >
                  Tunnel Timer
                </Text>
              </TouchableOpacity>
            </View>

            {kind === 'gps' ? (
              <View style={{ gap: 8 }}>
                <Text style={[styles.helper, { color: theme.textMuted }]}>
                  Wake me up when I am within:
                </Text>
                <View style={styles.radiusRow}>
                  {RADIUS_OPTIONS.map((r) => {
                    const active = radiusKm === r;
                    return (
                      <TouchableOpacity
                        key={r}
                        style={[
                          styles.radiusChip,
                          { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                          active && { backgroundColor: theme.accentSoft, borderColor: theme.accent },
                        ]}
                        onPress={() => setRadiusKm(r)}
                      >
                        <Text
                          style={[
                            styles.radiusText,
                            { color: active ? theme.accent : theme.text },
                          ]}
                        >
                          {r < 1 ? `${r * 1000} m` : `${r} km`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <Text style={[styles.helper, { color: theme.textMuted }]}>
                  Alert after minutes (great for underground tunnels without GPS):
                </Text>
                <View style={styles.timerRow}>
                  <TextInput
                    value={timerMins}
                    onChangeText={setTimerMins}
                    keyboardType="number-pad"
                    style={[
                      styles.timerInput,
                      {
                        backgroundColor: theme.surfaceAlt,
                        borderColor: theme.border,
                        color: theme.text,
                      },
                    ]}
                  />
                  <Text style={[styles.minsUnit, { color: theme.textMuted }]}>minutes</Text>
                </View>
              </View>
            )}

            <TouchableOpacity
              style={[styles.armBtn, { backgroundColor: theme.accent }]}
              onPress={handleStart}
            >
              <Ionicons name="notifications" size={18} color={theme.btnText} />
              <Text style={[styles.armText, { color: theme.btnText }]}>Set Station Alarm</Text>
            </TouchableOpacity>
          </View>
        </View>

        <StationPickerModal
          visible={pickOpen}
          title="Select Alarm Station"
          theme={theme}
          onClose={() => setPickOpen(false)}
          onSelect={(s) => {
            setStation(s);
            setPickOpen(false);
          }}
        />
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '800' },
  body: { padding: 16, gap: 14 },
  activeCard: {
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    gap: 10,
  },
  activeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  activeTitle: { fontSize: 15, fontWeight: '800' },
  activeSub: { fontSize: 12, marginTop: 2, fontWeight: '600' },
  cancelBtn: {
    borderRadius: 999,
    paddingVertical: 9,
    alignItems: 'center',
  },
  cancelText: { fontSize: 13, fontWeight: '800' },
  card: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    gap: 12,
  },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  stationBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  stationName: { flex: 1, fontSize: 15, fontWeight: '800' },
  modeRow: { flexDirection: 'row', gap: 10 },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  modeText: { fontSize: 13, fontWeight: '800' },
  helper: { fontSize: 12, fontWeight: '600' },
  radiusRow: { flexDirection: 'row', gap: 8 },
  radiusChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  radiusText: { fontSize: 12, fontWeight: '800' },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timerInput: {
    width: 90,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  minsUnit: { fontSize: 14, fontWeight: '700' },
  armBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 999,
    paddingVertical: 14,
    marginTop: 6,
  },
  armText: { fontSize: 15, fontWeight: '800' },
});
