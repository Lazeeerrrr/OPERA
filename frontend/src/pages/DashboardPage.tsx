import { Box, Card, CardContent, Grid, LinearProgress, Stack, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import {
  Area, AreaChart, Bar, BarChart, Cell, CartesianGrid, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  WarningAmber, AssignmentTurnedIn, AccessTime, EventNote,
  Timer, Groups, CheckCircle, HourglassBottom,
} from '@mui/icons-material';
import dayjs from 'dayjs';

import { analyticsApi } from '@/api/misc';
import { stateLabel, priorityLabel } from '@/utils/stateLabels';

const PRIORITY_COLORS: Record<string, string> = {
  EMERGENCY: '#B91C1C', CRITICAL: '#DC2626', HIGH: '#F59E0B',
  NORMAL: '#0EA5E9', LOW: '#64748B',
};

const STATE_COLORS = ['#1E3A8A', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#A78BFA', '#EC4899', '#14B8A6', '#94A3B8'];

export default function DashboardPage() {
  const { data: kpi } = useQuery({ queryKey: ['analytics', 'dashboard'], queryFn: () => analyticsApi.dashboard() });
  const { data: summary } = useQuery({ queryKey: ['analytics', 'kpi'], queryFn: () => analyticsApi.kpiSummary() });
  const { data: topTypes } = useQuery({ queryKey: ['analytics', 'top'], queryFn: () => analyticsApi.topTypes(10) });
  const { data: brigades } = useQuery({ queryKey: ['analytics', 'brigades'], queryFn: () => analyticsApi.brigadeUtilization() });

  const from = dayjs().subtract(30, 'day').toISOString();
  const to = dayjs().toISOString();
  const { data: series } = useQuery({
    queryKey: ['analytics', 'series', from, to],
    queryFn: () => analyticsApi.timeSeries(from, to),
  });

  return (
    <Stack spacing={3}>
      <Typography variant="h4">Дашборд</Typography>

      {/* === Первый ряд: основные KPI === */}
      <Grid container spacing={2}>
        <Kpi icon={<EventNote />} label="Заявок сегодня" value={kpi?.todayCreated ?? '—'} color="#0EA5E9" />
        <Kpi icon={<HourglassBottom />} label="Открытых" value={kpi?.openCount ?? '—'} color="#1E3A8A" />
        <Kpi icon={<CheckCircle />} label="Закрыто за неделю" value={kpi?.weekClosed ?? '—'} color="#16A34A" />
        <Kpi icon={<WarningAmber />} label="Просрочено SLA" value={kpi?.slaBreaches ?? '—'} color="#DC2626" />
      </Grid>

      {/* === Второй ряд: KPI операционные === */}
      <Grid container spacing={2}>
        <Kpi icon={<AssignmentTurnedIn />} label="Всего заявок" value={kpi?.total ?? '—'} color="#475569" />
        <Kpi icon={<Timer />} label="Среднее время реакции"
          value={summary?.avgResponseMin != null ? `${summary.avgResponseMin} мин` : '—'} color="#F59E0B" />
        <Kpi icon={<AccessTime />} label="Среднее время решения"
          value={summary?.avgResolveMin != null ? `${summary.avgResolveMin} мин` : '—'} color="#A78BFA" />
        <Kpi icon={<Groups />} label="Активных бригад" value={(brigades ?? []).filter((b) => b.active > 0).length || (brigades ?? []).length} color="#10B981" />
      </Grid>

      {/* === SLA bar === */}
      <Card>
        <CardContent>
          <Stack direction="row" alignItems="center" spacing={2}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="overline" color="text.secondary">Соблюдение SLA (% выполненных в срок)</Typography>
              <LinearProgress variant="determinate" value={summary?.slaCompliancePercent ?? 100}
                color={(summary?.slaCompliancePercent ?? 100) > 90 ? 'success' : (summary?.slaCompliancePercent ?? 0) > 70 ? 'warning' : 'error'}
                sx={{ height: 12, borderRadius: 6, mt: 1 }} />
            </Box>
            <Typography variant="h4" sx={{ fontWeight: 700, minWidth: 80, textAlign: 'right' }}>
              {summary?.slaCompliancePercent ?? '—'}%
            </Typography>
          </Stack>
          <Stack direction="row" spacing={3} mt={1}>
            <Typography variant="caption" color="text.secondary">
              Нарушений по реакции: <b>{summary?.slaResponseBreached ?? 0}</b>
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Нарушений по решению: <b>{summary?.slaResolveBreached ?? 0}</b>
            </Typography>
          </Stack>
        </CardContent>
      </Card>

      {/* === Графики === */}
      <Grid container spacing={2}>
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" mb={1}>Динамика заявок (30 дней)</Typography>
              <Typography variant="caption" color="text.secondary">синяя — создано, зелёная — закрыто</Typography>
              <Box sx={{ height: 280, mt: 1 }}>
                <ResponsiveContainer>
                  <AreaChart data={(series ?? []).map((r) => ({ d: dayjs(r.d).format('DD.MM'), created: r.created, closed: r.closed }))}>
                    <defs>
                      <linearGradient id="c1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.6} />
                        <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="c2" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#16A34A" stopOpacity={0.5} />
                        <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="d" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="created" name="Создано" stroke="#0EA5E9" fill="url(#c1)" />
                    <Area type="monotone" dataKey="closed" name="Закрыто" stroke="#16A34A" fill="url(#c2)" />
                  </AreaChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" mb={2}>По приоритетам</Typography>
              <Box sx={{ height: 280 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={(kpi?.byPriority ?? []).map(p => ({ ...p, priority: priorityLabel(p.priority) }))}
                      dataKey="count"
                      nameKey="priority"
                      cx="50%" cy="50%"
                      outerRadius={90}
                      label
                    >
                      {(kpi?.byPriority ?? []).map((d) => (
                        <Cell key={d.priority} fill={PRIORITY_COLORS[d.priority] ?? '#94A3B8'} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" mb={2}>Заявки по состояниям</Typography>
              <Box sx={{ height: 280 }}>
                <ResponsiveContainer>
                  <BarChart data={(kpi?.byState ?? []).map(s => ({ ...s, state: stateLabel(s.state) }))}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="state" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count">
                      {(kpi?.byState ?? []).map((_, i) => (
                        <Cell key={i} fill={STATE_COLORS[i % STATE_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" mb={2}>Топ типы заявок</Typography>
              <Box sx={{ height: 280 }}>
                <ResponsiveContainer>
                  <BarChart layout="vertical" data={topTypes ?? []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={150} />
                    <Tooltip />
                    <Bar dataKey="count">
                      {(topTypes ?? []).map((t, i) => (
                        <Cell key={i} fill={t.color ?? STATE_COLORS[i % STATE_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" mb={2}>Загрузка бригад</Typography>
              <Box sx={{ height: 280 }}>
                <ResponsiveContainer>
                  <BarChart data={brigades ?? []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="code" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="active" name="В работе" fill="#F59E0B" />
                    <Bar dataKey="completed" name="Завершено" fill="#10B981" />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Stack>
  );
}

function Kpi({ icon, label, value, color }: { icon: JSX.Element; label: string; value: number | string; color: string }) {
  return (
    <Grid item xs={12} sm={6} md={3}>
      <Card>
        <CardContent>
          <Stack direction="row" spacing={2} alignItems="center">
            <Box
              sx={{
                width: 48, height: 48, borderRadius: 1.5,
                bgcolor: color + '22', color,
                display: 'grid', placeItems: 'center',
              }}
            >
              {icon}
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">{label}</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{value}</Typography>
            </Box>
          </Stack>
        </CardContent>
      </Card>
    </Grid>
  );
}
