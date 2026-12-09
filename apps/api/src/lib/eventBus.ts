import { EventEmitter } from 'node:events';

export type RealtimeEvent =
  | {
      type: 'ticket:created';
      organizationId: number;
      ticketId: number;
      protocol: string;
      title: string;
      urgency: string;
      sectorId: number;
      requesterId: number;
    }
  | {
      type: 'ticket:updated';
      organizationId: number;
      ticketId: number;
      protocol: string;
      status: string;
      urgency: string;
      sectorId: number;
      requesterId: number;
    }
  | {
      type: 'chat:message';
      organizationId: number;
      ticketId: number;
      protocol: string;
      senderId: number;
      senderName: string;
      message: string;
      sectorId: number;
      requesterId: number;
    }
  | {
      type: 'alert:created';
      organizationId: number;
      equipmentId: number;
      assetCode: string;
      incidentCount: number;
    };

const bus = new EventEmitter();
bus.setMaxListeners(100);

const EVENT_CHANNEL = 'realtime';

export function emitRealtimeEvent(event: RealtimeEvent) {
  bus.emit(EVENT_CHANNEL, event);
}

export function onRealtimeEvent(listener: (event: RealtimeEvent) => void): () => void {
  bus.on(EVENT_CHANNEL, listener);
  return () => {
    bus.off(EVENT_CHANNEL, listener);
  };
}
