import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemePalette } from '../theme';

interface Props {
  theme: ThemePalette;
  onFinish: () => void;
}

const LINE_DOTS = ['#D6262B', '#E6B000', '#1A6DD1', '#E5679F', '#B0137A', '#00A5B8'];

export const OpeningScreen: React.FC<Props> = ({ theme, onFinish }) => {
  const scaleAnim = useRef(new Animated.Value(0.84)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const bobAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 6,
        tension: 60,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
    ]).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bobAnim, {
          toValue: -6,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(bobAnim, {
          toValue: 0,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();

    const timer = setTimeout(onFinish, 2000);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [bobAnim, fadeAnim, onFinish, scaleAnim]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
      <Animated.View
        style={[
          styles.centerWrap,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <Animated.View
          style={[
            styles.logoFrame,
            {
              borderColor: theme.border,
              transform: [{ translateY: bobAnim }],
            },
          ]}
        >
          <Image
            source={require('../../assets/meowtro-logo-tight.jpg')}
            style={styles.logoImg}
            resizeMode="cover"
          />
        </Animated.View>

        <View style={styles.titleBlock}>
          <View style={styles.brandRow}>
            <Text style={[styles.brand, { color: theme.text }]}>Meowtro</Text>
            <View style={[styles.pawBadge, { backgroundColor: theme.pinkSoft }]}>
              <Ionicons name="paw" size={14} color={theme.pink} />
            </View>
          </View>
          <Text style={[styles.tagline, { color: theme.textMuted }]}>
            Your cute Delhi NCR Metro companion
          </Text>
        </View>

        <View style={styles.dotsRow}>
          {LINE_DOTS.map((c) => (
            <View key={c} style={[styles.lineDot, { backgroundColor: c }]} />
          ))}
        </View>

        <TouchableOpacity
          style={[styles.hopBtn, { backgroundColor: theme.accent }]}
          onPress={onFinish}
          activeOpacity={0.85}
        >
          <Text style={[styles.hopText, { color: theme.btnText }]}>Hop On</Text>
          <Ionicons name="arrow-forward" size={16} color={theme.btnText} />
        </TouchableOpacity>
      </Animated.View>

      <Text style={[styles.footer, { color: theme.textDim }]}>
        Delhi NCR · 288 Metro Stations
      </Text>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
  },
  logoFrame: {
    width: 172,
    height: 172,
    borderRadius: 42,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#0EA5E9',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 8,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  titleBlock: {
    alignItems: 'center',
    gap: 6,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brand: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  pawBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagline: {
    fontSize: 15,
    fontWeight: '600',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  lineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  hopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 26,
    paddingVertical: 13,
    borderRadius: 999,
    marginTop: 8,
  },
  hopText: {
    fontSize: 15,
    fontWeight: '800',
  },
  footer: {
    fontSize: 12,
    fontWeight: '600',
  },
});
