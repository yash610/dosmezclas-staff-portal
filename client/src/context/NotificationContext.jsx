import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api.js';

const POLL_MS = 60 * 1000;
// Stop checking when nobody is using the page, so a tab left open overnight
// doesn't keep the database awake.
const IDLE_MS = 10 * 60 * 1000;

const NotificationCtx = createContext({ unread: 0, items: [] });

export function NotificationProvider({ children }) {
  const [state, setState] = useState({ unread: 0, items: [] });
  const lastActive = useRef(Date.now());
  const { pathname } = useLocation();

  const refresh = useCallback(async () => {
    try {
      const data = await api.get('/api/notifications');
      if (Array.isArray(data?.items)) setState(data);
    } catch {
      // Keep showing what we have; the next check will catch up.
    }
  }, []);

  useEffect(() => { refresh(); }, [pathname, refresh]);

  useEffect(() => {
    const active = () => { lastActive.current = Date.now(); };
    const onReturn = () => {
      if (document.visibilityState === 'visible') { active(); refresh(); }
    };
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - lastActive.current < IDLE_MS) refresh();
    }, POLL_MS);
    window.addEventListener('pointerdown', active);
    window.addEventListener('keydown', active);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pointerdown', active);
      window.removeEventListener('keydown', active);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [refresh]);

  async function markRead(id) {
    await api.patch(`/api/notifications/${id}/read`);
    refresh();
  }
  async function markAllRead() {
    await api.patch('/api/notifications/read-all');
    refresh();
  }

  return (
    <NotificationCtx.Provider value={{ ...state, markRead, markAllRead }}>
      {children}
    </NotificationCtx.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationCtx);
}
