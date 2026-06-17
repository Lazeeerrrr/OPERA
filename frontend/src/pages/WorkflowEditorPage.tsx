import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Background, Controls, MarkerType, MiniMap, ReactFlow, ReactFlowProvider,
  type Edge, type Node, addEdge, useEdgesState, useNodesState,
  type Connection, type OnConnect,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, Divider, Grid, IconButton, MenuItem, Stack, TextField, Tooltip, Typography,
  FormControlLabel, Checkbox,
} from '@mui/material';
import { Add, Delete, Info, Save } from '@mui/icons-material';

import { workflowsApi, analyticsApi } from '@/api/misc';
import { eventLabel } from '@/utils/stateLabels';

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

interface WState { id: string; code: string; name: string; color: string | null; isFinal: boolean }
interface WTransition { id: string; eventCode: string; fromStateId?: string; toStateId?: string; fromState?: { code: string } | null; toState?: { code: string } | null }
interface Workflow { id: string; code: string; name: string; version: number; initialStateCode: string; states: WState[]; transitions: WTransition[] }

interface StateData { code: string; name: string; color: string; isFinal: boolean }
interface TransData { from: string; to: string; event: string }

function WorkflowEditorInner() {
  const qc = useQueryClient();
  const { data: raw, isLoading } = useQuery({
    queryKey: ['workflows'],
    queryFn: () => workflowsApi.list() as Promise<Workflow[] | Workflow>,
  });
  const workflows: Workflow[] = Array.isArray(raw) ? raw : raw ? [raw] : [];

  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => { if (!selectedId && workflows.length) setSelectedId(workflows[0].id); }, [workflows, selectedId]);
  const wf = useMemo(() => workflows.find((w) => w.id === selectedId), [workflows, selectedId]);

  const { data: stateCounts } = useQuery({
    queryKey: ['workflow-counts', selectedId],
    queryFn: () => selectedId ? analyticsApi.workflowCounts(selectedId) : Promise.resolve([]),
    enabled: !!selectedId,
  });
  const countMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of stateCounts ?? []) m.set(r.currentStateCode, r._count?._all ?? 0);
    return m;
  }, [stateCounts]);

  // --- ReactFlow controlled state (positions stored per-session) ---
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  // --- Source-of-truth model (synced with backend) ---
  const [states, setStates] = useState<StateData[]>([]);
  const [transitions, setTransitions] = useState<TransData[]>([]);
  const [initialStateCode, setInitialStateCode] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // --- Modal state ---
  const [addStateOpen, setAddStateOpen] = useState(false);
  const [addTransOpen, setAddTransOpen] = useState(false);
  const [editingState, setEditingState] = useState<StateData | null>(null);
  const [newState, setNewState] = useState<StateData>({ code: '', name: '', color: '#3B82F6', isFinal: false });
  const [newTrans, setNewTrans] = useState<TransData>({ from: '', to: '', event: '' });

  // === Sync from backend when workflow loads ===
  useEffect(() => {
    if (!wf) return;
    const newStates = wf.states.map((s) => ({
      code: s.code, name: s.name, color: s.color ?? '#3B82F6', isFinal: s.isFinal,
    }));
    setStates(newStates);
    setInitialStateCode(wf.initialStateCode);

    const stateById = new Map(wf.states.map((s) => [s.id, s.code]));
    const newTrans = wf.transitions.map((t) => ({
      from: t.fromState?.code ?? stateById.get(t.fromStateId ?? '') ?? '',
      to: t.toState?.code ?? stateById.get(t.toStateId ?? '') ?? '',
      event: t.eventCode,
    }));
    setTransitions(newTrans);
    setDirty(false);

    // Initial graph layout
    setNodes(newStates.map((s, i) => buildNode(s, { x: (i % 4) * 240 + 40, y: Math.floor(i / 4) * 160 + 40 }, countMap.get(s.code) ?? 0)));
    setEdges(newTrans.map((t, i) => buildEdge(t, i)).filter((e): e is Edge => e !== null));
  }, [wf, setNodes, setEdges]);

  // === Update node labels when counts change ===
  useEffect(() => {
    setNodes((curr) => curr.map((n) => {
      const s = states.find((x) => x.code === n.id);
      if (!s) return n;
      const cnt = countMap.get(s.code) ?? 0;
      return { ...n, data: { ...n.data, label: cnt ? `${s.name} · ${cnt}` : s.name } };
    }));
  }, [countMap, states, setNodes]);

  // === Helpers to build node/edge ===
  function buildNode(s: StateData, pos: { x: number; y: number }, cnt: number): Node {
    return {
      id: s.code, type: 'default', position: pos,
      data: { label: cnt ? `${s.name} · ${cnt}` : s.name },
      style: {
        background: s.color, color: '#fff',
        border: s.isFinal ? '3px solid #16A34A' : '1px solid #0F172A',
        borderRadius: 12, padding: 12, width: 200, fontWeight: 600, fontSize: 13, textAlign: 'center' as const,
        cursor: 'grab',
      },
    };
  }

  function buildEdge(t: TransData, i: number): Edge | null {
    if (!t.from || !t.to) return null;
    const isSelfLoop = t.from === t.to;
    const isCancel = t.event === 'CANCEL' || t.to === 'CANCELLED';
    const isClose = t.to === 'CLOSED' || t.event === 'APPROVE_CLOSE';
    const color = isCancel ? '#EF4444' : isClose ? '#16A34A' : '#475569';
    return {
      id: `e-${t.from}-${t.event}-${t.to}-${i}`,
      source: t.from,
      target: t.to,
      label: t.event,
      type: isSelfLoop ? 'default' : 'smoothstep',
      animated: !isCancel && !isClose,
      style: { stroke: color, strokeWidth: 2 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color,
        width: 22,
        height: 22,
      },
      labelStyle: { fontSize: 11, fontWeight: 700, fill: color },
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 6,
      labelBgStyle: { fill: '#FFFFFF', fillOpacity: 0.95, stroke: color, strokeWidth: 1 },
    };
  }

  // === Add state ===
  const addStateNow = (s: StateData): boolean => {
    if (states.some((x) => x.code === s.code)) {
      setSaveError(`Состояние с кодом "${s.code}" уже существует`);
      return false;
    }
    const idx = states.length;
    setStates((prev) => [...prev, s]);
    setNodes((prev) => [...prev, buildNode(s, { x: (idx % 4) * 240 + 40, y: Math.floor(idx / 4) * 160 + 40 }, 0)]);
    if (!initialStateCode) setInitialStateCode(s.code);
    setDirty(true);
    return true;
  };

  // === Remove state ===
  const [confirmDeleteState, setConfirmDeleteState] = useState<string | null>(null);
  const removeState = (code: string) => setConfirmDeleteState(code);
  const doRemoveState = (code: string) => {
    setStates((prev) => prev.filter((s) => s.code !== code));
    setTransitions((prev) => prev.filter((t) => t.from !== code && t.to !== code));
    setNodes((prev) => prev.filter((n) => n.id !== code));
    setEdges((prev) => prev.filter((e) => e.source !== code && e.target !== code));
    if (initialStateCode === code) setInitialStateCode(states.find((s) => s.code !== code)?.code ?? '');
    setDirty(true);
    setConfirmDeleteState(null);
  };

  // === Add transition ===
  const addTransitionNow = (t: TransData): boolean => {
    if (transitions.some((x) => x.from === t.from && x.to === t.to && x.event === t.event)) {
      setSaveError(`Переход ${t.from} →[${t.event}]→ ${t.to} уже существует`);
      return false;
    }
    setTransitions((prev) => [...prev, t]);
    const e = buildEdge(t, transitions.length);
    if (e) setEdges((prev) => [...prev, e]);
    setDirty(true);
    return true;
  };

  // === Remove transition ===
  const removeTrans = (idx: number) => {
    const t = transitions[idx];
    setTransitions((prev) => prev.filter((_, i) => i !== idx));
    setEdges((prev) => prev.filter((e) =>
      !(e.source === t.from && e.target === t.to && e.label === t.event)
    ));
    setDirty(true);
  };

  // === Drag-to-connect: open dialog to enter event code ===
  const onConnect: OnConnect = useCallback((conn: Connection) => {
    if (!conn.source || !conn.target) return;
    setNewTrans({ from: conn.source, to: conn.target, event: '' });
    setAddTransOpen(true);
  }, []);

  // === Save to backend ===
  const saveMut = useMutation({
    mutationFn: () => workflowsApi.upsert({
      code: wf?.code ?? 'default',
      name: wf?.name ?? 'Workflow',
      initialStateCode: initialStateCode || states[0]?.code || 'CREATED',
      states: states.map((s) => ({ code: s.code, name: s.name, color: s.color, isFinal: s.isFinal })),
      transitions: transitions.map((t) => ({ from: t.from, to: t.to, event: t.event })),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workflows'] });
      qc.invalidateQueries({ queryKey: ['request'] });
      qc.invalidateQueries({ queryKey: ['workflow-counts'] });
      setDirty(false);
      setSaveError(null);
    },
    onError: (e: any) => setSaveError(e?.response?.data?.error?.message ?? 'Ошибка сохранения'),
  });

  if (isLoading) return <Typography>Загрузка...</Typography>;

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Typography variant="h4" sx={{ flex: 1 }}>Конструктор Workflow</Typography>
        {workflows.length > 0 && (
          <TextField select size="small" sx={{ minWidth: 280 }} label="Workflow"
            value={selectedId ?? ''} onChange={(e) => setSelectedId(e.target.value)}>
            {workflows.map((w) => <MenuItem key={w.id} value={w.id}>{w.name} (v{w.version})</MenuItem>)}
          </TextField>
        )}
        <Button variant="contained" startIcon={<Save />} disabled={!dirty || saveMut.isPending}
          onClick={() => saveMut.mutate()}>
          {saveMut.isPending ? 'Сохранение...' : 'Сохранить'}
        </Button>
      </Stack>

      {saveError && <Alert severity="error" onClose={() => setSaveError(null)}>{saveError}</Alert>}
      {dirty && <Alert severity="warning">Есть несохранённые изменения. Нажмите «Сохранить», чтобы применить изменения ко всем заявкам.</Alert>}

      <Alert severity="info" icon={<Info />}>
        <Typography variant="body2">
          <b>Как пользоваться:</b> добавляйте состояния через кнопку «+» в правой панели или удаляйте их корзиной.
          Чтобы создать переход — потяните мышью от одного узла к другому, либо используйте «+» в разделе «Переходы».
          Узлы можно двигать мышью. После изменений нажмите «Сохранить» — workflow сразу применится ко всем заявкам тенанта.
        </Typography>
      </Alert>

      <Grid container spacing={2}>
        <Grid item xs={12} md={9}>
          <Card sx={{ height: 'calc(100vh - 380px)', minHeight: 420 }}>
            <Box sx={{ height: '100%' }}>
              <ReactFlow
                nodes={nodes} edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                fitView
              >
                <MiniMap pannable zoomable />
                <Controls />
                <Background gap={20} />
              </ReactFlow>
            </Box>
          </Card>
        </Grid>

        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography variant="h6" sx={{ flex: 1 }}>Состояния ({states.length})</Typography>
                <Tooltip title="Добавить состояние">
                  <IconButton size="small" color="primary" onClick={() => {
                    setNewState({ code: '', name: '', color: '#3B82F6', isFinal: false });
                    setEditingState(null);
                    setAddStateOpen(true);
                  }}><Add /></IconButton>
                </Tooltip>
              </Stack>
              <Stack spacing={0.5} sx={{ mt: 1, maxHeight: 280, overflow: 'auto' }}>
                {states.map((s) => (
                  <Stack key={s.code} direction="row" alignItems="center" spacing={1}>
                    <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: s.color, flexShrink: 0,
                      border: s.isFinal ? '2px solid #16A34A' : 'none' }} />
                    <Typography variant="body2" sx={{ flex: 1 }}>{s.name}</Typography>
                    <Chip size="small" label={countMap.get(s.code) ?? 0} variant="outlined" />
                    <Tooltip title="Удалить">
                      <IconButton size="small" onClick={() => removeState(s.code)}>
                        <Delete fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                ))}
              </Stack>

              <Divider sx={{ my: 1 }} />

              <TextField select size="small" fullWidth label="Начальное состояние" value={initialStateCode}
                onChange={(e) => { setInitialStateCode(e.target.value); setDirty(true); }}>
                {states.map((s) => <MenuItem key={s.code} value={s.code}>{s.name}</MenuItem>)}
              </TextField>

              <Divider sx={{ my: 2 }} />

              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography variant="h6" sx={{ flex: 1 }}>Переходы ({transitions.length})</Typography>
                <Tooltip title="Добавить переход">
                  <IconButton size="small" color="primary" onClick={() => {
                    setNewTrans({ from: states[0]?.code ?? '', to: states[0]?.code ?? '', event: '' });
                    setAddTransOpen(true);
                  }}><Add /></IconButton>
                </Tooltip>
              </Stack>
              <Stack spacing={0.5} sx={{ mt: 1, maxHeight: 240, overflow: 'auto' }}>
                {transitions.map((t, i) => {
                  const from = states.find((s) => s.code === t.from);
                  const to = states.find((s) => s.code === t.to);
                  return (
                    <Stack key={i} direction="row" alignItems="center" spacing={0.5}>
                    <Typography variant="caption" sx={{ flex: 1 }}>
                      <b>{from?.name ?? t.from}</b> &rarr; {eventLabel(t.event)} &rarr; <b>{to?.name ?? t.to}</b>
                    </Typography>
                      <IconButton size="small" onClick={() => removeTrans(i)}>
                        <Delete fontSize="small" />
                      </IconButton>
                    </Stack>
                  );
                })}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Add/Edit state dialog */}
      <Dialog open={addStateOpen} onClose={() => setAddStateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Новое состояние заявки</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          <Alert severity="info">
            Состояние — это этап жизненного цикла заявки. Например: «На объекте», «Ожидает оплаты», «Эскалация руководителю».
            Код генерируется автоматически.
          </Alert>
          <TextField label="Название состояния" required value={newState.name}
            onChange={(e) => {
              const name = e.target.value;
              const code = nameToCode(name);
              setNewState({ ...newState, name, code });
            }}
            placeholder="Ожидает оплаты"
            helperText={newState.name ? `Код: ${newState.code}` : ''} />
          <Stack direction="row" spacing={2} alignItems="center">
            <TextField label="Цвет" type="color" value={newState.color}
              onChange={(e) => setNewState({ ...newState, color: e.target.value })} sx={{ width: 110 }} />
            <FormControlLabel control={
              <Checkbox checked={newState.isFinal}
                onChange={(e) => setNewState({ ...newState, isFinal: e.target.checked })} />
            } label="Финальное (заявка больше не меняется)" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddStateOpen(false)}>Отмена</Button>
          <Button variant="contained" disabled={!newState.name || !newState.code}
            onClick={() => { if (addStateNow(newState)) setAddStateOpen(false); }}>
            Добавить
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add transition dialog */}
      <Dialog open={addTransOpen} onClose={() => setAddTransOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Новый переход (действие)</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          <Alert severity="info">
            Переход — это кнопка в карточке заявки. Выберите откуда, куда и какое действие.
          </Alert>
          <TextField select label="Из какого состояния" value={newTrans.from}
            onChange={(e) => setNewTrans({ ...newTrans, from: e.target.value })}
            helperText="В заявках с этим статусом появится кнопка">
            {states.map((s) => <MenuItem key={s.code} value={s.code}>{s.name}</MenuItem>)}
          </TextField>
          <TextField select label="В какое состояние переводить" value={newTrans.to}
            onChange={(e) => setNewTrans({ ...newTrans, to: e.target.value })}
            helperText="Статус заявки после нажатия кнопки">
            {states.map((s) => <MenuItem key={s.code} value={s.code}>{s.name}</MenuItem>)}
          </TextField>
          <TextField select label="Действие (кнопка)" value={newTrans.event}
            onChange={(e) => setNewTrans({ ...newTrans, event: e.target.value })}
            helperText="Как будет называться кнопка в заявке">
            <MenuItem value="ASSIGN">Назначить</MenuItem>
            <MenuItem value="ACCEPT">Принять в работу</MenuItem>
            <MenuItem value="DEPART">Выехать</MenuItem>
            <MenuItem value="ARRIVE">Прибыли на объект</MenuItem>
            <MenuItem value="START_WORK">Приступить к работе</MenuItem>
            <MenuItem value="COMPLETE">Завершить работу</MenuItem>
            <MenuItem value="PAUSE">Поставить на паузу</MenuItem>
            <MenuItem value="RESUME">Возобновить</MenuItem>
            <MenuItem value="WAIT_CLIENT">Ожидание клиента</MenuItem>
            <MenuItem value="SEND_FOR_CLOSURE">На подтверждение закрытия</MenuItem>
            <MenuItem value="CONFIRM_CLOSURE">Подтвердить закрытие</MenuItem>
            <MenuItem value="REOPEN">Вернуть в работу</MenuItem>
            <MenuItem value="REASSIGN">Сменить подразделение</MenuItem>
            <MenuItem value="BRIGADE_CHANGED">Подразделение назначено</MenuItem>
            <MenuItem value="CANCEL">Отменить</MenuItem>
            <MenuItem value="ESCALATE">Эскалация</MenuItem>
            <MenuItem value="APPROVE">Одобрить</MenuItem>
            <MenuItem value="REJECT">Отклонить</MenuItem>
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddTransOpen(false)}>Отмена</Button>
          <Button variant="contained"
            disabled={!newTrans.from || !newTrans.to || !newTrans.event}
            onClick={() => { if (addTransitionNow(newTrans)) setAddTransOpen(false); }}>
            Добавить
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete state confirmation */}
      <Dialog open={!!confirmDeleteState} onClose={() => setConfirmDeleteState(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Удалить состояние?</DialogTitle>
        <DialogContent>
          <Typography>
            Будет удалено состояние <b>{confirmDeleteState}</b> и все связанные с ним переходы.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDeleteState(null)}>Отмена</Button>
          <Button variant="contained" color="error"
            onClick={() => confirmDeleteState && doRemoveState(confirmDeleteState)}>
            Удалить
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

export default function WorkflowEditorPage() {
  return (
    <ReactFlowProvider>
      <WorkflowEditorInner />
    </ReactFlowProvider>
  );
}
