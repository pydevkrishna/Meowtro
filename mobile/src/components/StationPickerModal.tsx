import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { offlineMetro } from '../engine/offlineRouter';
import { shortLineLabel, ThemePalette } from '../theme';
import { StationInfo } from '../types/metro';

interface Props {
  visible: boolean;
  title: string;
  theme: ThemePalette;
  onSelect: (station: StationInfo) => void;
  onClose: () => void;
}

export const StationPickerModal: React.FC<Props> = ({
  visible,
  title,
  theme,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  const stations = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = offlineMetro.bundle.stations;
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.name_hi && s.name_hi.includes(query.trim()))
    );
  }, [query]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: theme.surfaceAlt }]}>
            <Ionicons name="close" size={20} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          <View style={{ width: 34 }} />
        </View>

        <View
          style={[
            styles.searchWrap,
            { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
          ]}
        >
          <Ionicons name="search" size={18} color={theme.accent} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Where to? (e.g. Rajiv Chowk, Hauz Khas)..."
            placeholderTextColor={theme.textDim}
            style={[styles.input, { color: theme.text }]}
            autoFocus
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <FlatList
          data={stations}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.row, { borderBottomColor: theme.border }]}
              onPress={() => {
                setQuery('');
                onSelect(item);
              }}
            >
              <View style={styles.rowLeft}>
                <View style={styles.nameRow}>
                  <Text style={[styles.stName, { color: theme.text }]}>{item.name}</Text>
                  {item.is_interchange && (
                    <View style={[styles.icBadge, { backgroundColor: theme.pinkSoft }]}>
                      <Text style={[styles.icBadgeText, { color: theme.pink }]}>Switch</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.stSub, { color: theme.textMuted }]}>
                  {item.name_hi ? `${item.name_hi} · ` : ''}
                  {item.layout !== 'Unknown' ? item.layout : 'Metro Station'}
                </Text>
              </View>
              <View style={styles.lineDots}>
                {item.lines.map((lid) => {
                  const line = offlineMetro.linesById[lid];
                  return (
                    <View
                      key={lid}
                      style={[styles.linePill, { backgroundColor: line?.color || theme.accent }]}
                    >
                      <Text
                        style={[styles.linePillText, { color: line?.text_color || '#FFFFFF' }]}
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
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 14,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLeft: { flex: 1, paddingRight: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  stName: { fontSize: 15, fontWeight: '700' },
  stSub: { fontSize: 12, marginTop: 2 },
  icBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  icBadgeText: { fontSize: 10, fontWeight: '800' },
  lineDots: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, maxWidth: 130, justifyContent: 'flex-end' },
  linePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  linePillText: { fontSize: 10, fontWeight: '800' },
});
