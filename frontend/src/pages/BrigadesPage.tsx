import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, IconButton, MenuItem, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import { Add, Delete, PersonAdd, PersonRemove } from '@mui/icons-material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { brigadesApi, geozonesApi, usersApi } from '@/api/misc';

const MEMBER_ROLES = ['BRIGADIER', 'MEMBER', 'DRIVER', 'TRAINEE'];
const PRESENCE = [
  { value: 'online', label: 'В сети', color: '#16A34A' },
  { value: 'on_field', label: 'На выезде', color: '#F59E0B' },
  { value: 'on_vacation', label: 'В отпуске', color: '#6366F1' },
  { value: 'sick', label: 'На больничном', color: '#EF4444' },
  { value: 'offline', label: 'Не в сети', color: '#94A3B8' },
];

function presenceChip(status: string) {
  const p = PRESENCE.find((x) => x.value === status) ?? PRESENCE[4];
  return <Chip size="small" label={p.label} sx={{ bgcolor: p.color, color: '#fff' }} />;
}

export default function BrigadesPage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [memberOpen, setMemberOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ code: '', name: '', capacity: '3', homeZoneId: '' });
  const [memberForm, setMemberForm] = useState({ userId: '', role: 'MEMBER' });

  const { data: brigades } = useQuery({ queryKey: ['brigades'], queryFn: () => brigadesApi.list() });
  const { data: zones } = useQuery({ queryKey: ['geozones'], queryFn: () => geozonesApi.list() });
  const { data: usersData } = useQuery({ queryKey: ['users'], queryFn: () => usersApi.list() });
  const users = usersData?.items ?? [];

  const createMut = useMutation({
    mutationFn: () => brigadesApi.create({
      code: form.code, name: form.name,
      capacity: Number(form.capacity) || 3,
      homeZoneId: form.homeZoneId || undefined,
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['brigades'] }); setCreateOpen(false); setError(null); },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка'),
  });

  const addMemberMut = useMutation({
    mutationFn: ({ brigadeId }: { brigadeId: string }) =>
      brigadesApi.addMember(brigadeId, memberForm.userId, memberForm.role),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['brigades'] }); setMemberOpen(null); },
  });

  const removeMemberMut = useMutation({
    mutationFn: ({ brigadeId, userId }: { brigadeId: string; userId: string }) =>
      brigadesApi.removeMember(brigadeId, userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['brigades'] }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => brigadesApi.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['brigades'] }),
  });

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Typography variant="h4" sx={{ flex: 1 }}>Подразделения / Бригады</Typography>
        <Button variant="contained" startIcon={<Add />}
          onClick={() => {
            setForm({ code: '', name: '', capacity: '3', homeZoneId: '' });
            setError(null); setCreateOpen(true);
          }}>
          Создать подразделение
        </Button>
      </Stack>

      <Grid container spacing={2}>
        {(brigades ?? []).map((b) => (
          <Grid item xs={12} md={6} lg={4} key={b.id}>
            <Card>
              <CardContent>
                <Stack direction="row" spacing={1} alignItems="center" mb={1}>
                  <Typography variant="h6" sx={{ flex: 1 }}>{b.name}</Typography>
                  <Tooltip title="Удалить">
                    <IconButton size="small" color="error"
                      onClick={() => { if (window.confirm(`Удалить "${b.name}"?`)) deleteMut.mutate(b.id); }}>
                      <Delete fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
                <Typography variant="caption" color="text.secondary" component="div">
                  Код: {b.code} · Вместимость: {b.capacity}
                  {b.homeZone ? ` · Зона: ${b.homeZone.name}` : ''}
                </Typography>

                <Box mt={1.5}>
                  <Typography variant="body2" fontWeight={600}>
                    Сотрудники ({b.members.length}):
                  </Typography>
                  {b.members.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic', mt: 0.5 }}>
                      Нет сотрудников
                    </Typography>
                  ) : (
                    b.members.map((m) => {
                      const u = users.find((u) => u.id === m.user.id);
                      return (
                        <Stack key={m.user.id} direction="row" alignItems="center" spacing={1} sx={{ mt: 0.5 }}>
                          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                            <Typography variant="body2" component="span">{m.user.fullName}</Typography>
                            <Chip size="small" label={m.role} variant="outlined" />
                            {presenceChip((u as any)?.presenceStatus ?? 'offline')}
                          </Box>
                          <Tooltip title="Убрать из подразделения">
                            <IconButton size="small" color="error"
                              onClick={() => removeMemberMut.mutate({ brigadeId: b.id, userId: m.user.id })}>
                              <PersonRemove fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      );
                    })
                  )}
                  <Button size="small" startIcon={<PersonAdd />} sx={{ mt: 1 }}
                    onClick={() => { setMemberForm({ userId: '', role: 'MEMBER' }); setMemberOpen(b.id); }}>
                    Добавить сотрудника
                  </Button>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Новое подразделение</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Код" required value={form.code} placeholder="BR-02"
            onChange={(e) => setForm({ ...form, code: e.target.value })} />
          <TextField label="Название" required value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Вместимость" type="number" value={form.capacity}
            onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
          <TextField select label="Зона ответственности" value={form.homeZoneId}
            onChange={(e) => setForm({ ...form, homeZoneId: e.target.value })}>
            <MenuItem value="">Без зоны</MenuItem>
            {(zones ?? []).map((z) => <MenuItem key={z.id} value={z.id}>{z.name} ({z.code})</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Отмена</Button>
          <Button variant="contained" disabled={createMut.isPending || !form.code || !form.name}
            onClick={() => createMut.mutate()}>Создать</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!memberOpen} onClose={() => setMemberOpen(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Добавить сотрудника</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          <TextField select label="Сотрудник" value={memberForm.userId}
            onChange={(e) => setMemberForm({ ...memberForm, userId: e.target.value })}>
            {users.map((u) => <MenuItem key={u.id} value={u.id}>{u.fullName} ({u.email})</MenuItem>)}
          </TextField>
          <TextField select label="Роль" value={memberForm.role}
            onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}>
            {MEMBER_ROLES.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMemberOpen(null)}>Отмена</Button>
          <Button variant="contained" disabled={!memberForm.userId}
            onClick={() => memberOpen && addMemberMut.mutate({ brigadeId: memberOpen })}>
            Добавить
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
