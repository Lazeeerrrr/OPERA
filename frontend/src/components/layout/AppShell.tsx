import { Outlet } from 'react-router-dom';
import { Box } from '@mui/material';

import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { useNotificationsSocket } from '@/hooks/useNotifications';

const SIDEBAR_WIDTH = 248;

export function AppShell() {
  // Подключаем WebSocket для real-time уведомлений
  useNotificationsSocket();

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <Sidebar width={SIDEBAR_WIDTH} />
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <TopBar />
        <Box component="main" sx={{ p: 3, flex: 1, overflow: 'auto' }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
