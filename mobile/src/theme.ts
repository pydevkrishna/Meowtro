export interface ThemePalette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  card: string;
  border: string;
  text: string;
  textMuted: string;
  textDim: string;
  accent: string;
  accentSoft: string;
  pink: string;
  pinkSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  btnText: string;
}

export const LIGHT_THEME: ThemePalette = {
  bg: '#FFFFFF',
  surface: '#F8FAFC',
  surfaceAlt: '#F1F5F9',
  card: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#475569',
  textDim: '#94A3B8',
  accent: '#0EA5E9',
  accentSoft: '#E0F2FE',
  pink: '#EC4899',
  pinkSoft: '#FCE7F3',
  success: '#10B981',
  successSoft: '#D1FAE5',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  danger: '#EF4444',
  dangerSoft: '#FEE2E2',
  btnText: '#FFFFFF',
};

export function shortLineLabel(lineId: string): string {
  const map: Record<string, string> = {
    red: 'Red',
    yellow: 'Yellow',
    blue: 'Blue',
    blue_branch: 'Blue B',
    green: 'Green',
    green_branch: 'Green B',
    violet: 'Violet',
    pink: 'Pink',
    pink_branch: 'Pink B',
    magenta: 'Magenta',
    grey: 'Grey',
    airport: 'Airport',
    aqua: 'Aqua',
    rapid: 'Rapid',
    rapid_loop: 'Rapid',
    rapid_back: 'Rapid',
    rrts: 'RRTS',
  };
  return map[lineId] ?? lineId;
}
