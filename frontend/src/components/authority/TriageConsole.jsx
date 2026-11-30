import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MapContainer, TileLayer, LayersControl, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { api } from '../../services/api';
import { useNotification } from '../../context/NotificationContext';
import { useWebSocket } from '../../context/WebSocketContext';
import { CaseDrawer } from './CaseDrawer';
import {
  AlertTriangle,
  Search,
  RefreshCw,
  ShieldAlert,
  Eye,
  MapPin
} from 'lucide-react';

const URGENCY_COLORS = {
  critical: '#b91c1c',
  high: '#c2410c',
  medium: '#b45309',
  low: '#0369a1',
};

function makeClusterIcon(urgency, count) {
  const bg = URGENCY_COLORS[(urgency || 'low').toLowerCase()] || '#0369a1';
  return L.divIcon({
    className: 'cb-cluster-pin',
    html: `<div style="background:${bg};color:#fff;border:2px solid #fff;border-radius:9999px;width:34px;height:34px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${count}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function MapFitPoints({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points && points.length > 0) {
      const coords = points.map((p) => [p.lat, p.lng]);
      try {
        map.fitBounds(coords, { padding: [40, 40], maxZoom: 14 });
      } catch {
        // Ignore bounds errors
      }
    }
  }, [points, map]);
  return null;
}

export function TriageConsole() {
  const { addToast } = useNotification();
  const { isConnected, subscribe } = useWebSocket();

  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [includeDrill, setIncludeDrill] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');
  const [zoneFilter, setZoneFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedCase, setSelectedCase] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadCases = useCallback(async () => {
    try {
      setError(null);
      const data = await api.getTriageCases({ include_drill: includeDrill });
      setCases(data || []);
    } catch (err) {
      setError(err.message || 'Failed to load triage cases.');
    } finally {
      setLoading(false);
    }
  }, [includeDrill]);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  // WebSocket updates: minimal payload -> refetch via GET; 20s polling fallback if WS down
  useEffect(() => {
    const unsubCreated = subscribe('TRIAGE_CASE_CREATED', (data) => {
      if (data?.life_safety_flagged) {
        addToast(`LIFE-SAFETY CASE #${data.id} (${data.response_zone_name || 'Unzoned'})`, 'danger', 8000);
      }
      loadCases();
    });
    const unsubUpdated = subscribe('TRIAGE_CASE_UPDATED', () => {
      loadCases();
    });

    let pollTimer = null;
    if (!isConnected) {
      pollTimer = setInterval(() => {
        loadCases();
      }, 20000);
    }

    return () => {
      unsubCreated();
      unsubUpdated();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [isConnected, subscribe, loadCases, addToast]);

  const handleSaveCase = async (caseId, patchData) => {
    setSaving(true);
    try {
      const updated = await api.updateTriageCase(caseId, patchData);
      setCases((prev) => prev.map((c) => (c.id === caseId ? updated : c)));
      setSelectedCase(updated);
      addToast(`Triage case #${caseId} updated (${updated.status}).`, 'success');
    } catch (err) {
      addToast(err.message || 'Failed to update case.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const lifeSafetyCases = useMemo(
    () => cases.filter((c) => c.life_safety_flagged && c.status !== 'resolved'),
    [cases]
  );

  const needsReviewCases = useMemo(
    () => cases.filter((c) => c.status === 'needs_review'),
    [cases]
  );

  const uniqueZones = useMemo(() => {
    const set = new Set();
    cases.forEach((c) => {
      if (c.response_zone_name) set.add(c.response_zone_name);
    });
    return Array.from(set);
  }, [cases]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      const effUrgency = (c.final_urgency || c.urgency || '').toLowerCase();
      if (urgencyFilter && effUrgency !== urgencyFilter) return false;
      if (zoneFilter && c.response_zone_name !== zoneFilter) return false;
      if (q) {
        const hay = `${c.raw_text || ''} ${c.summary || ''} ${c.need_type || ''} ${c.response_zone_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cases, statusFilter, urgencyFilter, zoneFilter, searchQuery]);

  // Group coordinates by cluster_id (or rounded coords) for clustered pins
  const mapClusters = useMemo(() => {
    const groups = new Map();
    const rank = { critical: 0, high: 1, medium: 2, low: 3 };
    filteredCases.forEach((c) => {
      if (c.latitude == null || c.longitude == null) return;
      const key = c.cluster_id || `${c.latitude.toFixed(3)},${c.longitude.toFixed(3)}`;
      const existing = groups.get(key);
      const u = (c.final_urgency || c.urgency || 'low').toLowerCase();
      if (!existing) {
        groups.set(key, {
          key,
          lat: c.latitude,
          lng: c.longitude,
          urgency: u,
          cases: [c],
          primary: c,
        });
      } else {
        existing.cases.push(c);
        if ((rank[u] ?? 3) < (rank[existing.urgency] ?? 3)) {
          existing.urgency = u;
          existing.primary = c;
        }
      }
    });
    return Array.from(groups.values());
  }, [filteredCases]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Live region for new case announcements */}
      <div aria-live="polite" style={{ position: 'absolute', left: '-9999px' }}>
        {`${cases.length} triage cases loaded, ${lifeSafetyCases.length} active life-safety alerts.`}
      </div>

      {/* Persistent Red Life-Safety Banner */}
      {lifeSafetyCases.length > 0 && (
        <div
          role="alert"
          style={{
            background: 'var(--status-extreme-bg)',
            border: '2px solid var(--status-extreme)',
            color: 'var(--status-extreme)',
            borderRadius: 'var(--radius-md)',
            padding: '0.9rem 1.1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, marginBottom: '0.45rem' }}>
            <ShieldAlert size={20} aria-hidden="true" />
            <span>IMMEDIATE LIFE-SAFETY CASES ({lifeSafetyCases.length})</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {lifeSafetyCases.map((lc) => (
              <button
                key={lc.id}
                type="button"
                className="btn btn-danger btn-sm cb-touch-target"
                onClick={() => setSelectedCase(lc)}
              >
                Case #{lc.id}: {lc.response_zone_name || 'Unzoned'} ({(lc.life_safety_terms || []).join(', ') || 'critical'})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Needs Human Review Lane */}
      {needsReviewCases.length > 0 && (
        <div className="card" style={{ padding: '1rem', border: '1px solid var(--status-moderate-border)', background: 'var(--status-moderate-bg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, color: 'var(--status-moderate)', marginBottom: '0.5rem' }}>
            <AlertTriangle size={18} aria-hidden="true" />
            <span>Needs Human Review ({needsReviewCases.length}) — Low AI Confidence</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {needsReviewCases.map((nr) => (
              <button
                key={nr.id}
                type="button"
                className="btn btn-outline btn-sm cb-touch-target"
                style={{ background: '#ffffff' }}
                onClick={() => setSelectedCase(nr)}
              >
                Case #{nr.id} ({Math.round((nr.confidence || 0) * 100)}% conf) — {nr.summary.slice(0, 45)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filters & Controls */}
      <div className="card" style={{ padding: '1rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <div>
            <label className="form-label" htmlFor="triage-search">Search</label>
            <div style={{ position: 'relative' }}>
              <input
                id="triage-search"
                type="text"
                className="form-input cb-touch-target"
                placeholder="Search text, need, zone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="form-label" htmlFor="triage-filter-status">Status</label>
            <select id="triage-filter-status" className="form-select cb-touch-target" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="received">Received</option>
              <option value="needs_review">Needs Review</option>
              <option value="triaged">Triaged</option>
              <option value="assigned">Assigned</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="triage-filter-urgency">Urgency</label>
            <select id="triage-filter-urgency" className="form-select cb-touch-target" value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value)}>
              <option value="">All Urgencies</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="triage-filter-zone">Response Zone</label>
            <select id="triage-filter-zone" className="form-select cb-touch-target" value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)}>
              <option value="">All Zones</option>
              {uniqueZones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', fontWeight: 600, minHeight: 44, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeDrill}
                onChange={(e) => setIncludeDrill(e.target.checked)}
              />
              <span>Show Drill Cases</span>
            </label>
            <button type="button" className="btn btn-outline btn-sm cb-touch-target" onClick={loadCases} aria-label="Refresh triage cases">
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Clustered Leaflet Map */}
      <div className="card" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: '0.6rem' }}>
          <MapPin size={18} color="var(--color-terracotta)" aria-hidden="true" />
          <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--color-espresso-dark)' }}>
            Clustered Triage Map ({mapClusters.length} cluster{mapClusters.length !== 1 ? 's' : ''})
          </h4>
        </div>
        <div style={{ height: '320px', borderRadius: 'var(--radius-sm)', overflow: 'hidden', border: '1px solid var(--border-light)' }}>
          <MapContainer center={[25.61, 85.12]} zoom={11} maxZoom={19} style={{ width: '100%', height: '100%' }} scrollWheelZoom={true}>
            <LayersControl position="topright">
              <LayersControl.BaseLayer checked name="Detailed Street Map">
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
              </LayersControl.BaseLayer>
              <LayersControl.BaseLayer name="Satellite Imagery">
                <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" maxZoom={19} />
              </LayersControl.BaseLayer>
            </LayersControl>
            <MapFitPoints points={mapClusters} />
            {mapClusters.map((cl) => (
              <Marker
                key={cl.key}
                position={[cl.lat, cl.lng]}
                icon={makeClusterIcon(cl.urgency, cl.cases.length)}
                eventHandlers={{
                  click: () => setSelectedCase(cl.primary),
                }}
              >
                <Popup>
                  <div style={{ minWidth: 180 }}>
                    <strong>{cl.primary.response_zone_name || 'Unzoned Area'}</strong>
                    <div style={{ fontSize: '0.8rem', marginTop: 4 }}>
                      {cl.cases.length} case(s) • Highest urgency: {cl.urgency}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ marginTop: 6, width: '100%' }}
                      onClick={() => setSelectedCase(cl.primary)}
                    >
                      Open Case #{cl.primary.id}
                    </button>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>

      {/* Urgency-Sorted Queue Table */}
      <div className="card" style={{ padding: '1rem', overflowX: 'auto' }}>
        {loading ? (
          <div className="cb-skeleton" style={{ height: 140, width: '100%' }} />
        ) : error ? (
          <div role="alert" style={{ padding: '1rem', color: 'var(--status-extreme)' }}>
            <p>{error}</p>
            <button type="button" className="btn btn-outline btn-sm cb-touch-target" onClick={loadCases}>Retry</button>
          </div>
        ) : filteredCases.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            No triage cases match the current filters.
          </div>
        ) : (
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }} aria-label="Triage queue table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Need Type</th>
                <th>Urgency</th>
                <th>Cluster</th>
                <th>Zone</th>
                <th>Confidence</th>
                <th>Status</th>
                <th>Time</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredCases.map((c) => {
                const effNeed = c.final_need_type || c.need_type;
                const effUrgency = c.final_urgency || c.urgency;
                return (
                  <tr
                    key={c.id}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setSelectedCase(c);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <strong>#{c.id}</strong>
                      {c.life_safety_flagged && <span className="badge badge-extreme" style={{ marginLeft: 6, fontSize: '0.66rem' }}>LIFE SAFETY</span>}
                      {c.is_drill && <span className="badge badge-moderate" style={{ marginLeft: 6, fontSize: '0.66rem' }}>DRILL</span>}
                    </td>
                    <td>{effNeed}</td>
                    <td>
                      <span className={`badge ${effUrgency === 'critical' ? 'badge-extreme' : effUrgency === 'high' ? 'badge-severe' : 'badge-standard'}`}>
                        {effUrgency}
                      </span>
                    </td>
                    <td>{c.duplicate_count}</td>
                    <td>{c.response_zone_name || 'Unzoned'}</td>
                    <td>{Math.round((c.confidence || 0) * 100)}%</td>
                    <td>{c.status.replace('_', ' ')}</td>
                    <td style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                      {c.created_at ? new Date(c.created_at).toLocaleString() : '—'}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm cb-touch-target"
                        onClick={() => setSelectedCase(c)}
                        aria-label={`Inspect triage case ${c.id}`}
                      >
                        <Eye size={14} aria-hidden="true" />
                        <span>Review</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <CaseDrawer
        triageCase={selectedCase}
        onClose={() => setSelectedCase(null)}
        onSave={handleSaveCase}
        saving={saving}
      />
    </div>
  );
}
