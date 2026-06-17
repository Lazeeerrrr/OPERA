import { createTheme, type PaletteMode } from '@mui/material';
import { ruRU } from '@mui/material/locale';

export interface ThemeAccent {
  primary: string;
  secondary: string;
}

const DEFAULT_ACCENT: ThemeAccent = { primary: '#1E3A8A', secondary: '#0EA5E9' };

function lighten(hex: string, amount = 0.2): string {
  const m = hex.replace('#', '').match(/.{2}/g);
  if (!m) return hex;
  const [r, g, b] = m.map((p) => parseInt(p, 16));
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function darken(hex: string, amount = 0.2): string {
  const m = hex.replace('#', '').match(/.{2}/g);
  if (!m) return hex;
  const [r, g, b] = m.map((p) => parseInt(p, 16));
  const mix = (c: number) => Math.round(c * (1 - amount));
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

export function buildTheme(mode: PaletteMode, accent: ThemeAccent = DEFAULT_ACCENT) {
  const isDark = mode === 'dark';
  const primary = accent.primary || DEFAULT_ACCENT.primary;
  const secondary = accent.secondary || DEFAULT_ACCENT.secondary;

  return createTheme(
    {
      palette: {
        mode,
        primary: { main: primary, light: lighten(primary, 0.2), dark: darken(primary, 0.2) },
        secondary: { main: secondary },
        success: { main: '#16A34A' },
        warning: { main: '#F59E0B' },
        error: { main: '#DC2626' },
        background: {
          default: isDark ? '#0B1120' : '#F5F7FA',
          paper: isDark ? '#111827' : '#FFFFFF',
        },
      },
      typography: {
        fontFamily: 'Inter, "Segoe UI", Roboto, system-ui, sans-serif',
        h1: { fontWeight: 700 },
        h2: { fontWeight: 700 },
        h3: { fontWeight: 600 },
        h4: { fontWeight: 600 },
        h5: { fontWeight: 600 },
        h6: { fontWeight: 600 },
        button: { textTransform: 'none', fontWeight: 600 },
      },
      shape: { borderRadius: 10 },
      components: {
        MuiButton: { defaultProps: { disableElevation: true } },
        MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
        MuiCard: { styleOverrides: { root: { borderRadius: 14 } } },
        MuiAppBar: {
          styleOverrides: {
            root: {
              backgroundColor: isDark ? '#111827' : '#FFFFFF',
              color: isDark ? '#E2E8F0' : '#0F172A',
              borderBottom: `1px solid ${isDark ? '#1E293B' : '#E2E8F0'}`,
              boxShadow: 'none',
            },
          },
        },
      },
    },
    ruRU,
  );
}
