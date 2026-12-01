import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../../services/api';
import {
  Bell,
  Calendar,
  Clock,
  Mail,
  Phone,
  Sparkles,
  User,
  CheckCheck,
  X,
  ArrowRight,
} from 'lucide-react';

/**
 * Hook that connects to real-time SSE booking notifications + periodic sync fallback.
 */
export const useAdminNotifications = ({ enabled, onNewNotification }) => {
  const [notifications, setNotifications] = useState([]);
  const [liveToast, setLiveToast] = useState(null);
  const seenIdsRef = useRef(new Set());
  const initializedRef = useRef(false);
  const toastTimerRef = useRef(null);
  const onNewRef = useRef(onNewNotification);

  useEffect(() => {
    onNewRef.current = onNewNotification;
  }, [onNewNotification]);

  const triggerToastAndCallback = useCallback((notif) => {
    setLiveToast(notif);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setLiveToast(null);
    }, 12000);

    if (typeof onNewRef.current === 'function') {
      onNewRef.current(notif);
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await api.admin.getNotifications();
      if (res.success && Array.isArray(res.data)) {
        const incoming = res.data;

        if (initializedRef.current) {
          const brandNew = incoming.filter((n) => !seenIdsRef.current.has(n.id) && !n.is_read);
          if (brandNew.length > 0) {
            triggerToastAndCallback(brandNew[0]);
          }
        }

        incoming.forEach((n) => seenIdsRef.current.add(n.id));
        initializedRef.current = true;
        setNotifications(incoming);
      }
    } catch (err) {
      console.warn('Unable to sync booking notifications:', err.message);
    }
  }, [enabled, triggerToastAndCallback]);

  useEffect(() => {
    if (!enabled) return;

    fetchNotifications();

    let cancelled = false;
    let controller = null;
    let reconnectTimer = null;

    const connectStream = async () => {
      if (cancelled) return;
      const token = localStorage.getItem('admire_token');
      if (!token) return;

      controller = new AbortController();

      try {
        const response = await fetch(api.admin.getNotificationsStreamUrl(), {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`Stream unavailable (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            let eventType = 'message';
            let dataLine = '';

            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLine += line.slice(5).trim();
              }
            }

            if (eventType === 'new_booking' && dataLine) {
              try {
                const notif = JSON.parse(dataLine);
                if (!seenIdsRef.current.has(notif.id)) {
                  seenIdsRef.current.add(notif.id);
                  setNotifications((prev) => [notif, ...prev.filter((item) => item.id !== notif.id)]);
                  triggerToastAndCallback(notif);
                }
              } catch (parseErr) {
                console.warn('Malformed SSE notification payload:', parseErr);
              }
            }
          }
        }
      } catch (err) {
        if (err.name !== 'AbortError' && !cancelled) {
          reconnectTimer = setTimeout(connectStream, 5000);
        }
      }
    };

    connectStream();

    // Backup periodic sync every 30s in case proxy buffers SSE
    const pollInterval = setInterval(fetchNotifications, 30000);

    return () => {
      cancelled = true;
      if (controller) controller.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      clearInterval(pollInterval);
    };
  }, [enabled, fetchNotifications, triggerToastAndCallback]);

  const markAsRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    try {
      await api.admin.markNotificationRead(id);
    } catch (err) {
      console.warn('Failed to mark notification read:', err.message);
    }
  };

  const markAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await api.admin.markAllNotificationsRead();
    } catch (err) {
      console.warn('Failed to mark all notifications read:', err.message);
    }
  };

  const dismissToast = () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setLiveToast(null);
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return {
    notifications,
    unreadCount,
    liveToast,
    dismissToast,
    markAsRead,
    markAllAsRead,
    refreshNotifications: fetchNotifications,
  };
};

/**
 * Notification Bell & Dropdown Panel for the Admin Dashboard header.
 */
export const AdminNotificationBell = ({
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Booking Notifications"
        className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-champagne-300 text-espresso-900 hover:bg-champagne-100/70 transition-colors shadow-sm text-xs font-semibold"
      >
        <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'text-gold-600' : 'text-taupe-600'}`} />
        <span className="hidden sm:inline">Notifications</span>
        {unreadCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-gold-600 text-white text-[10px] font-bold">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-cream-50 border border-champagne-300 rounded-2xl shadow-2xl z-50 overflow-hidden">
          <div className="px-4 py-3 bg-white border-b border-champagne-200 flex items-center justify-between">
            <div>
              <h4 className="font-serif text-lg font-medium text-espresso-950">
                Booking Notifications
              </h4>
              <p className="text-[11px] text-taupe-500">
                {unreadCount > 0
                  ? `${unreadCount} unread booking alert${unreadCount === 1 ? '' : 's'}`
                  : 'All notifications caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold-700 hover:text-espresso-950 transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-champagne-100">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-taupe-500 space-y-1">
                <Bell className="w-6 h-6 text-taupe-300 mx-auto mb-2" />
                <p className="font-medium text-espresso-900">No booking notifications yet</p>
                <p>New client appointments will appear here automatically.</p>
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => {
                    if (!notif.is_read) onMarkRead(notif.id);
                    setOpen(false);
                    if (onSelectNotification) onSelectNotification(notif);
                  }}
                  className={`p-4 cursor-pointer transition-colors text-xs space-y-1.5 ${
                    notif.is_read
                      ? 'bg-cream-50/40 hover:bg-champagne-100/50'
                      : 'bg-white hover:bg-champagne-50 border-l-4 border-l-gold-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-gold-100 text-gold-900 text-[10px] font-bold uppercase tracking-wider">
                      {!notif.is_read && <span className="w-1.5 h-1.5 rounded-full bg-gold-600 animate-pulse" />}
                      {notif.title || 'New Booking Received'}
                    </span>
                    <span className="text-[10px] text-taupe-400">
                      {new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <p className="font-bold text-espresso-950 text-sm flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-gold-600 shrink-0" />
                    <span>{notif.customer_name}</span>
                  </p>

                  <p className="text-espresso-900 font-medium flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-gold-600 shrink-0" />
                    <span>{notif.service_name}</span>
                  </p>

                  <p className="text-taupe-700 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-taupe-500 shrink-0" />
                    <span>
                      {notif.appointment_date} at {notif.start_time}
                    </span>
                  </p>

                  {(notif.customer_phone || notif.customer_email) && (
                    <div className="pt-1 text-[11px] text-taupe-500 space-y-0.5">
                      {notif.customer_phone && (
                        <p className="flex items-center gap-1.5">
                          <Phone className="w-3 h-3 text-gold-600 shrink-0" />
                          <span>{notif.customer_phone}</span>
                        </p>
                      )}
                      {notif.customer_email && (
                        <p className="flex items-center gap-1.5 truncate">
                          <Mail className="w-3 h-3 text-gold-600 shrink-0" />
                          <span className="truncate">{notif.customer_email}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Instant Real-Time Floating Alert Toast for Newly Received Bookings.
 */
export const LiveBookingToast = ({ notification, onDismiss, onViewBookings }) => {
  if (!notification) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 max-w-sm w-full bg-espresso-950 text-cream-50 border border-gold-500/60 rounded-2xl shadow-2xl p-5 space-y-3 animate-fade-in"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-gold-500/20 text-gold-400 flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 animate-bounce" />
          </span>
          <div>
            <span className="text-[10px] uppercase tracking-widest text-gold-400 font-bold block">
              New Booking Received
            </span>
            <h4 className="font-serif text-lg font-medium text-cream-50 leading-tight">
              {notification.customer_name}
            </h4>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="text-taupe-400 hover:text-cream-50 p-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="text-xs text-champagne-200 space-y-1 border-t border-white/10 pt-2.5">
        <p className="flex items-center gap-1.5 font-semibold text-cream-50">
          <Sparkles className="w-3.5 h-3.5 text-gold-400 shrink-0" />
          <span>{notification.service_name}</span>
        </p>
        <p className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-gold-400 shrink-0" />
          <span>
            {notification.appointment_date} at {notification.start_time}
          </span>
        </p>
        {notification.customer_phone && (
          <p className="flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-gold-400 shrink-0" />
            <span>{notification.customer_phone}</span>
          </p>
        )}
        {notification.customer_email && (
          <p className="flex items-center gap-1.5 truncate">
            <Mail className="w-3.5 h-3.5 text-gold-400 shrink-0" />
            <span className="truncate">{notification.customer_email}</span>
          </p>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onDismiss}
          className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-taupe-300 hover:text-white"
        >
          Dismiss
        </button>
        <button
          type="button"
          onClick={() => onViewBookings(notification)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gold-500 hover:bg-gold-400 text-espresso-950 text-[11px] font-bold uppercase tracking-wider transition-colors"
        >
          <span>View Booking</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
