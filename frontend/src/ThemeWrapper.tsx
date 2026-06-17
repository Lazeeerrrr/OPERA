import { useMemo } from 'react';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { useThemeStore } from '@/stores/themeStore';
import { buildTheme } from './theme';
import { useTenantConfig } from '@/hooks/useTenantConfig';

export function ThemeWrapper({ children }: { children: React.ReactNode }) {
  const mode = useThemeStore((s) => s.mode);
  const { config } = useTenantConfig();

  const theme = useMemo(
    () => buildTheme(mode, { primary: config.accentColor, secondary: config.secondaryColor }),
    [mode, config.accentColor, config.secondaryColor],
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
