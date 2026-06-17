import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsResponse,
} from '@nestjs/websockets';
import { Logger, UseGuards } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

import { JwtPayload } from '../auth/services/token.service';

/**
 * WebSocket-шлюз для real-time нотификаций.
 *
 * Каналы:
 *   - "tenant:<id>"          — все события тенанта
 *   - "user:<id>"            — события конкретного пользователя
 *   - "brigade:<id>"         — события бригады
 *   - "request:<id>"         — обновления конкретной заявки
 *
 * Аутентификация: JWT передаётся в Socket.IO handshake.auth.token.
 */
@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/ws',
})
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;
  private readonly logger = new Logger(NotificationsGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  handleConnection(client: Socket): void {
    try {
      const token = client.handshake.auth?.token as string | undefined;
      if (!token) {
        client.disconnect(true);
        return;
      }
      const payload = this.jwt.verify<JwtPayload>(token, {
        secret: this.config.getOrThrow('JWT_ACCESS_SECRET'),
      });
      (client.data as Record<string, unknown>).user = payload;
      client.join(`tenant:${payload.tenantId}`);
      client.join(`user:${payload.sub}`);
      this.logger.log(`WS connected: user=${payload.email} (tenant=${payload.tenantId})`);
    } catch (err) {
      this.logger.warn(`WS auth failed: ${(err as Error).message}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    const user = (client.data as { user?: JwtPayload }).user;
    if (user) this.logger.log(`WS disconnected: ${user.email}`);
  }

  @SubscribeMessage('subscribe:request')
  subscribeRequest(client: Socket, requestId: string): WsResponse<string> {
    client.join(`request:${requestId}`);
    return { event: 'subscribed', data: `request:${requestId}` };
  }

  @SubscribeMessage('subscribe:brigade')
  subscribeBrigade(client: Socket, brigadeId: string): WsResponse<string> {
    client.join(`brigade:${brigadeId}`);
    return { event: 'subscribed', data: `brigade:${brigadeId}` };
  }

  // Helpers used by NotificationsService
  emitToTenant(tenantId: string, event: string, data: unknown): void {
    this.server.to(`tenant:${tenantId}`).emit(event, data);
  }

  emitToUser(userId: string, event: string, data: unknown): void {
    this.server.to(`user:${userId}`).emit(event, data);
  }

  emitToBrigade(brigadeId: string, event: string, data: unknown): void {
    this.server.to(`brigade:${brigadeId}`).emit(event, data);
  }

  emitToRequest(requestId: string, event: string, data: unknown): void {
    this.server.to(`request:${requestId}`).emit(event, data);
  }
}
