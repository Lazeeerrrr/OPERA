import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, Divider, FormControl, Grid, InputLabel,
  MenuItem, OutlinedInput, Select, Stack, TextField, Typography, Chip,
} from '@mui/material';
import { useMutation, useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { apiClient, unwrap } from '@/api/client';
import { useTerminology } from '@/hooks/useTenantConfig';
import { requestsApi } from '@/api/requests';
import { brigadesApi, usersApi } from '@/api/misc';

interface RequestType {
  id: string;
  code: string;
  name: string;
  color: string | null;
}

export default function RequestCreatePage() {
  const nav = useNavigate();
  const terminology = useTerminology();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [typeId, setTypeId] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [brigadeId, setBrigadeId] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [addressText, setAddressText] = useState('');
  const [lng, setLng] = useState('');
  const [lat, setLat] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientObject, setClientObject] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [deadlineAt, setDeadlineAt] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: types } = useQuery({
    queryKey: ['requestTypes'],
    queryFn: () => unwrap<RequestType[]>(apiClient.get('/v1/tenants/me/request-types')),
  });

  const { data: brigades } = useQuery({
    queryKey: ['brigades'],
    queryFn: () => brigadesApi.list(),
  });

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list(),
  });

  // Список доступных исполнителей: члены выбранного подразделения
  const selectedBrigade = (brigades ?? []).find((b) => b.id === brigadeId);
  const availableAssignees = selectedBrigade
    ? selectedBrigade.members.map((m) => m.user)
    : (usersData?.items ?? []);

  const createMut = useMutation({
    mutationFn: () =>
      requestsApi.create({
        title,
        description: description || undefined,
        typeId,
        priority,
        addressText: addressText || undefined,
        location: lng && lat ? { lng: +lng, lat: +lat } : undefined,
        brigadeId: brigadeId || undefined,
        assigneeIds: assigneeIds.length > 0 ? assigneeIds : undefined,
        clientName: clientName || undefined,
        clientPhone: clientPhone || undefined,
        clientObject: clientObject || undefined,
        scheduledAt: scheduledAt ? dayjs(scheduledAt).toISOString() : undefined,
        deadlineAt: deadlineAt ? dayjs(deadlineAt).toISOString() : undefined,
      }),
    onSuccess: (r) => nav(`/requests/${r.id}`),
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка'),
  });

  return (
    <Stack spacing={3}>
      <Typography variant="h4">{terminology.newRequestAction}</Typography>

      <Card>
        <CardContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Grid container spacing={2}>
            {/* --- Основное --- */}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary">Основная информация</Typography>
            </Grid>
            <Grid item xs={12}>
              <TextField label="Тема заявки" fullWidth value={title}
                onChange={(e) => setTitle(e.target.value)} required />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField select label="Тип заявки" fullWidth value={typeId}
                onChange={(e) => setTypeId(e.target.value)} required>
                {(types ?? []).map((t) => <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField select label="Приоритет" fullWidth value={priority}
                onChange={(e) => setPriority(e.target.value)}>
                <MenuItem value="LOW">Низкий</MenuItem>
                <MenuItem value="NORMAL">Обычный</MenuItem>
                <MenuItem value="HIGH">Высокий</MenuItem>
                <MenuItem value="CRITICAL">Критичный</MenuItem>
                <MenuItem value="EMERGENCY">Экстренный</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField select label="Назначить на бригаду / подразделение" fullWidth
                value={brigadeId} onChange={(e) => { setBrigadeId(e.target.value); setAssigneeIds([]); }}>
                <MenuItem value="">Не назначена</MenuItem>
                {(brigades ?? []).map((b) => (
                  <MenuItem key={b.id} value={b.id}>{b.name} ({b.code})</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Исполнители (можно несколько)</InputLabel>
                <Select multiple value={assigneeIds} input={<OutlinedInput label="Исполнители (можно несколько)" />}
                  renderValue={(sel) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {(sel as string[]).map((id) => {
                        const u = availableAssignees.find((u) => u.id === id);
                        return <Chip key={id} label={u?.fullName ?? id} size="small" />;
                      })}
                    </Box>
                  )}
                  onChange={(e) => setAssigneeIds(e.target.value as string[])}>
                  {availableAssignees.map((u) => (
                    <MenuItem key={u.id} value={u.id}>{u.fullName}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              {brigadeId && availableAssignees.length === 0 && (
                <Typography variant="caption" color="warning.main">
                  В этом подразделении нет сотрудников
                </Typography>
              )}
            </Grid>

            {/* --- Клиент --- */}
            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" color="text.secondary">Информация о клиенте</Typography>
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField label="ФИО клиента" fullWidth value={clientName}
                onChange={(e) => setClientName(e.target.value)} />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField label="Телефон клиента" fullWidth value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)} placeholder="+7 978 ..." />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField label="Объект" fullWidth value={clientObject}
                onChange={(e) => setClientObject(e.target.value)} placeholder="Жилой дом, офис, магистраль..." />
            </Grid>

            {/* --- Адрес и координаты --- */}
            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" color="text.secondary">Адрес и местоположение</Typography>
            </Grid>
            <Grid item xs={12}>
              <TextField label="Адрес" fullWidth value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="г. Симферополь, ул. Ленина, д. 12" />
            </Grid>
            <Grid item xs={6}>
              <TextField label="Долгота (lng)" fullWidth value={lng}
                onChange={(e) => setLng(e.target.value)} placeholder="34.1024" />
            </Grid>
            <Grid item xs={6}>
              <TextField label="Широта (lat)" fullWidth value={lat}
                onChange={(e) => setLat(e.target.value)} placeholder="44.9521" />
            </Grid>

            {/* --- Планирование --- */}
            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" color="text.secondary">Планирование выезда</Typography>
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField label="Дата и время выезда" fullWidth type="datetime-local"
                value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)}
                InputLabelProps={{ shrink: true }}
                helperText="Необязательно — можно назначить позже в карточке заявки" />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField label="Крайний срок" fullWidth type="datetime-local"
                value={deadlineAt} onChange={(e) => setDeadlineAt(e.target.value)}
                InputLabelProps={{ shrink: true }}
                helperText="Опционально" />
            </Grid>

            {/* --- Описание --- */}
            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" color="text.secondary">Описание</Typography>
            </Grid>
            <Grid item xs={12}>
              <TextField label="Подробное описание" fullWidth multiline rows={5}
                value={description} onChange={(e) => setDescription(e.target.value)} />
            </Grid>
          </Grid>

          <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
            <Button onClick={() => nav('/requests')}>Отмена</Button>
            <Button variant="contained"
              disabled={!title || !typeId || createMut.isPending}
              onClick={() => createMut.mutate()}>
              Создать заявку
            </Button>
          </Box>
        </CardContent>
      </Card>
    </Stack>
  );
}
