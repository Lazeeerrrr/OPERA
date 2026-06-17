import { Global, Module } from '@nestjs/common';
import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import { MetricsController } from './metrics.controller';

const registry = new Registry();
collectDefaultMetrics({ register: registry, prefix: 'opera_' });

const httpRequestsTotal = new Counter({
  name: 'opera_http_requests_total',
  help: 'Количество HTTP-запросов',
  labelNames: ['method', 'route', 'status'],
  registers: [registry],
});

const httpRequestDuration = new Histogram({
  name: 'opera_http_request_duration_seconds',
  help: 'Длительность HTTP-запросов',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
  registers: [registry],
});

const requestsStateTransitions = new Counter({
  name: 'opera_workflow_transitions_total',
  help: 'Количество переходов состояний workflow',
  labelNames: ['tenant', 'from_state', 'to_state', 'event'],
  registers: [registry],
});

@Global()
@Module({
  controllers: [MetricsController],
  providers: [
    { provide: 'METRICS_REGISTRY', useValue: registry },
    { provide: 'METRICS_HTTP_REQUESTS', useValue: httpRequestsTotal },
    { provide: 'METRICS_HTTP_DURATION', useValue: httpRequestDuration },
    { provide: 'METRICS_WORKFLOW_TRANSITIONS', useValue: requestsStateTransitions },
  ],
  exports: [
    'METRICS_REGISTRY',
    'METRICS_HTTP_REQUESTS',
    'METRICS_HTTP_DURATION',
    'METRICS_WORKFLOW_TRANSITIONS',
  ],
})
export class MetricsModule {}
