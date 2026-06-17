import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Box, Card, CardContent, Chip, IconButton, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { ChevronLeft, ChevronRight, Today } from '@mui/icons-material';
import dayjs, { Dayjs } from 'dayjs';
import 'dayjs/locale/ru';

import { requestsApi, type RequestSummary } from '@/api/requests';
import { brigadesApi } from '@/api/misc';
import { stateLabel, stateColor, priorityLabel } from '@/utils/stateLabels';

dayjs.locale('ru');

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function buildMonthGrid(month: Dayjs): Dayjs[] {
  const start = month.startOf('month').startOf('week');
  const end = month.endOf('month').endOf('week');
  const days: Dayjs[] = [];
  let d = start;
  while (d.isBefore(end) || d.isSame(end, 'day')) {
    days.push(d);
    d = d.add(1, 'day');
  }
  return days;
}

export default function CalendarPage() {
  const nav = useNavigate();
  const [cursor, setCursor] = useState(() => dayjs().startOf('month'));
  const [selectedDay, setSelectedDay] = useState<Dayjs>(() => dayjs().startOf('day'));
  const [brigadeId, setBrigadeId] = useState('');

  const rangeFrom = cursor.startOf('month').startOf('week');
  const rangeTo = cursor.endOf('month').endOf('week');

  const { data: brigades } = useQuery({ queryKey: ['brigades'], queryFn: () => brigadesApi.list() });

  const { data, isLoading } = useQuery({
    queryKey: ['calendar', rangeFrom.toISOString(), rangeTo.toISOString(), brigadeId],
    queryFn: () =>
      requestsApi.calendar({
        from: rangeFrom.toISOString(),
        to: rangeTo.toISOString(),
        brigadeId: brigadeId || undefined,
      }),
  });

  const byDay = useMemo(() => {
    const map = new Map<string, RequestSummary[]>();
    for (const item of data?.items ?? []) {
      if (!item.scheduledAt) continue;
      const key = dayjs(item.scheduledAt).format('YYYY-MM-DD');
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [data?.items]);

  const monthDays = useMemo(() => buildMonthGrid(cursor), [cursor]);
  const selectedKey = selectedDay.format('YYYY-MM-DD');
  const selectedItems = byDay.get(selectedKey) ?? [];

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={2} flexWrap="wrap">
        <Typography variant="h4">Календарь выездов</Typography>
        <Box sx={{ flex: 1 }} />
        <TextField select size="small" label="Подразделение" value={brigadeId}
          onChange={(e) => setBrigadeId(e.target.value)} sx={{ minWidth: 220 }}>
          <MenuItem value="">Все</MenuItem>
          {(brigades ?? []).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
        </TextField>
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <IconButton onClick={() => setCursor((c) => c.subtract(1, 'month'))} aria-label="Предыдущий месяц">
            <ChevronLeft />
          </IconButton>
          <IconButton onClick={() => {
            const now = dayjs();
            setCursor(now.startOf('month'));
            setSelectedDay(now.startOf('day'));
          }} aria-label="Сегодня">
            <Today />
          </IconButton>
          <IconButton onClick={() => setCursor((c) => c.add(1, 'month'))} aria-label="Следующий месяц">
            <ChevronRight />
          </IconButton>
        </Stack>
        <Typography variant="h6" sx={{ minWidth: 180, textTransform: 'capitalize' }}>
          {cursor.format('MMMM YYYY')}
        </Typography>
      </Stack>

      <Card>
        <CardContent>
          <Box sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: 0.5,
            mb: 0.5,
          }}>
            {WEEKDAYS.map((w) => (
              <Typography key={w} variant="caption" color="text.secondary" align="center" fontWeight={600}>
                {w}
              </Typography>
            ))}
          </Box>

          <Box sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: 0.5,
          }}>
            {monthDays.map((day) => {
              const key = day.format('YYYY-MM-DD');
              const events = byDay.get(key) ?? [];
              const inMonth = day.month() === cursor.month();
              const isToday = day.isSame(dayjs(), 'day');
              const isSelected = day.isSame(selectedDay, 'day');

              return (
                <Box
                  key={key}
                  onClick={() => setSelectedDay(day.startOf('day'))}
                  sx={{
                    minHeight: 96,
                    p: 0.75,
                    borderRadius: 1,
                    border: '1px solid',
                    borderColor: isSelected ? 'primary.main' : 'divider',
                    bgcolor: isSelected ? 'action.selected' : inMonth ? 'background.paper' : 'action.hover',
                    cursor: 'pointer',
                    opacity: inMonth ? 1 : 0.55,
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Typography variant="caption" fontWeight={isToday ? 700 : 400}
                    color={isToday ? 'primary.main' : 'text.secondary'}>
                    {day.format('D')}
                  </Typography>
                  <Stack spacing={0.25} sx={{ mt: 0.5 }}>
                    {events.slice(0, 3).map((ev) => (
                      <Box
                        key={ev.id}
                        onClick={(e) => { e.stopPropagation(); nav(`/requests/${ev.id}`); }}
                        sx={{
                          px: 0.5,
                          py: 0.25,
                          borderRadius: 0.5,
                          bgcolor: stateColor(ev.currentStateCode),
                          color: '#fff',
                          fontSize: 10,
                          lineHeight: 1.2,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          '&:hover': { filter: 'brightness(1.1)' },
                        }}
                        title={`${ev.number}: ${ev.title}`}
                      >
                        {dayjs(ev.scheduledAt).format('HH:mm')} {ev.number}
                      </Box>
                    ))}
                    {events.length > 3 && (
                      <Typography variant="caption" color="text.secondary">+{events.length - 3}</Typography>
                    )}
                  </Stack>
                </Box>
              );
            })}
          </Box>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            {selectedDay.format('D MMMM YYYY')} — выезды ({selectedItems.length})
          </Typography>
          {isLoading && <Typography color="text.secondary">Загрузка...</Typography>}
          {!isLoading && selectedItems.length === 0 && (
            <Typography color="text.secondary">На этот день выезды не запланированы.</Typography>
          )}
          <Stack spacing={1}>
            {selectedItems
              .sort((a, b) => dayjs(a.scheduledAt).valueOf() - dayjs(b.scheduledAt).valueOf())
              .map((ev) => (
                <Box
                  key={ev.id}
                  onClick={() => nav(`/requests/${ev.id}`)}
                  sx={{
                    p: 1.5,
                    borderRadius: 1,
                    border: '1px solid',
                    borderColor: 'divider',
                    cursor: 'pointer',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                    <Typography variant="subtitle2">{dayjs(ev.scheduledAt).format('HH:mm')}</Typography>
                    <Typography variant="subtitle1" fontWeight={600}>{ev.number}</Typography>
                    <Typography variant="body2" sx={{ flex: 1 }}>{ev.title}</Typography>
                    <Chip size="small" label={stateLabel(ev.currentStateCode)}
                      sx={{ bgcolor: stateColor(ev.currentStateCode), color: '#fff' }} />
                    <Chip size="small" label={priorityLabel(ev.priority)} variant="outlined" />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    {[ev.brigade?.name, ev.addressText, ev.geoZone?.name].filter(Boolean).join(' · ')}
                  </Typography>
                  {ev.deadlineAt && (
                    <Typography variant="caption" color="warning.main" display="block">
                      Крайний срок: {dayjs(ev.deadlineAt).format('DD.MM.YYYY HH:mm')}
                    </Typography>
                  )}
                </Box>
              ))}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
