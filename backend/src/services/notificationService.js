const { EventEmitter } = require('events');
const { supabase, isConfigured, mockStore } = require('../config/supabase');

const notificationEmitter = new EventEmitter();
notificationEmitter.setMaxListeners(50);

// Track read IDs in memory when running fallback mode without admin_notifications table
const fallbackReadIds = new Set();

const buildNotificationPayload = (booking, serviceName) => {
  const safeService = serviceName || booking.services?.name || 'Makeup Service';
  return {
    booking_id: booking.id,
    booking_reference: booking.booking_reference || null,
    type: 'new_booking',
    title: 'New Booking Received',
    message: `${booking.full_name} booked ${safeService} on ${booking.appointment_date} at ${booking.start_time}.`,
    customer_name: booking.full_name,
    customer_email: booking.email || null,
    customer_phone: booking.phone || null,
    service_name: safeService,
    appointment_date: booking.appointment_date,
    start_time: booking.start_time,
    is_read: false,
  };
};

/**
 * Create and broadcast a booking notification to connected admin clients.
 */
const createBookingNotification = async (booking, serviceName) => {
  const payload = buildNotificationPayload(booking, serviceName);
  let createdNotification = null;

  if (isConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('admin_notifications')
        .insert(payload)
        .select('*')
        .single();

      if (error) {
        console.warn('! Supabase admin_notifications insert fallback:', error.message);
      } else if (data) {
        createdNotification = data;
      }
    } catch (err) {
      console.warn('! Notification persistence warning:', err.message);
    }
  }

  if (!createdNotification) {
    createdNotification = {
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      ...payload,
      created_at: new Date().toISOString(),
    };
    if (!Array.isArray(mockStore.notifications)) {
      mockStore.notifications = [];
    }
    mockStore.notifications.unshift(createdNotification);
  }

  // Push immediately to active SSE listeners
  notificationEmitter.emit('new_booking', createdNotification);
  return createdNotification;
};

/**
 * Retrieve notifications for the Admin Dashboard.
 */
const getNotifications = async () => {
  if (isConfigured && supabase) {
    const { data, error } = await supabase
      .from('admin_notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (!error && Array.isArray(data)) {
      return data;
    }

    // Fallback if admin_notifications table has not been created yet on Supabase
    if (error) {
      console.warn('! Falling back to recent bookings for admin notifications:', error.message);
      const { data: recentBookings } = await supabase
        .from('bookings')
        .select('id, booking_reference, full_name, email, phone, appointment_date, start_time, created_at, services(name)')
        .order('created_at', { ascending: false })
        .limit(20);

      const bookingNotifs = (recentBookings || []).map((b) => {
        const id = `bkg-notif-${b.id}`;
        const built = buildNotificationPayload(b, b.services?.name);
        return {
          id,
          ...built,
          is_read: fallbackReadIds.has(id),
          created_at: b.created_at,
        };
      });

      return bookingNotifs;
    }
  }

  if (!Array.isArray(mockStore.notifications)) {
    mockStore.notifications = [];
  }

  return [...mockStore.notifications].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
};

/**
 * Mark a single notification as read.
 */
const markNotificationRead = async (id) => {
  if (isConfigured && supabase) {
    const { data, error } = await supabase
      .from('admin_notifications')
      .update({ is_read: true })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (!error && data) {
      return data;
    }

    fallbackReadIds.add(id);
  }

  if (Array.isArray(mockStore.notifications)) {
    const target = mockStore.notifications.find((n) => n.id === id);
    if (target) {
      target.is_read = true;
      return target;
    }
  }

  return { id, is_read: true };
};

/**
 * Mark all notifications as read.
 */
const markAllNotificationsRead = async () => {
  if (isConfigured && supabase) {
    const { error } = await supabase
      .from('admin_notifications')
      .update({ is_read: true })
      .eq('is_read', false);

    if (error) {
      const current = await getNotifications();
      current.forEach((n) => fallbackReadIds.add(n.id));
    }
  }

  if (Array.isArray(mockStore.notifications)) {
    mockStore.notifications.forEach((n) => {
      n.is_read = true;
    });
  }

  return true;
};

module.exports = {
  notificationEmitter,
  createBookingNotification,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
