import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardActionArea, CardContent, Chip, Container, Divider,
  Grid, LinearProgress, Stack, Typography,
} from '@mui/material';
import {
  CellTower, LocalFireDepartment, WaterDrop, Construction, Engineering,
  CheckCircle, ArrowForward,
} from '@mui/icons-material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { industryApi, type IndustryTemplate } from '@/api/industry';

const ICONS: Record<string, JSX.Element> = {
  cell_tower: <CellTower sx={{ fontSize: 40 }} />,
  local_fire_department: <LocalFireDepartment sx={{ fontSize: 40 }} />,
  water_drop: <WaterDrop sx={{ fontSize: 40 }} />,
  construction: <Construction sx={{ fontSize: 40 }} />,
  engineering: <Engineering sx={{ fontSize: 40 }} />,
};

export default function OnboardingPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: industries, isLoading } = useQuery({
    queryKey: ['industries'],
    queryFn: () => industryApi.list(),
    staleTime: 60_000,
  });

  const applyMut = useMutation({
    mutationFn: (code: string) => industryApi.apply(code),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['tenantConfig'] });
      await qc.invalidateQueries({ queryKey: ['requestTypes'] });
      nav('/dashboard', { replace: true });
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Не удалось применить шаблон'),
  });

  const selectedTemplate = useMemo(
    () => (industries ?? []).find((t) => t.code === selected) ?? null,
    [industries, selected],
  );

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', py: { xs: 4, md: 8 } }}>
      <Container maxWidth="lg">
        <Stack spacing={4}>
          <Stack spacing={1} alignItems="center" textAlign="center">
            <Typography variant="overline" color="text.secondary" letterSpacing={2}>
              Первый запуск платформы
            </Typography>
            <Typography variant="h3" fontWeight={700}>Выберите отрасль</Typography>
            <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 720 }}>
              Платформа адаптирует терминологию, поля заявок, статусы жизненного цикла,
              роли пользователей и цветовое оформление под выбранную сферу деятельности.
              Отрасль можно сменить позже в настройках.
            </Typography>
          </Stack>

          {isLoading && <LinearProgress />}

          {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}

          <Grid container spacing={2}>
            {(industries ?? []).map((tpl) => {
              const isSelected = selected === tpl.code;
              return (
                <Grid item xs={12} sm={6} md={4} key={tpl.code}>
                  <Card
                    variant={isSelected ? 'elevation' : 'outlined'}
                    elevation={isSelected ? 6 : 0}
                    sx={{
                      height: '100%',
                      borderColor: isSelected ? tpl.accentColor : undefined,
                      borderWidth: isSelected ? 2 : 1,
                      borderStyle: 'solid',
                      transition: 'all 0.2s',
                    }}
                  >
                    <CardActionArea onClick={() => setSelected(tpl.code)} sx={{ height: '100%', p: 1 }}>
                      <CardContent>
                        <Stack direction="row" spacing={2} alignItems="flex-start">
                          <Box sx={{
                            width: 56, height: 56, borderRadius: 2,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            bgcolor: tpl.accentColor + '22',
                            color: tpl.accentColor,
                            flexShrink: 0,
                          }}>
                            {ICONS[tpl.icon] ?? <Engineering sx={{ fontSize: 40 }} />}
                          </Box>
                          <Box sx={{ flex: 1 }}>
                            <Stack direction="row" alignItems="center" spacing={1}>
                              <Typography variant="h6">{tpl.name}</Typography>
                              {isSelected && (
                                <CheckCircle sx={{ color: tpl.accentColor, fontSize: 20 }} />
                              )}
                            </Stack>
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                              {tpl.description}
                            </Typography>
                          </Box>
                        </Stack>

                        <Divider sx={{ my: 1.5 }} />

                        <Typography variant="caption" color="text.secondary">
                          Терминология: <b>{tpl.terminology.request.singular}</b> · {tpl.terminology.field}
                        </Typography>

                        <Stack direction="row" spacing={0.5} flexWrap="wrap" sx={{ mt: 1 }}>
                          {tpl.workflowStates.slice(0, 4).map((s) => (
                            <Chip key={s.code} label={s.name} size="small"
                              sx={{ bgcolor: s.color, color: '#fff', fontSize: 11 }} />
                          ))}
                          {tpl.workflowStates.length > 4 && (
                            <Chip label={`+${tpl.workflowStates.length - 4}`} size="small" variant="outlined" />
                          )}
                        </Stack>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Grid>
              );
            })}
          </Grid>

          {selectedTemplate && (
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" sx={{ color: selectedTemplate.accentColor, mb: 1 }}>
                  Что будет применено: «{selectedTemplate.name}»
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {selectedTemplate.longDescription}
                </Typography>

                <Grid container spacing={2}>
                  <Grid item xs={12} md={4}>
                    <Typography variant="subtitle2" gutterBottom>Роли</Typography>
                    <Stack spacing={0.5}>
                      {selectedTemplate.suggestedRoles.map((r) => (
                        <Typography key={r.code} variant="body2">
                          • <b>{r.name}</b> — {r.description}
                        </Typography>
                      ))}
                    </Stack>
                  </Grid>

                  <Grid item xs={12} md={4}>
                    <Typography variant="subtitle2" gutterBottom>Типы заявок</Typography>
                    <Stack spacing={0.5}>
                      {selectedTemplate.requestTypes.map((t) => (
                        <Stack key={t.code} direction="row" alignItems="center" spacing={1}>
                          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: t.color }} />
                          <Typography variant="body2">{t.name}</Typography>
                        </Stack>
                      ))}
                    </Stack>
                  </Grid>

                  <Grid item xs={12} md={4}>
                    <Typography variant="subtitle2" gutterBottom>Поля заявок</Typography>
                    <Stack spacing={0.5}>
                      {selectedTemplate.customFields.map((f) => (
                        <Typography key={f.code} variant="body2">
                          • {f.label} {f.isRequired && <Chip label="обяз." size="small" sx={{ height: 16, fontSize: 10 }} />}
                        </Typography>
                      ))}
                      {selectedTemplate.customFields.length === 0 && (
                        <Typography variant="body2" color="text.secondary">Нет дополнительных полей</Typography>
                      )}
                    </Stack>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          )}

          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Выбор отрасли можно изменить в любой момент в разделе «Настройки»
            </Typography>
            <Button
              variant="contained"
              size="large"
              endIcon={<ArrowForward />}
              disabled={!selected || applyMut.isPending}
              onClick={() => selected && applyMut.mutate(selected)}
              sx={{
                bgcolor: selectedTemplate?.accentColor,
                '&:hover': { bgcolor: selectedTemplate ? selectedTemplate.accentColor : undefined, opacity: 0.9 },
                minWidth: 200,
              }}
            >
              {applyMut.isPending ? 'Применение...' : 'Продолжить'}
            </Button>
          </Stack>
        </Stack>
      </Container>
    </Box>
  );
}
