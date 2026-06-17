import { useState } from 'react';
import {
  Avatar, Box, Card, CardContent, Chip, Grid, InputAdornment, Stack,
  TextField, Typography,
} from '@mui/material';
import { Search } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import { usersApi, type UserItem } from '@/api/misc';
import { requestsApi } from '@/api/requests';

const PRESENCE_MAP: Record<string, { label: string; color: string }> = {
  online: { label: 'В сети', color: '#16A34A' },
  on_field: { label: 'На выезде', color: '#F59E0B' },
  on_vacation: { label: 'В отпуске', color: '#6366F1' },
  sick: { label: 'На больничном', color: '#EF4444' },
  offline: { label: 'Не в сети', color: '#94A3B8' },
};

export default function EmployeesPage() {
  const nav = useNavigate();
  const [search, setSearch] = useState('');

  const { data: usersData } = useQuery({
    queryKey: ['users', search],
    queryFn: () => usersApi.list({ search: search || undefined, take: '100' }),
  });

  const { data: openRequests } = useQuery({
    queryKey: ['requests', 'open-all'],
    queryFn: () => requestsApi.list({ take: 500 }),
    select: (d) => d.items.filter(
      (r) => r.currentStateCode !== 'CLOSED' && r.currentStateCode !== 'CANCELLED'
    ),
  });

  const users = usersData?.items ?? [];

  const getActiveRequest = (userId: string) => {
    return (openRequests ?? []).find(
      (r) => r.brigadeId === userId || (r as any).assigneeId === userId
    );
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Typography variant="h4" sx={{ flex: 1 }}>Сотрудники</Typography>
      </Stack>

      <TextField
        placeholder="Поиск по ФИО или email..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        InputProps={{
          startAdornment: <InputAdornment position="start"><Search /></InputAdornment>,
        }}
        sx={{ maxWidth: 400 }}
      />

      <Grid container spacing={2}>
        {users.map((u) => {
          const ps = PRESENCE_MAP[(u as any).presenceStatus ?? 'offline'] ?? PRESENCE_MAP.offline;
          const activeReq = getActiveRequest(u.id);
          return (
            <Grid item xs={12} sm={6} md={4} lg={3} key={u.id}>
              <Card sx={{ cursor: 'pointer', '&:hover': { boxShadow: 6 } }}>
                <CardContent>
                  <Stack direction="row" spacing={2} alignItems="center" mb={1}>
                    <Avatar sx={{ width: 48, height: 48, bgcolor: 'primary.main' }}>
                      {u.fullName.charAt(0)}
                    </Avatar>
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="subtitle1" fontWeight={600}>{u.fullName}</Typography>
                      <Typography variant="caption" color="text.secondary">{u.position ?? u.email}</Typography>
                    </Box>
                  </Stack>

                  <Stack direction="row" spacing={0.5} flexWrap="wrap" mb={1}>
                    <Chip size="small" label={ps.label} sx={{ bgcolor: ps.color, color: '#fff' }} />
                    {u.roles.map((r) => <Chip key={r} size="small" label={r} variant="outlined" />)}
                  </Stack>

                  {u.phone && (
                    <Typography variant="body2" color="text.secondary">
                      {u.phone}
                    </Typography>
                  )}

                  {activeReq && (
                    <Box sx={{ mt: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
                      <Typography variant="caption" color="text.secondary">Текущая заявка:</Typography>
                      <Typography variant="body2"
                        sx={{ cursor: 'pointer', color: 'primary.main', fontWeight: 600 }}
                        onClick={(e) => { e.stopPropagation(); nav(`/requests/${activeReq.id}`); }}>
                        {activeReq.number}: {activeReq.title}
                      </Typography>
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>
          );
        })}
      </Grid>
    </Stack>
  );
}
