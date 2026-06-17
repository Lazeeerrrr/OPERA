import { useCallback, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, IconButton, InputAdornment, List, ListItem, ListItemText, MenuItem,
  Snackbar, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import { Add, ContentCopy, Delete, MyLocation, Search, Visibility, VisibilityOff } from '@mui/icons-material';
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Marker, Popup, Polygon, useMapEvents } from 'react-leaflet';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import L from 'leaflet';

import { geozonesApi, brigadesApi, type GeoZoneItem, type BrigadeItem } from '@/api/misc';
import { requestsApi, type RequestSummary } from '@/api/requests';
import { stateLabel, stateColor } from '@/utils/stateLabels';

function nameToCode(name: string): string {
  return name
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[а-яё]/gi, (c) => {
      const map: Record<string, string> = {
        а:'A',б:'B',в:'V',г:'G',д:'D',е:'E',ё:'E',ж:'ZH',з:'Z',и:'I',й:'Y',к:'K',
        л:'L',м:'M',н:'N',о:'O',п:'P',р:'R',с:'S',т:'T',у:'U',ф:'F',х:'H',ц:'TS',
        ч:'CH',ш:'SH',щ:'SCH',ъ:'',ы:'Y',ь:'',э:'E',ю:'YU',я:'YA',
      };
      return map[c.toLowerCase()] ?? c;
    })
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
}

