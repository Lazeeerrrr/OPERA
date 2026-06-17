import {
  Box,
  Divider,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useTheme,
} from '@mui/material';
import {
  Dashboard,
  Assignment,
  CalendarMonth,
  Map,
  AccountTree,
  Groups,
  Description,
  Analytics,
  People,
  Settings,
  Badge,
  Person,
} from '@mui/icons-material';
import { NavLink } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { useTenantConfig } from '@/hooks/useTenantConfig';

interface NavItem {
  to: string;
  label: string;
  icon: JSX.Element;
  roles?: string[];
}

export function Sidebar({ width }: { width: number }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const bgColor = isDark ? '#0B1120' : '#0F172A';
  const { user } = useAuthStore();
  const { config } = useTenantConfig();
  const userRoles = user?.roles ?? [];

  const nav: NavItem[] = [
    { to: '/dashboard', label: 'Дашборд', icon: <Dashboard /> },
    { to: '/requests',  label: config.terminology.request.plural, icon: <Assignment /> },
    { to: '/calendar',  label: 'Календарь', icon: <CalendarMonth /> },
    { to: '/map',       label: 'Карта', icon: <Map /> },
    { to: '/workflow',  label: 'Жизненный цикл', icon: <AccountTree />, roles: ['SYSTEM_ADMIN', 'TENANT_ADMIN'] },
    { to: '/brigades',  label: config.terminology.brigade.plural, icon: <Groups /> },
    { to: '/reports',   label: 'Отчёты', icon: <Description />, roles: ['SYSTEM_ADMIN', 'TENANT_ADMIN', 'DISPATCHER', 'BRIGADIER'] },
    { to: '/analytics', label: 'Аналитика', icon: <Analytics />, roles: ['SYSTEM_ADMIN', 'TENANT_ADMIN', 'DISPATCHER', 'BRIGADIER', 'OBSERVER'] },
    { to: '/users',     label: 'Пользователи', icon: <People />, roles: ['SYSTEM_ADMIN', 'TENANT_ADMIN'] },
    { to: '/employees', label: 'Сотрудники', icon: <Badge /> },
    { to: '/profile',   label: 'Мой профиль', icon: <Person /> },
    { to: '/settings',  label: 'Настройки', icon: <Settings /> },
  ];

  const visibleNav = nav.filter((item) => {
    if (!item.roles) return true;
    return item.roles.some((r) => userRoles.includes(r));
  });

  return (
    <Drawer
      variant="permanent"
      sx={{
        width,
        flexShrink: 0,
        [`& .MuiDrawer-paper`]: {
          width,
          borderRight: '1px solid',
          borderColor: isDark ? '#1E293B' : 'divider',
          bgcolor: bgColor,
          color: '#E2E8F0',
        },
      }}
    >
      <Toolbar sx={{ px: 3, flexDirection: 'column', alignItems: 'flex-start', py: 1.5 }}>
        <Typography variant="h6" sx={{ fontWeight: 700, letterSpacing: 1, lineHeight: 1.2 }}>
          OPERA
        </Typography>
        {config.industryCode && (
          <Typography variant="caption" sx={{ opacity: 0.7, mt: 0.25 }}>
            {config.tenantName || 'Платформа'}
          </Typography>
        )}
      </Toolbar>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.06)' }} />
      <List sx={{ px: 1.5, py: 2 }}>
        {visibleNav.map((item) => (
          <ListItemButton
            key={item.to}
            component={NavLink}
            to={item.to}
            sx={{
              borderRadius: 1.5,
              mb: 0.5,
              color: '#CBD5E1',
              '&.active': { bgcolor: 'primary.main', color: '#fff' },
              '&:hover': { bgcolor: 'rgba(255,255,255,0.06)' },
            }}
          >
            <ListItemIcon sx={{ color: 'inherit', minWidth: 36 }}>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 14 }} />
          </ListItemButton>
        ))}
      </List>
      <Box sx={{ mt: 'auto', p: 2, fontSize: 11, opacity: 0.6 }}>
        OPERA · v1.0.0
      </Box>
    </Drawer>
  );
}
