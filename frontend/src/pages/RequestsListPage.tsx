import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, Chip, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { Add } from '@mui/icons-material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import dayjs from 'dayjs';

import { requestsApi } from '@/api/requests';
import { stateLabel, stateColor, priorityLabel } from '@/utils/stateLabels';
import { useTerminology } from '@/hooks/useTenantConfig';

const PRIORITY_CHIP_COLOR: Record<string, 'default' | 'info' | 'warning' | 'error'> = {
  LOW: 'default', NORMAL: 'info', HIGH: 'warning', CRITICAL: 'error', EMERGENCY: 'error',
};

const ALL_STATES = [
  'CREATED', 'ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ON_SITE', 'IN_PROGRESS',
  'PAUSED', 'WAITING_CLIENT', 'DONE_BY_FIELD', 'CLOSED', 'CANCELLED',
];

const HIDDEN_BY_DEFAULT = ['CLOSED', 'CANCELLED'];

export default function RequestsListPage() {
  const nav = useNavigate();
  const terminology = useTerminology();
  const [search, setSearch] = useState('');
  const [state, setState] = useState('ACTIVE');
  const [priority, setPriority] = useState('');

  const stateFilter = ['ACTIVE', ''].includes(state) ? undefined : state || undefined;

  const { data, isLoading } = useQuery({
    queryKey: ['requests', { search, state, priority }],
    queryFn: () =>
      requestsApi.list({
        search: search || undefined,
        state: stateFilter,
        priority: priority || undefined,
        take: 200,
      }),
  });

  const filteredItems = state === 'ACTIVE'
    ? (data?.items ?? []).filter((r) => !HIDDEN_BY_DEFAULT.includes(r.currentStateCode))
    : (data?.items ?? []);

  const cols: GridColDef[] = [
    { field: 'number', headerName: '№', width: 160 },
    { field: 'title', headerName: 'Тема', flex: 1, minWidth: 240 },
    {
      field: 'type', headerName: 'Тип', width: 180,
      valueGetter: (_v, row) => row.type?.name ?? '—',
    },
    {
      field: 'priority', headerName: 'Приоритет', width: 130,
      renderCell: (p) => (
        <Chip size="small" label={priorityLabel(p.value as string)}
          color={PRIORITY_CHIP_COLOR[p.value as string] ?? 'default'} />
      ),
    },
    {
      field: 'currentStateCode', headerName: 'Статус', width: 190,
      renderCell: (p) => (
        <Chip size="small" label={stateLabel(p.value as string)}
          sx={{ bgcolor: stateColor(p.value as string), color: '#fff' }} />
      ),
    },
    {
      field: 'brigade', headerName: 'Подразделение', width: 200,
      valueGetter: (_v, row) => row.brigade?.name ?? '—',
    },
    {
      field: 'scheduledAt', headerName: 'Выезд', width: 160,
      valueGetter: (_v, row) => row.scheduledAt ? dayjs(row.scheduledAt as string).format('DD.MM.YYYY HH:mm') : '—',
    },
    {
      field: 'deadlineAt', headerName: 'Крайний срок', width: 160,
      valueGetter: (_v, row) => row.deadlineAt ? dayjs(row.deadlineAt as string).format('DD.MM.YYYY HH:mm') : '—',
    },
    {
      field: 'createdAt', headerName: 'Создана', width: 160,
      valueGetter: (v) => dayjs(v as string).format('DD.MM.YYYY HH:mm'),
    },
  ];

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Typography variant="h4" sx={{ flex: 1 }}>{terminology.request.plural}</Typography>
        <Button variant="contained" startIcon={<Add />} onClick={() => nav('/requests/new')}>
          {terminology.newRequestAction}
        </Button>
      </Stack>

      <Card sx={{ p: 2 }}>
        <Stack direction="row" spacing={2} flexWrap="wrap">
          <TextField label="Поиск" value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ minWidth: 260 }} size="small" />
          <TextField select label="Статус" value={state}
            onChange={(e) => setState(e.target.value)}
            size="small" sx={{ minWidth: 240 }}>
            <MenuItem value="ACTIVE">Активные (без закрытых и отменённых)</MenuItem>
            <MenuItem value="">Все (включая закрытые и отменённые)</MenuItem>
            {ALL_STATES.map((s) => (
              <MenuItem key={s} value={s}>{stateLabel(s)}</MenuItem>
            ))}
          </TextField>
          <TextField select label="Приоритет" value={priority}
            onChange={(e) => setPriority(e.target.value)}
            size="small" sx={{ minWidth: 160 }}>
            <MenuItem value="">Все</MenuItem>
            <MenuItem value="LOW">Низкий</MenuItem>
            <MenuItem value="NORMAL">Обычный</MenuItem>
            <MenuItem value="HIGH">Высокий</MenuItem>
            <MenuItem value="CRITICAL">Критичный</MenuItem>
            <MenuItem value="EMERGENCY">Экстренный</MenuItem>
          </TextField>
        </Stack>
      </Card>

      <Card>
        <Box sx={{ height: 'calc(100vh - 280px)', minHeight: 480 }}>
          <DataGrid
            rows={filteredItems}
            getRowId={(r) => r.id}
            columns={cols}
            loading={isLoading}
            onRowClick={(p) => nav(`/requests/${p.id}`)}
            disableRowSelectionOnClick
            pageSizeOptions={[25, 50, 100]}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
          />
        </Box>
      </Card>
    </Stack>
  );
}
