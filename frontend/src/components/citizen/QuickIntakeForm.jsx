import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { useWebSocket } from '../../context/WebSocketContext';
import { LocationPicker } from '../common/LocationPicker';
import { VoiceRecorderControl } from './VoiceRecorderControl';
import {
  PhoneCall,
  Send,
  WifiOff,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';

const OFFLINE_QUEUE_KEY = 'crisisbridge_offline_intake_queue';
const EMERGENCY_NUMBER = import.meta.env.VITE_EMERGENCY_NUMBER || '112';

const LIFE_SAFETY_HINT_REGEX =
  /\b(trapped|drowning|drown|bleeding|blood|fire|burning|collapse|collapsed|unconscious|swept away|electrocuted|fasa|doob|khoon|aag|behosh)\b|फंसा|फंसे|डूब|खून|आग|ढह|गिर गया|बेहोश/i;

const TRACKER_STEPS = [
  { id: 'received', label: 'Received' },
  { id: 'triaged', label: 'Triaged' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'resolved', label: 'Resolved' },
];

function getStepIndex(status) {
  const s = (status || '').toLowerCase();
  if (s === 'resolved') return 3;
  if (s === 'assigned') return 2;
  if (s === 'triaged' || s === 'needs_review') return 1;
  return 0;
}

function readOfflineQueue() {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items) {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function QuickIntakeForm({ initialMode = 'help' }) {
  const { user } = useAuth();
  const { addToast } = useNotification();
  const { isConnected, subscribe } = useWebSocket();

  const [text, setText] = useState('');
  const [language, setLanguage] = useState(user?.preferred_language === 'hi' ? 'hi' : 'en');
  const [locationData, setLocationData] = useState({
    location_name: user?.location_name || '',
    latitude: user?.latitude ?? null,
    longitude: user?.longitude ?? null,
    is_confirmed: Boolean(user?.latitude && user?.longitude && user?.location_name),
  });
  const [showLocationPicker, setShowLocationPicker] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [retrySeconds, setRetrySeconds] = useState(0);

  const [offlineQueue, setOfflineQueue] = useState(() => readOfflineQueue());
  const [myReports, setMyReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [reportsError, setReportsError] = useState(null);
  const [selectedReport, setSelectedReport] = useState(null);

  const hasLifeSafetyHint = LIFE_SAFETY_HINT_REGEX.test(text);

  const loadMyReports = useCallback(async () => {
    try {
      setReportsError(null);
      const list = await api.getMyQuickReports();
      setMyReports(list || []);
    } catch (err) {
      setReportsError(err.message || 'Could not load your report statuses.');
    } finally {
      setLoadingReports(false);
    }
  }, []);

  const handleSelectReport = async (id) => {
    try {
      const detail = await api.getMyQuickReportDetail(id);
      setSelectedReport(detail);
    } catch {
      // Fallback to list item if offline
    }
  };

  // Flush offline queue when back online
  const flushOfflineQueue = useCallback(async () => {
    const current = readOfflineQueue();
    if (current.length === 0 || !navigator.onLine) return;

    const remaining = [];
    let sentCount = 0;
    for (const item of current) {
      try {
        await api.submitQuickIntake(item);
        sentCount += 1;
      } catch (err) {
        if (err.status && err.status >= 400 && err.status < 500) {
          // 4xx validation error -> drop from queue and surface error
          addToast(`Queued report rejected: ${err.message}`, 'danger');
        } else {
          remaining.push(item);
        }
      }
    }
    writeOfflineQueue(remaining);
    setOfflineQueue(remaining);
    if (sentCount > 0) {
      addToast(`Sent ${sentCount} queued report(s) now that you are back online.`, 'success');
      loadMyReports();
    }
  }, [addToast, loadMyReports]);

  useEffect(() => {
    loadMyReports();
    flushOfflineQueue();

    const onOnline = () => flushOfflineQueue();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [loadMyReports, flushOfflineQueue]);

  // WebSocket live status updates + 15s polling fallback when WS is down
  useEffect(() => {
    const unsub = subscribe('TRIAGE_STATUS_UPDATED', (data) => {
      if (!data?.id) return;
      setMyReports((prev) =>
        prev.map((r) => (r.id === data.id ? { ...r, status: data.status } : r))
      );
      setSelectedReport((prev) =>
        prev && prev.id === data.id ? { ...prev, status: data.status } : prev
      );
      addToast(`Report #${data.id} status updated to: ${data.status}`, 'info');
    });

    let pollTimer = null;
    if (!isConnected) {
      pollTimer = setInterval(() => {
        loadMyReports();
      }, 15000);
    }

    return () => {
      unsub();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [isConnected, subscribe, loadMyReports, addToast]);

  useEffect(() => {
    if (retrySeconds <= 0) return;
    const t = setTimeout(() => setRetrySeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [retrySeconds]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length < 3) {
      setErrorMsg('Please describe what is happening (at least 3 characters).');
      return;
    }

    setErrorMsg(null);
    const clientRequestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      text: trimmed,
      language,
      latitude: locationData.latitude,
      longitude: locationData.longitude,
      client_request_id: clientRequestId,
    };

    if (!navigator.onLine) {
      const nextQueue = [...offlineQueue, { ...payload, queued_at: new Date().toISOString() }];
      writeOfflineQueue(nextQueue);
      setOfflineQueue(nextQueue);
      setText('');
      addToast("You are offline. Report saved — will send when you're back online.", 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.submitQuickIntake(payload);
      setText('');
      addToast(`Report #${created.id} received.`, 'success');
      await loadMyReports();
      setSelectedReport({
        id: created.id,
        status: created.status,
        created_at: created.created_at,
        response_zone_name: created.response_zone_name,
        text: trimmed,
      });
    } catch (err) {
      // Never queue 4xx errors
      if (err.status === 429) {
        setRetrySeconds(60);
        setErrorMsg('Too many reports sent. Please wait 60 seconds before trying again.');
      } else if (err.status === 413) {
        setErrorMsg('Your report is too large. Please shorten the text and try again.');
      } else if (err.status && err.status >= 400 && err.status < 500) {
        setErrorMsg(err.message || 'Please check your report details and try again.');
      } else {
        // Network error -> queue offline
        const nextQueue = [...offlineQueue, { ...payload, queued_at: new Date().toISOString() }];
        writeOfflineQueue(nextQueue);
        setOfflineQueue(nextQueue);
        setText('');
        addToast("Network unavailable. Report saved — will send when you're back online.", 'warning');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Static Configurable Emergency Notice (Stronger style on client-side life-safety keyword hint) */}
      <div
        role={hasLifeSafetyHint ? 'alert' : 'note'}
        style={{
          padding: '0.9rem 1rem',
          borderRadius: 'var(--radius-md)',
          background: hasLifeSafetyHint ? 'var(--status-extreme-bg)' : 'var(--status-moderate-bg)',
          border: `1.5px solid ${hasLifeSafetyHint ? 'var(--status-extreme)' : 'var(--status-moderate-border)'}`,
          color: hasLifeSafetyHint ? 'var(--status-extreme)' : 'var(--status-moderate)',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
          fontWeight: hasLifeSafetyHint ? 700 : 600,
          fontSize: '0.9rem',
        }}
      >
        <PhoneCall size={20} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <div>
          If someone is in immediate danger, call <strong>{EMERGENCY_NUMBER}</strong>. Submitting this report does not automatically dispatch help.
        </div>
      </div>

      {/* Quick Intake Form */}
      <form onSubmit={handleSubmit} className="card" style={{ padding: '1.25rem' }} aria-label="Quick help or incident intake form">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--color-espresso-dark)', margin: '0 0 0.35rem 0' }}>
          {initialMode === 'report' ? 'Report what you see' : 'Tell us what help you need'}
        </h3>
        <p style={{ margin: '0 0 0.85rem 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          Submitted requests go directly to the <strong>Authority Triage Console</strong> for review. Speak or type, then review your text before sending.
        </p>

        <div className="form-group">
          <label className="form-label">
            Voice Input (Optional)
          </label>
          <VoiceRecorderControl
            compact
            autoFocusButton={initialMode === 'voice'}
            buttonLabel="Record Voice Message"
            onTranscript={(transcript) => {
              setText((prev) => (prev.trim() ? `${prev.trim()}\n${transcript}` : transcript));
              setErrorMsg(null);
            }}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="quick-intake-language">
            Language / भाषा
          </label>
          <select
            id="quick-intake-language"
            className="form-select cb-touch-target"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="en">English</option>
            <option value="hi">हिंदी (Hindi)</option>
          </select>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="quick-intake-text">
            Describe the situation *
          </label>
          <textarea
            id="quick-intake-text"
            className="form-textarea"
            rows={4}
            maxLength={4000}
            placeholder={
              language === 'hi'
                ? 'उदाहरण: हमारे घर के बाहर पानी भर गया है, 4 लोगों को मदद चाहिए...'
                : 'e.g., Road flooded near market, 4 people need drinking water or evacuation...'
            }
            value={text}
            onChange={(e) => setText(e.target.value)}
            required
          />
        </div>

        {/* Location Summary + Optional Map Edit */}
        <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-light)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.86rem', color: 'var(--color-espresso-dark)' }}>
              <MapPin size={16} color="var(--color-terracotta)" aria-hidden="true" />
              <span>
                <strong>Location:</strong>{' '}
                {locationData.location_name || (locationData.latitude ? `${locationData.latitude.toFixed(4)}, ${locationData.longitude.toFixed(4)}` : 'Not set')}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm cb-touch-target"
              onClick={() => setShowLocationPicker((v) => !v)}
            >
              {showLocationPicker ? 'Hide Map' : 'Confirm / Edit Pin'}
            </button>
          </div>
          {showLocationPicker && (
            <div style={{ marginTop: '0.75rem' }}>
              <LocationPicker
                value={locationData}
                onChange={(loc) => setLocationData(loc)}
                required={false}
                title="Confirm or adjust report location"
              />
            </div>
          )}
        </div>

        {errorMsg && (
          <div role="alert" style={{ marginBottom: '0.85rem', padding: '0.7rem 0.9rem', borderRadius: 6, background: 'var(--status-extreme-bg)', border: '1px solid var(--status-extreme-border)', color: 'var(--status-extreme)', fontSize: '0.85rem', fontWeight: 600 }}>
            {retrySeconds > 0 ? `${errorMsg} (${retrySeconds}s)` : errorMsg}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary cb-touch-target"
          disabled={submitting || retrySeconds > 0 || text.trim().length < 3}
          style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <Send size={16} aria-hidden="true" />
          <span>{submitting ? 'Sending...' : 'Send Report'}</span>
        </button>
      </form>

      {/* Offline Queue Display */}
      {offlineQueue.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="card"
          style={{ padding: '1rem', border: '1px solid var(--status-moderate-border)', background: 'var(--status-moderate-bg)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--status-moderate)', fontWeight: 700, marginBottom: '0.5rem' }}>
            <WifiOff size={18} aria-hidden="true" />
            <span>Queued Offline ({offlineQueue.length}) — will send when you&apos;re back online</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.84rem', color: 'var(--color-espresso-base)' }}>
            {offlineQueue.map((item) => (
              <li key={item.client_request_id} style={{ marginBottom: 4 }}>
                {item.text.slice(0, 90)}{item.text.length > 90 ? '...' : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Citizen Live Status Tracker */}
      <div className="card" style={{ padding: '1.25rem' }} aria-live="polite">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: '0.85rem' }}>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--color-espresso-dark)' }}>
            Your Report Status Tracker
          </h4>
          <button
            type="button"
            className="btn btn-outline btn-sm cb-touch-target"
            onClick={loadMyReports}
            aria-label="Refresh my report statuses"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {loadingReports ? (
          <div className="cb-skeleton" style={{ height: 64, width: '100%' }} />
        ) : reportsError ? (
          <div role="alert" style={{ fontSize: '0.85rem', color: 'var(--status-extreme)' }}>
            {reportsError}
          </div>
        ) : myReports.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            No quick reports submitted yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {myReports.map((rep) => {
              const activeIdx = getStepIndex(rep.status);
              const isSelected = selectedReport?.id === rep.id;
              return (
                <div
                  key={rep.id}
                  style={{
                    padding: '0.85rem',
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${isSelected ? 'var(--color-terracotta)' : 'var(--border-light)'}`,
                    background: 'var(--bg-surface-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm cb-touch-target"
                      onClick={() => handleSelectReport(rep.id)}
                      style={{ fontWeight: 700 }}
                    >
                      Report #{rep.id}
                    </button>
                    <span className="badge badge-standard" style={{ textTransform: 'capitalize' }}>
                      {rep.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p style={{ margin: '0 0 0.6rem 0', fontSize: '0.86rem', color: 'var(--color-espresso-base)' }}>
                    {rep.text}
                  </p>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                    {rep.response_zone_name ? `Zone: ${rep.response_zone_name} • ` : ''}
                    {rep.created_at ? new Date(rep.created_at).toLocaleString() : ''}
                  </div>

                  {/* 4-Step Progress Bar: Received -> Triaged -> Assigned -> Resolved */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }} role="list" aria-label={`Progress for report ${rep.id}`}>
                    {TRACKER_STEPS.map((st, idx) => {
                      const done = idx <= activeIdx;
                      return (
                        <div
                          key={st.id}
                          role="listitem"
                          style={{
                            textAlign: 'center',
                            padding: '0.35rem 0.25rem',
                            borderRadius: 4,
                            fontSize: '0.74rem',
                            fontWeight: done ? 700 : 500,
                            background: done ? 'var(--status-stable-bg)' : '#ffffff',
                            color: done ? 'var(--status-stable)' : 'var(--text-muted)',
                            border: `1px solid ${done ? 'var(--status-stable-border)' : 'var(--border-light)'}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 4,
                          }}
                        >
                          {done ? <CheckCircle2 size={12} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
                          <span>{st.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
