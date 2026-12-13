import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  DEFAULT_BACKEND_URL,
  planRouteWithFallback,
  syncBundleFromBackend,
} from './src/api/client';
import { ActiveAlarm, AlarmModal } from './src/components/AlarmModal';
import { MetroMapView } from './src/components/MetroMapView';
import { OpeningScreen } from './src/components/OpeningScreen';
import { RouteResultView } from './src/components/RouteResultView';
import { StationDetailSheet } from './src/components/StationDetailSheet';
import { StationPickerModal } from './src/components/StationPickerModal';
import { haversineKm, offlineMetro } from './src/engine/offlineRouter';
import { LIGHT_THEME, shortLineLabel } from './src/theme';
import { RouteMode, RoutePlan, StationInfo } from './src/types/metro';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type TabKey = 'plan' | 'map' | 'stations' | 'sync';

export default function App() {
  const theme = LIGHT_THEME;
  const [showOpening, setShowOpening] = useState(true);
  const [tab, setTab] = useState<TabKey>('plan');

  const [fromStation, setFromStation] = useState<StationInfo>(
    offlineMetro.stationsById.rajiv_chowk || offlineMetro.bundle.stations[0]
  );
  const [toStation, setToStation] = useState<StationInfo>(
    offlineMetro.stationsById.hauz_khas || offlineMetro.bundle.stations[1]
  );
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);
  const [detailStationId, setDetailStationId] = useState<string | null>(null);

  const [isSunday, setIsSunday] = useState(() => new Date().getDay() === 0);
  const [includeRrts, setIncludeRrts] = useState(false);
  const [selectedMode, setSelectedMode] = useState<RouteMode>('min_time');
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeResult, setRouteResult] = useState<{
    min_time: RoutePlan | null;
    min_interchange: RoutePlan | null;
    source: 'api' | 'offline';
  } | null>(null);

  const [recentRoutes, setRecentRoutes] = useState<{ from: StationInfo; to: StationInfo }[]>([]);
  const [stationSearch, setStationSearch] = useState('');
  const [interchangeFilter, setInterchangeFilter] = useState(false);

  // Location & Nearest Metro state
  const [nearestInfo, setNearestInfo] = useState<{
    station: StationInfo;
    distanceKm: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  // Alarm state
  const [alarmModalOpen, setAlarmModalOpen] = useState(false);
  const [alarmInitialStation, setAlarmInitialStation] = useState<StationInfo>(toStation);
  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarm | null>(null);
  const alarmTriggeredRef = useRef(false);

  // Backend Sync state
  const [backendUrl, setBackendUrl] = useState(DEFAULT_BACKEND_URL);
  const [syncStatus, setSyncStatus] = useState<string>('');
  const [syncing, setSyncing] = useState(false);

  const runSearch = async (fromId: string, toId: string, sun = isSunday, rrts = includeRrts) => {
    if (fromId === toId) return;
    setLoadingRoute(true);
    try {
      const res = await planRouteWithFallback(backendUrl, fromId, toId, sun, rrts);
      setRouteResult(res);
      const f = offlineMetro.stationsById[fromId];
      const t = offlineMetro.stationsById[toId];
      if (f && t) {
        setRecentRoutes((prev) => {
          const filtered = prev.filter((r) => !(r.from.id === f.id && r.to.id === t.id));
          return [{ from: f, to: t }, ...filtered].slice(0, 5);
        });
      }
    } finally {
      setLoadingRoute(false);
    }
  };

  const detectNearestMetro = async (autoSetOrigin = true) => {
    setLocating(true);
    setLocError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocError('Location permission denied');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      const nearest = offlineMetro.findNearestStation(coords.lat, coords.lon);
      if (nearest) {
        setNearestInfo(nearest);
        if (autoSetOrigin) {
          setFromStation(nearest.station);
          const nextTo =
            nearest.station.id === toStation.id
              ? offlineMetro.stationsById.rajiv_chowk || offlineMetro.bundle.stations[0]
              : toStation;
          setToStation(nextTo);
          if (nearest.station.id !== nextTo.id) {
            runSearch(nearest.station.id, nextTo.id, isSunday, includeRrts);
          }
        }
      }
    } catch {
      setLocError('Could not fetch GPS location');
    } finally {
      setLocating(false);
    }
  };

  useEffect(() => {
    runSearch(fromStation.id, toStation.id, isSunday, includeRrts);
    detectNearestMetro(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const triggerAlarmAlert = async (stationName: string, reason: string) => {
    if (alarmTriggeredRef.current) return;
    alarmTriggeredRef.current = true;
    Vibration.vibrate([0, 600, 300, 600, 300, 600], true);

    try {
      await Notifications.requestPermissionsAsync();
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Meowtro Wake-Up: ${stationName}`,
          body: reason,
          sound: true,
        },
        trigger: null,
      });
    } catch {
      // Ignore notification permission errors; Alert + vibration still fire
    }

    Alert.alert(
      `Arriving at ${stationName}!`,
      reason,
      [
        {
          text: 'Stop Alarm',
          style: 'destructive',
          onPress: () => {
            Vibration.cancel();
            setActiveAlarm(null);
          },
        },
      ],
      { cancelable: false }
    );
  };

  // Watch active alarm (GPS proximity or countdown timer)
  useEffect(() => {
    if (!activeAlarm) {
      alarmTriggeredRef.current = false;
      Vibration.cancel();
      return;
    }

    alarmTriggeredRef.current = false;
    let cancelled = false;
    let locationSub: Location.LocationSubscription | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    if (activeAlarm.kind === 'gps') {
      (async () => {
        try {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted' || cancelled) return;
          locationSub = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.High,
              timeInterval: 4000,
              distanceInterval: 30,
            },
            (pos) => {
              if (cancelled) return;
              const dKm = haversineKm(
                pos.coords.latitude,
                pos.coords.longitude,
                activeAlarm.station.lat,
                activeAlarm.station.lon
              );
              setActiveAlarm((prev) => (prev ? { ...prev, lastDistanceKm: dKm } : null));
              if (dKm <= activeAlarm.radiusKm) {
                triggerAlarmAlert(
                  activeAlarm.station.name,
                  `You are ${dKm.toFixed(2)} km away from ${activeAlarm.station.name}. Get ready to hop off!`
                );
              }
            }
          );
        } catch {
          // Ignore watcher error
        }
      })();
    } else if (activeAlarm.kind === 'timer' && activeAlarm.targetTimeMs) {
      intervalId = setInterval(() => {
        if (Date.now() >= (activeAlarm.targetTimeMs ?? 0)) {
          if (intervalId) clearInterval(intervalId);
          triggerAlarmAlert(
            activeAlarm.station.name,
            `Your countdown for ${activeAlarm.station.name} is up!`
          );
        }
      }, 1000);
    }

    return () => {
      cancelled = true;
      if (locationSub) locationSub.remove();
      if (intervalId) clearInterval(intervalId);
    };
  }, [activeAlarm?.station.id, activeAlarm?.kind, activeAlarm?.radiusKm, activeAlarm?.targetTimeMs]);

  const swapStations = () => {
    const nextFrom = toStation;
    const nextTo = fromStation;
    setFromStation(nextFrom);
    setToStation(nextTo);
    runSearch(nextFrom.id, nextTo.id);
  };

  const filteredStations = useMemo(() => {
    const q = stationSearch.trim().toLowerCase();
    return offlineMetro.bundle.stations.filter((s) => {
      if (interchangeFilter && !s.is_interchange) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.name_hi && s.name_hi.includes(stationSearch.trim()))
      );
    });
  }, [stationSearch, interchangeFilter]);

  const activeRoutePlan =
    selectedMode === 'min_time'
      ? routeResult?.min_time ?? null
      : routeResult?.min_interchange ?? null;

  const handleSync = async () => {
    setSyncing(true);
    setSyncStatus('');
    try {
      const res = await syncBundleFromBackend(backendUrl);
      setSyncStatus(
        res.updated
          ? `Updated to dataset ${res.version}`
          : `Already up to date (${res.version})`
      );
    } catch (err) {
      setSyncStatus(`Sync failed: ${err instanceof Error ? err.message : 'Network error'}`);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {showOpening ? (
        <OpeningScreen theme={theme} onFinish={() => setShowOpening(false)} />
      ) : (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
          {/* Crisp White Header */}
          <View
            style={[
              styles.topBar,
              { backgroundColor: theme.bg, borderBottomColor: theme.border },
            ]}
          >
            <TouchableOpacity
              style={styles.brandRow}
              onPress={() => setShowOpening(true)}
              activeOpacity={0.8}
            >
              <View style={[styles.logoThumbWrap, { borderColor: theme.border }]}>
                <Image
                  source={require('./assets/meowtro-logo-tight.jpg')}
                  style={styles.logoThumb}
                  resizeMode="cover"
                />
              </View>
              <View>
                <View style={styles.titlePawRow}>
                  <Text style={[styles.brandTitle, { color: theme.text }]}>Meowtro</Text>
                  <Ionicons name="paw" size={14} color={theme.pink} />
                </View>
                <Text style={[styles.brandSub, { color: theme.textMuted }]}>
                  Delhi NCR Metro
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.alarmHeaderBtn,
                {
                  backgroundColor: activeAlarm ? theme.warningSoft : theme.surfaceAlt,
                  borderColor: activeAlarm ? theme.warning : theme.border,
                },
              ]}
              onPress={() => {
                setAlarmInitialStation(toStation);
                setAlarmModalOpen(true);
              }}
            >
              <Ionicons
                name={activeAlarm ? 'alarm' : 'alarm-outline'}
                size={16}
                color={activeAlarm ? theme.warning : theme.text}
              />
              <Text
                style={[
                  styles.alarmHeaderText,
                  { color: activeAlarm ? theme.warning : theme.text },
                ]}
              >
                {activeAlarm ? 'Alarm On' : 'Alarm'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Tab Content */}
          <View style={[styles.body, { backgroundColor: theme.surface }]}>
            {tab === 'plan' && (
              <ScrollView
                contentContainerStyle={styles.scrollPad}
                keyboardShouldPersistTaps="handled"
              >
                {/* Nearest Metro Bar */}
                <View
                  style={[
                    styles.nearestBanner,
                    { backgroundColor: theme.card, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.nearestLeft}>
                    <View style={[styles.gpsDotWrap, { backgroundColor: theme.accentSoft }]}>
                      <Ionicons name="navigate-circle" size={18} color={theme.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.nearestLabel, { color: theme.textDim }]}>
                        NEAREST METRO
                      </Text>
                      <Text style={[styles.nearestVal, { color: theme.text }]} numberOfLines={1}>
                        {locating
                          ? 'Detecting your location...'
                          : nearestInfo
                          ? `${nearestInfo.station.name} (${nearestInfo.distanceKm} km)`
                          : locError || 'Tap GPS to find nearest station'}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={[styles.gpsBtn, { backgroundColor: theme.accentSoft }]}
                    onPress={() => detectNearestMetro(true)}
                    disabled={locating}
                  >
                    {locating ? (
                      <ActivityIndicator size="small" color={theme.accent} />
                    ) : (
                      <Text style={[styles.gpsBtnText, { color: theme.accent }]}>Use GPS</Text>
                    )}
                  </TouchableOpacity>
                </View>

                {/* Planner Card */}
                <View
                  style={[
                    styles.plannerCard,
                    { backgroundColor: theme.card, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.greetingRow}>
                    <Text style={[styles.greetingText, { color: theme.text }]}>
                      Where are we heading today?
                    </Text>
                    <View style={[styles.stationCountPill, { backgroundColor: theme.pinkSoft }]}>
                      <Text style={[styles.stationCountText, { color: theme.pink }]}>
                        {offlineMetro.bundle.stations.length} stns
                      </Text>
                    </View>
                  </View>

                  <View style={styles.stationSelectorRow}>
                    <View style={{ flex: 1, gap: 10 }}>
                      <TouchableOpacity
                        style={[
                          styles.stationInput,
                          { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                        ]}
                        onPress={() => setPickerTarget('from')}
                      >
                        <View style={[styles.endpointDot, { backgroundColor: theme.accent }]} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.inputHint, { color: theme.textDim }]}>FROM</Text>
                          <Text style={[styles.inputVal, { color: theme.text }]}>
                            {fromStation.name}
                          </Text>
                        </View>
                        <Ionicons name="chevron-down" size={16} color={theme.textMuted} />
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.stationInput,
                          { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                        ]}
                        onPress={() => setPickerTarget('to')}
                      >
                        <View style={[styles.endpointDot, { backgroundColor: theme.pink }]} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.inputHint, { color: theme.textDim }]}>TO</Text>
                          <Text style={[styles.inputVal, { color: theme.text }]}>
                            {toStation.name}
                          </Text>
                        </View>
                        <Ionicons name="chevron-down" size={16} color={theme.textMuted} />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      style={[styles.swapBtn, { backgroundColor: theme.accentSoft }]}
                      onPress={swapStations}
                    >
                      <Ionicons name="swap-vertical" size={20} color={theme.accent} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.togglesRow}>
                    <View style={styles.toggleItem}>
                      <Text style={[styles.toggleLabel, { color: theme.textMuted }]}>
                        Sunday / Holiday
                      </Text>
                      <Switch
                        value={isSunday}
                        onValueChange={(v) => {
                          setIsSunday(v);
                          runSearch(fromStation.id, toStation.id, v, includeRrts);
                        }}
                        trackColor={{ false: theme.border, true: theme.accent }}
                      />
                    </View>
                    <View style={styles.toggleItem}>
                      <Text style={[styles.toggleLabel, { color: theme.textMuted }]}>
                        Include RRTS
                      </Text>
                      <Switch
                        value={includeRrts}
                        onValueChange={(v) => {
                          setIncludeRrts(v);
                          runSearch(fromStation.id, toStation.id, isSunday, v);
                        }}
                        trackColor={{ false: theme.border, true: theme.pink }}
                      />
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[styles.searchBtn, { backgroundColor: theme.accent }]}
                    onPress={() => runSearch(fromStation.id, toStation.id)}
                  >
                    {loadingRoute ? (
                      <ActivityIndicator color={theme.btnText} />
                    ) : (
                      <>
                        <Ionicons name="navigate" size={17} color={theme.btnText} />
                        <Text style={[styles.searchBtnText, { color: theme.btnText }]}>
                          Find Route & Fare
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>

                {/* Route Results */}
                {routeResult && (
                  <RouteResultView
                    minTime={routeResult.min_time}
                    minInterchange={routeResult.min_interchange}
                    selectedMode={selectedMode}
                    theme={theme}
                    onSelectMode={setSelectedMode}
                    onOpenStation={(sid) => setDetailStationId(sid)}
                    onOpenOnMap={() => setTab('map')}
                    onSetAlarm={(plan) => {
                      setAlarmInitialStation(plan.to_station);
                      setAlarmModalOpen(true);
                    }}
                  />
                )}

                {/* Recent Searches */}
                {recentRoutes.length > 0 && (
                  <View style={styles.sectionBlock}>
                    <Text style={[styles.sectionHeader, { color: theme.text }]}>
                      Recent Trips
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 8 }}
                    >
                      {recentRoutes.map((r, i) => (
                        <TouchableOpacity
                          key={`${r.from.id}-${r.to.id}-${i}`}
                          style={[
                            styles.recentChip,
                            { backgroundColor: theme.card, borderColor: theme.border },
                          ]}
                          onPress={() => {
                            setFromStation(r.from);
                            setToStation(r.to);
                            runSearch(r.from.id, r.to.id);
                          }}
                        >
                          <Text style={[styles.recentText, { color: theme.text }]}>
                            {r.from.name} → {r.to.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </ScrollView>
            )}

            {tab === 'map' && <MetroMapView theme={theme} />}

            {tab === 'stations' && (
              <View style={{ flex: 1, backgroundColor: theme.bg }}>
                <View
                  style={[
                    styles.stationSearchBar,
                    { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                  ]}
                >
                  <Ionicons name="search" size={18} color={theme.accent} />
                  <TextInput
                    value={stationSearch}
                    onChangeText={setStationSearch}
                    placeholder="Search 288 stations for timings, platforms, gates..."
                    placeholderTextColor={theme.textDim}
                    style={[styles.stationSearchInput, { color: theme.text }]}
                  />
                  <TouchableOpacity
                    onPress={() => setInterchangeFilter((v) => !v)}
                    style={[
                      styles.icToggle,
                      { backgroundColor: theme.card },
                      interchangeFilter && { backgroundColor: theme.pinkSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.icToggleText,
                        { color: interchangeFilter ? theme.pink : theme.textMuted },
                      ]}
                    >
                      Interchanges
                    </Text>
                  </TouchableOpacity>
                </View>

                <FlatList
                  data={filteredStations}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[styles.stationRow, { borderBottomColor: theme.border }]}
                      onPress={() => setDetailStationId(item.id)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.stationRowName, { color: theme.text }]}>
                          {item.name}
                        </Text>
                        <Text style={[styles.stationRowSub, { color: theme.textMuted }]}>
                          {item.layout !== 'Unknown' ? item.layout : 'Metro'} ·{' '}
                          {item.platforms.length}{' '}
                          {item.platforms.length === 1 ? 'platform' : 'platforms'}
                        </Text>
                      </View>
                      <View style={styles.linePillsRow}>
                        {item.lines.map((lid) => {
                          const l = offlineMetro.linesById[lid];
                          return (
                            <View
                              key={lid}
                              style={[
                                styles.miniPill,
                                { backgroundColor: l?.color || theme.accent },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.miniPillText,
                                  { color: l?.text_color || '#FFF' },
                                ]}
                              >
                                {shortLineLabel(lid)}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </TouchableOpacity>
                  )}
                />
              </View>
            )}

            {tab === 'sync' && (
              <ScrollView contentContainerStyle={styles.scrollPad}>
                <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <Text style={[styles.sectionHeader, { color: theme.text }]}>
                    Backend Data Sync
                  </Text>
                  <Text style={[styles.mutedBody, { color: theme.textMuted }]}>
                    Once you deploy your FastAPI backend on a free host (like Render or Koyeb),
                    paste its URL below to pull updated timetables, platforms, or fares without
                    rebuilding the APK.
                  </Text>
                  <TextInput
                    value={backendUrl}
                    onChangeText={setBackendUrl}
                    placeholder="https://your-meowtro-api.onrender.com"
                    placeholderTextColor={theme.textDim}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[
                      styles.urlInput,
                      {
                        backgroundColor: theme.surfaceAlt,
                        borderColor: theme.border,
                        color: theme.text,
                      },
                    ]}
                  />
                  <TouchableOpacity
                    style={[styles.searchBtn, { backgroundColor: theme.accent }]}
                    onPress={handleSync}
                    disabled={syncing}
                  >
                    {syncing ? (
                      <ActivityIndicator color={theme.btnText} />
                    ) : (
                      <>
                        <Ionicons name="cloud-download-outline" size={18} color={theme.btnText} />
                        <Text style={[styles.searchBtnText, { color: theme.btnText }]}>
                          Check & Sync Dataset
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                  {!!syncStatus && (
                    <Text style={[styles.syncStatus, { color: theme.success }]}>{syncStatus}</Text>
                  )}
                </View>

                <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <Text style={[styles.sectionHeader, { color: theme.text }]}>
                    Dataset Info
                  </Text>
                  <Text style={[styles.mutedBody, { color: theme.textMuted }]}>
                    Version: {offlineMetro.bundle.version}
                  </Text>
                  <Text style={[styles.mutedBody, { color: theme.textMuted }]}>
                    Stations: {offlineMetro.bundle.stations.length} · Lines:{' '}
                    {offlineMetro.bundle.lines.length}
                  </Text>
                  <Text style={[styles.mutedBody, { color: theme.textMuted }]}>
                    Validity: {offlineMetro.bundle.valid_from} → {offlineMetro.bundle.valid_to}
                  </Text>
                </View>
              </ScrollView>
            )}
          </View>

          {/* Bottom Navigation */}
          <View
            style={[
              styles.tabBar,
              { backgroundColor: theme.bg, borderTopColor: theme.border },
            ]}
          >
            {(
              [
                ['plan', 'Plan', 'navigate-outline'],
                ['map', 'Map', 'map-outline'],
                ['stations', 'Stations', 'train-outline'],
                ['sync', 'Settings', 'options-outline'],
              ] as [TabKey, string, keyof typeof Ionicons.glyphMap][]
            ).map(([key, label, icon]) => {
              const active = tab === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={styles.tabItem}
                  onPress={() => setTab(key)}
                >
                  <View
                    style={[
                      styles.tabPill,
                      active && { backgroundColor: theme.accentSoft },
                    ]}
                  >
                    <Ionicons
                      name={icon}
                      size={20}
                      color={active ? theme.accent : theme.textMuted}
                    />
                  </View>
                  <Text
                    style={[
                      styles.tabLabel,
                      { color: active ? theme.accent : theme.textMuted },
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Modals */}
          <StationPickerModal
            visible={pickerTarget !== null}
            title={
              pickerTarget === 'from' ? 'Select Origin Station' : 'Select Destination Station'
            }
            theme={theme}
            onClose={() => setPickerTarget(null)}
            onSelect={(st) => {
              if (pickerTarget === 'from') {
                setFromStation(st);
                setPickerTarget(null);
                runSearch(st.id, toStation.id);
              } else {
                setToStation(st);
                setPickerTarget(null);
                runSearch(fromStation.id, st.id);
              }
            }}
          />

          <StationDetailSheet
            stationId={detailStationId}
            theme={theme}
            onClose={() => setDetailStationId(null)}
            onSetOrigin={(sid) => {
              const st = offlineMetro.stationsById[sid];
              if (st) {
                setFromStation(st);
                setTab('plan');
                runSearch(st.id, toStation.id);
              }
            }}
            onSetDest={(sid) => {
              const st = offlineMetro.stationsById[sid];
              if (st) {
                setToStation(st);
                setTab('plan');
                runSearch(fromStation.id, st.id);
              }
            }}
          />

          <AlarmModal
            visible={alarmModalOpen}
            theme={theme}
            initialStation={alarmInitialStation}
            suggestedMinutes={Math.max(1, (activeRoutePlan?.total_time_mins ?? 10) - 3)}
            activeAlarm={activeAlarm}
            onArmAlarm={(alarm) => setActiveAlarm(alarm)}
            onCancelAlarm={() => {
              Vibration.cancel();
              setActiveAlarm(null);
            }}
            onClose={() => setAlarmModalOpen(false)}
          />
        </SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  logoThumbWrap: {
    width: 44,
    height: 44,
    borderRadius: 13,
    overflow: 'hidden',
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
  },
  logoThumb: { width: '100%', height: '100%' },
  titlePawRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  brandTitle: { fontSize: 20, fontWeight: '900', letterSpacing: 0.2 },
  brandSub: { fontSize: 11, fontWeight: '600' },
  alarmHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  alarmHeaderText: { fontSize: 12, fontWeight: '800' },
  stationCountPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  stationCountText: { fontSize: 11, fontWeight: '800' },
  body: { flex: 1 },
  scrollPad: { padding: 14, gap: 12, paddingBottom: 30 },
  nearestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 10,
  },
  nearestLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  gpsDotWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nearestLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  nearestVal: { fontSize: 13, fontWeight: '800', marginTop: 1 },
  gpsBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  gpsBtnText: { fontSize: 12, fontWeight: '800' },
  plannerCard: {
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greetingText: { fontSize: 14, fontWeight: '800' },
  stationSelectorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stationInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
  },
  endpointDot: { width: 10, height: 10, borderRadius: 5 },
  inputHint: { fontSize: 10, fontWeight: '800' },
  inputVal: { fontSize: 15, fontWeight: '800' },
  swapBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  togglesRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  toggleItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  toggleLabel: { fontSize: 12, fontWeight: '700' },
  searchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 999,
    paddingVertical: 13,
  },
  searchBtnText: { fontSize: 15, fontWeight: '800' },
  sectionBlock: { gap: 10, marginTop: 4 },
  sectionHeader: { fontSize: 15, fontWeight: '800' },
  recentChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  recentText: { fontSize: 12, fontWeight: '700' },
  stationSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  stationSearchInput: { flex: 1, paddingVertical: 11, fontSize: 14 },
  icToggle: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  icToggleText: { fontSize: 11, fontWeight: '800' },
  stationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stationRowName: { fontSize: 15, fontWeight: '700' },
  stationRowSub: { fontSize: 12, marginTop: 2 },
  linePillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    maxWidth: 135,
    justifyContent: 'flex-end',
  },
  miniPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  miniPillText: { fontSize: 10, fontWeight: '800' },
  card: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    gap: 12,
  },
  mutedBody: { fontSize: 13, lineHeight: 19 },
  urlInput: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 13,
  },
  syncStatus: { fontSize: 13, fontWeight: '700' },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 6,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 2 },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tabLabel: { fontSize: 11, fontWeight: '800' },
});
