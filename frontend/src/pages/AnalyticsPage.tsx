import { useState } from 'react';
import { Card, CardContent, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material';
import {
  Area, AreaChart, CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';

import { analyticsApi } from '@/api/misc';

const PRESETS: Array<{ label: string; days: number }> = [
  { label: '7 дней', days: 7 },
  { label: '30 дней', days: 30 },
  { label: '90 дней', days: 90 },
  { label: '365 дней', days: 365 },
];

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const from = dayjs().subtract(days, 'day').toISOString();
  const to = dayjs().toISOString();

  const { data: series } = useQuery({
    queryKey: ['analytics', 'series', from, to],
    queryFn: () => analyticsApi.timeSeries(from, to),
  });

  const { data: top } = useQuery({
    queryKey: ['analytics', 'top', days],
    queryFn: () => analyticsApi.topTypes(15),
  });

  const formatted = (series ?? []).map((r) => ({
    d: dayjs(r.d).format('DD.MM'), created: r.created, closed: r.closed,
  }));

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Typography variant="h4" sx={{ flex: 1 }}>Аналитика</Typography>
        <TextField select size="small" label="Период" value={days}
          onChange={(e) => setDays(Number(e.target.value))} sx={{ minWidth: 140 }}>
          {PRESETS.map((p) => <MenuItem key={p.days} value={p.days}>{p.label}</MenuItem>)}
        </TextField>
      </Stack>

      <Grid container spacing={2}>
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" mb={2}>Создано vs Закрыто</Typography>
              <div style={{ width: '100%', height: 360 }}>
                <ResponsiveContainer>
                  <AreaChart data={formatted}>
                    <defs>
                      <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.5} />
                        <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#16A34A" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="d" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="created" name="Создано" stroke="#0EA5E9" fill="url(#g1)" />
                    <Area type="monotone" dataKey="closed" name="Закрыто" stroke="#16A34A" fill="url(#g2)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" mb={2}>Топ типы заявок ({(top ?? []).length})</Typography>
              <Stack spacing={1}>
                {(top ?? []).map((t) => (
                  <Stack key={t.name} direction="row" alignItems="center" spacing={2}>
                    <Typography sx={{ minWidth: 200 }} variant="body2">{t.name}</Typography>
                    <div style={{ flex: 1, background: '#E2E8F0', height: 18, borderRadius: 9, overflow: 'hidden' }}>
                      <div style={{
                        width: `${Math.min(100, (t.count / ((top?.[0]?.count ?? 1))) * 100)}%`,
                        height: '100%',
                        background: t.color ?? '#1E3A8A',
                      }} />
                    </div>
                    <Typography variant="body2" sx={{ minWidth: 40, textAlign: 'right' }}>{t.count}</Typography>
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Stack>
  );
}
