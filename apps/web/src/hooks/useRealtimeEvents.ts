import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';

export interface RealtimeNotification {
  id: string;
  title: string;
  detail: string;
  kind: 'critical' | 'warning' | 'info';
  createdAt: string;
  read: boolean;
}

interface RealtimeHandlers {
  onTicketEvent?: () => void;
  onChatEvent?: (ticketId: number) => void;
  onAlertEvent?: () => void;
}

export function useRealtimeEvents(handlers: RealtimeHandlers = {}) {
  const { token, user } = useAuthStore();
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState<RealtimeNotification[]>([]);

  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const userRef = useRef(user);
  userRef.current = user;

  const pushNotification = useCallback(
    (item: Omit<RealtimeNotification, 'id' | 'createdAt' | 'read'>) => {
      setNotifications((prev) => [
        {
          ...item,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          read: false,
        },
        ...prev.slice(0, 19),
      ]);
    },
    []
  );

  useEffect(() => {
    if (!token || !user?.id) {
      setConnected(false);
      return;
    }

    const handleTicketCreated = (ev: {
      protocol: string;
      title: string;
      urgency: string;
      requesterId: number;
    }) => {
      const isCritical = ev.urgency === 'CRITICAL';
      pushNotification({
        title: `Novo chamado #${ev.protocol}`,
        detail: ev.title,
        kind: isCritical ? 'critical' : 'info',
      });
      if (isCritical && ev.requesterId !== userRef.current?.id) {
        toast.error(`Chamado CRÍTICO #${ev.protocol}: ${ev.title}`);
      }
      handlersRef.current.onTicketEvent?.();
    };

    const handleTicketUpdated = (ev: { protocol: string; status: string }) => {
      pushNotification({
        title: `Chamado #${ev.protocol} atualizado`,
        detail: `Novo status: ${ev.status}`,
        kind: 'info',
      });
      handlersRef.current.onTicketEvent?.();
    };

    const handleChatMessage = (ev: {
      ticketId: number;
      protocol: string;
      senderId: number;
      senderName: string;
      message: string;
    }) => {
      if (ev.senderId !== userRef.current?.id) {
        pushNotification({
          title: `Chat Emergencial #${ev.protocol}`,
          detail: `${ev.senderName}: ${ev.message}`,
          kind: 'warning',
        });
        toast.warning(`Chat #${ev.protocol} (${ev.senderName}): ${ev.message}`);
      }
      handlersRef.current.onChatEvent?.(ev.ticketId);
    };

    const handleAlertCreated = (ev: { assetCode: string; incidentCount: number }) => {
      pushNotification({
        title: `Alerta Preventivo: ${ev.assetCode}`,
        detail: `${ev.incidentCount} chamados em 30 dias`,
        kind: 'warning',
      });
      toast.warning(
        `Alerta Preventivo: ${ev.assetCode} atingiu ${ev.incidentCount} chamados em 30d`
      );
      handlersRef.current.onAlertEvent?.();
    };

    if (import.meta.env.VITE_DEMO_MODE === 'true') {
      setConnected(true);
      const onDemoEvent = (e: Event) => {
        const detail = (e as CustomEvent<Record<string, unknown>>).detail;
        if (!detail || typeof detail.type !== 'string') return;
        switch (detail.type) {
          case 'ticket:created':
            handleTicketCreated(
              detail as {
                protocol: string;
                title: string;
                urgency: string;
                requesterId: number;
              }
            );
            break;
          case 'ticket:updated':
            handleTicketUpdated(detail as { protocol: string; status: string });
            break;
          case 'chat:message':
            handleChatMessage(
              detail as {
                ticketId: number;
                protocol: string;
                senderId: number;
                senderName: string;
                message: string;
              }
            );
            break;
          case 'alert:created':
            handleAlertCreated(detail as { assetCode: string; incidentCount: number });
            break;
        }
      };

      window.addEventListener('ti-conect:demo-event', onDemoEvent);
      return () => {
        setConnected(false);
        window.removeEventListener('ti-conect:demo-event', onDemoEvent);
      };
    }

    const source = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);

    source.addEventListener('connected', () => {
      setConnected(true);
    });

    source.addEventListener('ticket:created', (e) => {
      try {
        const ev = JSON.parse((e as MessageEvent).data) as {
          protocol: string;
          title: string;
          urgency: string;
          requesterId: number;
        };
        handleTicketCreated(ev);
      } catch {
        // Ignore malformed event
      }
    });

    source.addEventListener('ticket:updated', (e) => {
      try {
        const ev = JSON.parse((e as MessageEvent).data) as {
          protocol: string;
          status: string;
        };
        handleTicketUpdated(ev);
      } catch {
        // Ignore malformed event
      }
    });

    source.addEventListener('chat:message', (e) => {
      try {
        const ev = JSON.parse((e as MessageEvent).data) as {
          ticketId: number;
          protocol: string;
          senderId: number;
          senderName: string;
          message: string;
        };
        handleChatMessage(ev);
      } catch {
        // Ignore malformed event
      }
    });

    source.addEventListener('alert:created', (e) => {
      try {
        const ev = JSON.parse((e as MessageEvent).data) as {
          assetCode: string;
          incidentCount: number;
        };
        handleAlertCreated(ev);
      } catch {
        // Ignore malformed event
      }
    });

    source.onerror = () => {
      setConnected(false);
    };

    return () => {
      setConnected(false);
      source.close();
    };
  }, [token, user?.id, pushNotification]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  return {
    connected,
    notifications,
    unreadCount,
    markAllRead,
    clearNotifications,
  };
}
