import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView, WebViewProps } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { DELHI_METRO_MAP_URI } from '../data/metroMapUri';
import { ThemePalette } from '../theme';

interface Props {
  theme: ThemePalette;
}

const SafeWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView<Record<string, never>>> }
>;

export const MetroMapView: React.FC<Props> = ({ theme }) => {
  const webRef = useRef<WebView<Record<string, never>>>(null);
  const [webKey, setWebKey] = useState(0);

  const html = useMemo(
    () => `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=0.22, minimum-scale=0.15, maximum-scale=4.0, user-scalable=yes" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      background: #EFECE6;
      overflow: auto;
      -webkit-overflow-scrolling: touch;
      touch-action: pan-x pan-y pinch-zoom;
    }
    .stage {
      display: inline-block;
      padding: 24px;
      background: #EFECE6;
    }
    img {
      display: block;
      width: 3840px;
      height: 2915px;
      max-width: none;
      border-radius: 24px;
      box-shadow: 0 10px 40px rgba(15, 23, 42, 0.08);
      background: #FFFFFF;
    }
  </style>
</head>
<body>
  <div class="stage">
    <img src="${DELHI_METRO_MAP_URI}" alt="Delhi Metro Rail Network Map" />
  </div>
</body>
</html>`,
    []
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View
        style={[
          styles.infoBar,
          { backgroundColor: theme.bg, borderBottomColor: theme.border },
        ]}
      >
        <View style={styles.infoLeft}>
          <Ionicons name="map" size={16} color={theme.accent} />
          <Text style={[styles.infoText, { color: theme.textMuted }]}>
            Pinch to zoom · Drag to pan
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.resetBtn, { backgroundColor: theme.surfaceAlt }]}
          onPress={() => setWebKey((k) => k + 1)}
        >
          <Ionicons name="refresh" size={14} color={theme.accent} />
          <Text style={[styles.resetText, { color: theme.accent }]}>Reset View</Text>
        </TouchableOpacity>
      </View>

      <SafeWebView
        key={webKey}
        ref={webRef}
        originWhitelist={['*']}
        source={{ html }}
        javaScriptEnabled={false}
        scalesPageToFit
        setBuiltInZoomControls
        setDisplayZoomControls={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        style={{ flex: 1, backgroundColor: '#EFECE6' }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  infoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  infoLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoText: { fontSize: 12, fontWeight: '700' },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  resetText: { fontSize: 11, fontWeight: '800' },
});
