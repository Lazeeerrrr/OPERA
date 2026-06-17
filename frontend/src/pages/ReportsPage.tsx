import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Grid, MenuItem, Stack,
  TextField, Typography,
} from '@mui/material';
import { Download } from '@mui/icons-material';
import dayjs from 'dayjs';
import { reportsApi } from '@/api/misc';

const QUICK_RANGES = [
  { id: 'today',   label: 'Сегодня',     from: () => dayjs().startOf('day'),                to: () => dayjs() },
  { id: 'week',    label: '7 дней',      from: () => dayjs().subtract(7, 'day'),            to: () => dayjs() },
  { id: 'month',   label: '30 дней',     from: () => dayjs().subtract(30, 'day'),           to: () => dayjs() },
  { id: 'quarter', label: '90 дней',     from: () => dayjs().subtract(90, 'day'),           to: () => dayjs() },
  { id: 'year',    label: 'Год',         from: () => dayjs().subtract(365, 'day'),          to: () => dayjs() },
];

export default function ReportsPage() {
  const [type, setType] = useState<'requests' | 'sla' | 'brigades'>('requests');
  const [format, setFormat] = useState<'PDF' | 'XLSX' | 'CSV' | 'JSON'>('XLSX');
  const [from, setFrom] = useState(dayjs().subtract(30, 'day').format('YYYY-MM-DD'));
  const [to, setTo] = useState(dayjs().format('YYYY-MM-DD'));
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setRange = (id: string) => {
    const r = QUICK_RANGES.find((x) => x.id === id);
    if (!r) return;
    setFrom(r.from().format('YYYY-MM-DD'));
    setTo(r.to().format('YYYY-MM-DD'));
  };

  const generate = async () => {
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const { blob, filename } = await reportsApi.downloadBlob({ type, format, from, to });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSuccess(`Отчёт «${filename}» (${(blob.size / 1024).toFixed(1)} КБ) сохранён в папку «Загрузки».`);
    } catch (e: any) {
      // blob-ошибки: попробуем прочесть JSON-ошибку
      if (e?.response?.data instanceof Blob) {
        try {
          const text = await (e.response.data as Blob).text();
          const j = JSON.parse(text);
          setError(j?.error?.message ?? j?.message ?? 'Ошибка генерации отчёта');
        } catch {
          setError('Ошибка генерации отчёта');
        }
      } else {
        setError(e?.response?.data?.error?.message ?? e?.message ?? 'Ошибка генерации отчёта');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack spacing={3}>
      <Typography variant="h4">Отчёты</Typography>

      <Card>
        <CardContent>
          {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
          {success && <Alert severity="success" sx={{ mb: 2 }} icon={<Download />} onClose={() => setSuccess(null)}>{success}</Alert>}

          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>
              <TextField select fullWidth label="Тип отчёта" value={type}
                onChange={(e) => setType(e.target.value as never)}>
                <MenuItem value="requests">Заявки (по всем полям)</MenuItem>
                <MenuItem value="sla">SLA-нарушения</MenuItem>
                <MenuItem value="brigades">Загрузка подразделений</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField select fullWidth label="Формат" value={format}
                onChange={(e) => setFormat(e.target.value as never)}>
                <MenuItem value="XLSX">Excel (XLSX) — рекомендую</MenuItem>
                <MenuItem value="PDF">PDF</MenuItem>
                <MenuItem value="CSV">CSV</MenuItem>
                <MenuItem value="JSON">JSON</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={6} md={2}>
              <TextField type="date" fullWidth label="С" value={from}
                onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={6} md={2}>
              <TextField type="date" fullWidth label="По" value={to}
                onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
          </Grid>

          <Stack direction="row" spacing={1} mt={2} flexWrap="wrap">
            <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center', mr: 1 }}>
              Быстрый выбор:
            </Typography>
            {QUICK_RANGES.map((r) => (
              <Chip key={r.id} label={r.label} onClick={() => setRange(r.id)} size="small" variant="outlined" />
            ))}
          </Stack>

          <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end' }}>
            <Button variant="contained" disabled={loading} onClick={generate}
              startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <Download />}>
              {loading ? 'Генерация...' : 'Сгенерировать и скачать'}
            </Button>
          </Box>
        </CardContent>
      </Card>

      <Card variant="outlined">
        <CardContent>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>Описания отчётов</Typography>
          <Typography variant="body2" sx={{ mb: 0.5 }}><b>Заявки</b> — все заявки за период: номер, тип, приоритет, состояние, подразделение, зона, даты.</Typography>
          <Typography variant="body2" sx={{ mb: 0.5 }}><b>SLA-нарушения</b> — дедлайны реакции и закрытия, факт нарушения по каждой заявке.</Typography>
          <Typography variant="body2"><b>Загрузка подразделений</b> — назначенные/завершённые/отменённые наряды по бригадам.</Typography>
        </CardContent>
      </Card>
    </Stack>
  );
}