L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// ClickDrawer component
function ClickDrawer({ points, setPoints, active, onMapClick }: {
  points: [number, number][];
  setPoints: (p: [number, number][]) => void;
  active: boolean;
  onMapClick?: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click: (e) => {
      if (active) {
        setPoints([...points, [e.latlng.lat, e.latlng.lng]]);
      } else if (onMapClick) {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  if (points.length < 2) return null;
  return <Polygon positions={points} pathOptions={{ color: '#EC4899', weight: 2, fillOpacity: 0.15 }} />;
}

export default function MapPage() {
  const qc = useQueryClient();
  const [showZones, setShowZones] = useState(true);
  const [showRequests, setShowRequests] = useState(true);

  // Drawing mode
  const [drawing, setDrawing] = useState(false);
  const [drawPoints, setDrawPoints] = useState<[number, number][]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', color: '#1E3A8A', brigadeId: '' });
  const [error, setError] = useState<string | null>(null);

  // Click-to-copy
  const [clickedCoords, setClickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);

  const { data: zones } = useQuery({ queryKey: ['geozones'], queryFn: () => geozonesApi.list() });
  const { data: brigades } = useQuery({ queryKey: ['brigades'], queryFn: () => brigadesApi.list() });
  const { data: reqs } = useQuery({
    queryKey: ['requests', 'mapOpen'],
    queryFn: () => requestsApi.list({ take: 500 }),
    select: (d) => d.items.filter(
      (r) => r.currentStateCode !== 'CLOSED' && r.currentStateCode !== 'CANCELLED'
    ),
  });

  const createZoneMut = useMutation({
    mutationFn: () => {
      if (drawPoints.length < 3) throw new Error('Нужно минимум 3 точки');
      const coords = [...drawPoints.map(([lat, lng]) => [lng, lat]), [drawPoints[0][1], drawPoints[0][0]]];
      return geozonesApi.create({
        code: form.code, name: form.name, color: form.color,
        geojson: { type: 'Polygon', coordinates: [coords] },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['geozones'] });
      setCreateOpen(false); setDrawing(false); setDrawPoints([]); setError(null);
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? e?.message ?? 'Ошибка'),
  });

  const deleteZoneMut = useMutation({
    mutationFn: (id: string) => geozonesApi.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['geozones'] }),
  });

  const handleMapClick = useCallback((lat: number, lng: number) => {
    setClickedCoords({ lat, lng });
  }, []);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setSnackMsg('Скопировано в буфер обмена');
  };

  const doSearch = async () => {
    if (!searchQuery.trim()) return;
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=5&accept-language=ru`
      );
      const data = await r.json();
      setSearchResults(data);
    } catch {
      setSearchResults([]);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
        <Typography variant="h4" sx={{ flex: 1 }}>Карта</Typography>
        <Tooltip title={showZones ? 'Скрыть зоны' : 'Показать зоны'}>
          <IconButton onClick={() => setShowZones(!showZones)}>
            {showZones ? <Visibility /> : <VisibilityOff />}
          </IconButton>
        </Tooltip>
        {!drawing ? (
          <Button variant="contained" size="small" onClick={() => { setDrawPoints([]); setDrawing(true); }}>
            Нарисовать зону
          </Button>
        ) : (
          <>
            <Chip label={`Точек: ${drawPoints.length}`} color="secondary" />
            {drawPoints.length > 0 && (
              <Button size="small" onClick={() => setDrawPoints(drawPoints.slice(0, -1))}>Отменить точку</Button>
            )}
            <Button variant="contained" size="small" color="success" disabled={drawPoints.length < 3}
              onClick={() => { setForm({ code: '', name: '', color: '#1E3A8A', brigadeId: '' }); setError(null); setCreateOpen(true); }}>
              Завершить
            </Button>
            <Button size="small" color="error" onClick={() => { setDrawing(false); setDrawPoints([]); }}>Отмена</Button>
          </>
        )}
      </Stack>

      {drawing && (
        <Alert severity="info">Кликайте по карте, чтобы расставить вершины полигона. Минимум 3 точки.</Alert>
      )}

      {/* Поиск */}
      <Stack direction="row" spacing={1} alignItems="flex-start">
        <TextField size="small" placeholder="Поиск адреса..." value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') doSearch(); }}
          InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }}
          sx={{ minWidth: 350 }} />
        <Button variant="outlined" size="small" onClick={doSearch}>Найти</Button>
        {searchResults.length > 0 && (
          <Card sx={{ position: 'absolute', zIndex: 1000, mt: 5, maxHeight: 300, overflow: 'auto', width: 400 }}>
            <List dense>
              {searchResults.map((r, i) => (
                <ListItem key={i} component="div" sx={{ cursor: 'pointer' }}
                  onClick={() => {
                    setClickedCoords({ lat: parseFloat(r.lat), lng: parseFloat(r.lon) });
                    setSearchResults([]);
                    setSearchQuery(r.display_name);
                  }}>
                  <ListItemText primary={r.display_name}
                    secondary={`${parseFloat(r.lat).toFixed(5)}, ${parseFloat(r.lon).toFixed(5)}`} />
                </ListItem>
              ))}
            </List>
          </Card>
        )}
      </Stack>

      {/* Координаты при клике */}
      {clickedCoords && !drawing && (
        <Alert severity="info" onClose={() => setClickedCoords(null)}
          action={
            <Stack direction="row" spacing={0.5}>
              <Tooltip title="Копировать координаты">
                <IconButton size="small" onClick={() => copyToClipboard(`${clickedCoords.lat.toFixed(6)}, ${clickedCoords.lng.toFixed(6)}`)}>
                  <ContentCopy fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Копировать для заявки (lng, lat)">
                <IconButton size="small" onClick={() => copyToClipboard(`lng: ${clickedCoords.lng.toFixed(6)}, lat: ${clickedCoords.lat.toFixed(6)}`)}>
                  <MyLocation fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
          }>
          <Typography variant="body2">
            <b>Широта:</b> {clickedCoords.lat.toFixed(6)} &nbsp; <b>Долгота:</b> {clickedCoords.lng.toFixed(6)}
          </Typography>
        </Alert>
      )}

      <Stack direction="row" spacing={2}>
        <Card sx={{ flex: 1, height: 'calc(100vh - 260px)' }}>
          <MapContainer
            center={clickedCoords ? [clickedCoords.lat, clickedCoords.lng] : [44.95, 34.1]}
            zoom={11}
            style={{ height: '100%', width: '100%', cursor: drawing ? 'crosshair' : undefined }}
          >
            <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

            <ClickDrawer points={drawPoints} setPoints={setDrawPoints} active={drawing} onMapClick={handleMapClick} />

            {/* Геозоны */}
            {showZones && (zones ?? []).map((z) => (
              <GeoJSON key={z.id} data={z.geojson as never}
                style={{ color: z.color ?? '#1E3A8A', weight: 2, fillOpacity: 0.12 }}>
                <Popup>
                  <strong>{z.name}</strong> ({z.code})<br />
                  {(() => { const b = (brigades ?? []).find((b) => b.homeZoneId === z.id); return b ? <>Подразделение: {b.name}</> : 'Не привязана'; })()}
                </Popup>
              </GeoJSON>
            ))}

            {/* Открытые заявки */}
            {showRequests && (reqs ?? []).map((r) => {
              const loc = (r as any).location?.coordinates;
              if (!loc) return null;
              const brigade = r.brigade;
              const assignees = (r as any).assignees as Array<{ user: { fullName: string } }> | undefined;
              const members = (brigade as any)?.members as Array<{ user: { fullName: string }; role: string }> | undefined;
              const isOnSite = ['ON_SITE', 'IN_PROGRESS', 'WAITING_CLIENT', 'DONE_BY_FIELD'].includes(r.currentStateCode);

              return (
                <CircleMarker key={r.id} center={[loc[1], loc[0]]}
                  radius={isOnSite ? 10 : 7}
                  pathOptions={{
                    color: stateColor(r.currentStateCode),
                    fillColor: stateColor(r.currentStateCode),
                    fillOpacity: 0.8,
                    weight: isOnSite ? 3 : 1,
                  }}>
                  <Popup>
                    <strong>{r.number}</strong><br />
                    {r.title}<br />
                    <span style={{ color: stateColor(r.currentStateCode), fontWeight: 600 }}>
                      {stateLabel(r.currentStateCode)}
                    </span><br />
                    {brigade && <>Подразделение: {brigade.name}<br /></>}
                    {isOnSite && assignees && assignees.length > 0 && (
                      <>
                        <b>Сотрудники на объекте:</b><br />
                        {assignees.map((a, i) => (
                          <span key={i}>&bull; {a.user.fullName}<br /></span>
                        ))}
                      </>
                    )}
                    {isOnSite && (!assignees || assignees.length === 0) && members && members.length > 0 && (
                      <>
                        <b>Сотрудники на объекте:</b><br />
                        {members.map((m) => (
                          <span key={m.user.fullName}>&bull; {m.user.fullName} ({m.role})<br /></span>
                        ))}
                      </>
                    )}
                  </Popup>
                </CircleMarker>
              );
            })}

            {/* Маркер поиска / клика */}
            {clickedCoords && !drawing && (
              <Marker position={[clickedCoords.lat, clickedCoords.lng]}>
                <Popup>{clickedCoords.lat.toFixed(6)}, {clickedCoords.lng.toFixed(6)}</Popup>
              </Marker>
            )}
          </MapContainer>
        </Card>

        <Card sx={{ width: 280, maxHeight: 'calc(100vh - 260px)', overflow: 'auto' }}>
          <Box sx={{ p: 2 }}>
            <Typography variant="subtitle2">Геозоны ({(zones ?? []).length})</Typography>
          </Box>
          <List dense>
            {(zones ?? []).map((z) => {
              const b = (brigades ?? []).find((b) => b.homeZoneId === z.id);
              return (
                <ListItem key={z.id} secondaryAction={
                  <Tooltip title="Удалить"><IconButton size="small" edge="end" color="error"
                    onClick={() => { if (window.confirm(`Удалить "${z.name}"?`)) deleteZoneMut.mutate(z.id); }}>
                    <Delete fontSize="small" /></IconButton></Tooltip>
                }>
                  <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: z.color ?? '#1E3A8A', mr: 1, flexShrink: 0 }} />
                  <ListItemText primary={z.name} secondary={b ? `→ ${b.name}` : z.code} />
                </ListItem>
              );
            })}
          </List>
        </Card>
      </Stack>

      {/* Create zone dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Создать зону ответственности</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          {error && <Alert severity="error">{error}</Alert>}
          <Alert severity="info">Полигон: {drawPoints.length} вершин</Alert>
          <TextField label="Название зоны" required value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value, code: nameToCode(e.target.value) })}
            placeholder="Южный район"
            helperText={form.name ? `Код: ${form.code}` : 'Код сгенерируется из названия'} />
          <TextField label="Цвет" type="color" value={form.color}
            onChange={(e) => setForm({ ...form, color: e.target.value })} sx={{ width: 120 }} />
          <TextField select label="Привязать к подразделению" value={form.brigadeId}
            onChange={(e) => setForm({ ...form, brigadeId: e.target.value })}>
            <MenuItem value="">Не привязывать</MenuItem>
            {(brigades ?? []).map((b) => <MenuItem key={b.id} value={b.id}>{b.name} ({b.code})</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Отмена</Button>
          <Button variant="contained" disabled={createZoneMut.isPending || !form.code || !form.name}
            onClick={() => createZoneMut.mutate()}>Создать</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!snackMsg} autoHideDuration={2000} onClose={() => setSnackMsg(null)}
        message={snackMsg} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </Stack>
  );
}
