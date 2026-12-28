import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const LiveStreamContext = createContext(null);

function resolveWsBaseUrl() {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL.replace(/\/+$/, '');
  }
  const apiUrl = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  if (apiUrl.startsWith('https://')) {
    return `wss://${apiUrl.slice('https://'.length)}`;
  }
  if (apiUrl.startsWith('http://')) {
    return `ws://${apiUrl.slice('http://'.length)}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

const HEARTBEAT_INTERVAL_MS = 25000;
const INITIAL_RETRY_MS = 1000;
const MAX_RETRY_MS = 30000;

export function LiveStreamProvider({ children }) {
  const { token, user, isAuthenticated } = useAuth();

  const [connectionStatus, setConnectionStatus] = useState('offline'); // 'connecting' | 'connected' | 'reconnecting' | 'offline'
  const [supportStaff, setSupportStaff] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState('');

  const issueListenersRef = useRef(new Set());
  const reconnectListenersRef = useRef(new Set());
  const hasConnectedOnceRef = useRef(false);

  const fetchSupportStaff = useCallback(async (signal) => {
    setStaffLoading(true);
    setStaffError('');
    try {
      const data = await api.get('/api/v1/support-staff', { signal });
      const list = Array.isArray(data) ? data : [];
      setSupportStaff(list);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setStaffError(err.message || 'Could not load support staff list.');
      }
    } finally {
      if (!signal?.aborted) {
        setStaffLoading(false);
      }
    }
  }, []);

  const mergeOnlinePresence = useCallback((onlineStaffList) => {
    const onlineIds = new Set((onlineStaffList || []).map((item) => String(item.id)));
    setSupportStaff((prev) => {
      if (prev.length === 0) {
        return (onlineStaffList || []).map((item) => ({
          ...item,
          is_online: true,
        }));
      }
      const next = prev.map((member) => ({
        ...member,
        is_online: onlineIds.has(String(member.id)),
      }));
      // Include any newly active online staff member not yet in the cached REST list
      const knownIds = new Set(next.map((m) => String(m.id)));
      for (const onlineMember of onlineStaffList || []) {
        if (!knownIds.has(String(onlineMember.id))) {
          next.push({ ...onlineMember, is_online: true });
        }
      }
      next.sort((a, b) => {
        if (a.is_online !== b.is_online) return a.is_online ? -1 : 1;
        return (a.full_name || a.username || '').localeCompare(b.full_name || b.username || '');
      });
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !token || user?.must_change_password) {
      setConnectionStatus('offline');
      setSupportStaff([]);
      hasConnectedOnceRef.current = false;
      return undefined;
    }

    const controller = new AbortController();
    fetchSupportStaff(controller.signal);

    let ws = null;
    let heartbeatTimer = null;
    let reconnectTimer = null;
    let retryDelay = INITIAL_RETRY_MS;
    let isDisposed = false;

    function clearTimers() {
      if (heartbeatTimer) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }

    function connect() {
      if (isDisposed) return;
      clearTimers();
      setConnectionStatus(hasConnectedOnceRef.current ? 'reconnecting' : 'connecting');

      const wsUrl = `${resolveWsBaseUrl()}/ws/live?token=${encodeURIComponent(token)}`;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setConnectionStatus('offline');
        return;
      }

      ws.onopen = () => {
        if (isDisposed) {
          ws.close();
          return;
        }
        const wasReconnect = hasConnectedOnceRef.current;
        hasConnectedOnceRef.current = true;
        retryDelay = INITIAL_RETRY_MS;
        setConnectionStatus('connected');

        heartbeatTimer = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, HEARTBEAT_INTERVAL_MS);

        if (wasReconnect) {
          fetchSupportStaff();
          reconnectListenersRef.current.forEach((cb) => {
            try {
              cb();
            } catch {
              // Keep other listeners running
            }
          });
        }
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (!payload || !payload.event) return;

          if (payload.event === 'presence_updated') {
            mergeOnlinePresence(payload.online_staff || []);
          } else if (
            payload.event === 'issue_created' ||
            payload.event === 'issue_updated' ||
            payload.event === 'issue_commented'
          ) {
            issueListenersRef.current.forEach((cb) => {
              try {
                cb(payload);
              } catch {
                // Keep other listeners running
              }
            });
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect scheduling
      };

      ws.onclose = (closeEvent) => {
        clearTimers();
        if (isDisposed) return;

        // 1008 Policy Violation indicates rejected auth token — stop hammering server
        if (closeEvent.code === 1008) {
          setConnectionStatus('offline');
          return;
        }

        setConnectionStatus('reconnecting');
        const delay = retryDelay;
        retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
        reconnectTimer = window.setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      isDisposed = true;
      controller.abort();
      clearTimers();
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [isAuthenticated, token, user?.must_change_password, fetchSupportStaff, mergeOnlinePresence]);

  const subscribeIssueEvents = useCallback((listener) => {
    issueListenersRef.current.add(listener);
    return () => {
      issueListenersRef.current.delete(listener);
    };
  }, []);

  const subscribeReconnect = useCallback((listener) => {
    reconnectListenersRef.current.add(listener);
    return () => {
      reconnectListenersRef.current.delete(listener);
    };
  }, []);

  const onlineCount = useMemo(
    () => supportStaff.filter((member) => member.is_online).length,
    [supportStaff]
  );

  const value = useMemo(
    () => ({
      connectionStatus,
      supportStaff,
      onlineCount,
      staffLoading,
      staffError,
      refreshSupportStaff: () => fetchSupportStaff(),
      subscribeIssueEvents,
      subscribeReconnect,
    }),
    [
      connectionStatus,
      supportStaff,
      onlineCount,
      staffLoading,
      staffError,
      fetchSupportStaff,
      subscribeIssueEvents,
      subscribeReconnect,
    ]
  );

  return <LiveStreamContext.Provider value={value}>{children}</LiveStreamContext.Provider>;
}

export function useLiveStream() {
  const ctx = useContext(LiveStreamContext);
  if (!ctx) {
    throw new Error('useLiveStream must be used within a LiveStreamProvider');
  }
  return ctx;
}
