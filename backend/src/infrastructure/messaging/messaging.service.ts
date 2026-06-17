import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqplib from 'amqp-connection-manager';
import type { ChannelWrapper } from 'amqp-connection-manager';

// amqplib не имеет встроенных type-defs в нашем pnpm-окружении; типы канала
// объявляем локально с минимальным набором используемых методов.
type Channel = {
  assertExchange: (name: string, type: string, opts: { durable: boolean }) => Promise<unknown>;
  assertQueue: (name: string, opts: { durable: boolean }) => Promise<unknown>;
  bindQueue: (queue: string, exchange: string, pattern: string) => Promise<unknown>;
  prefetch: (count: number) => Promise<unknown>;
  consume: (
    queue: string,
    handler: (msg: ConsumeMessage | null) => Promise<void> | void,
  ) => Promise<unknown>;
  ack: (msg: ConsumeMessage) => void;
  nack: (msg: ConsumeMessage, allUpTo?: boolean, requeue?: boolean) => void;
};

type ConsumeMessage = {
  content: Buffer;
  fields: { routingKey: string };
};

/**
 * Шина команд и событий через RabbitMQ.
 *
 * Использует topic-exchange `opera.events` для publish/subscribe и
 * `opera.commands` для command-bus межсервисного взаимодействия.
 */
@Injectable()
export class MessagingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MessagingService.name);
  private connection!: amqplib.AmqpConnectionManager;
  private channel!: ChannelWrapper;

  private static readonly EVENTS_EXCHANGE = 'opera.events';
  private static readonly COMMANDS_EXCHANGE = 'opera.commands';

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const url = this.config.getOrThrow<string>('RABBITMQ_URL');
    this.connection = amqplib.connect([url]);
    this.connection.on('connect', () => this.logger.log('RabbitMQ connected'));
    this.connection.on('disconnect', (err: { err?: Error } | undefined) =>
      this.logger.warn(`RabbitMQ disconnect: ${err?.err?.message ?? 'unknown'}`),
    );

    this.channel = this.connection.createChannel({
      json: true,
      setup: async (ch: Channel) => {
        await ch.assertExchange(MessagingService.EVENTS_EXCHANGE, 'topic', { durable: true });
        await ch.assertExchange(MessagingService.COMMANDS_EXCHANGE, 'direct', { durable: true });
        await ch.prefetch(32);
      },
    });
    await this.channel.waitForConnect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
    await this.connection?.close();
  }

  async publishEvent(routingKey: string, payload: Record<string, unknown>): Promise<void> {
    await this.channel.publish(
      MessagingService.EVENTS_EXCHANGE,
      routingKey,
      payload,
      { persistent: true, contentType: 'application/json', timestamp: Date.now() } as never,
    );
  }

  async sendCommand(queue: string, payload: Record<string, unknown>): Promise<void> {
    await this.channel.sendToQueue(queue, payload, { persistent: true } as never);
  }

  async subscribeEvents(
    pattern: string,
    queueName: string,
    handler: (payload: unknown, routingKey: string) => Promise<void>,
  ): Promise<void> {
    await this.channel.addSetup(async (ch: Channel) => {
      await ch.assertQueue(queueName, { durable: true });
      await ch.bindQueue(queueName, MessagingService.EVENTS_EXCHANGE, pattern);
      await ch.consume(queueName, async (msg: ConsumeMessage | null) => {
        if (!msg) return;
        try {
          const payload = JSON.parse(msg.content.toString());
          await handler(payload, msg.fields.routingKey);
          ch.ack(msg);
        } catch (err) {
          this.logger.error(`Consumer error: ${(err as Error).message}`);
          ch.nack(msg, false, false);
        }
      });
    });
  }
}
