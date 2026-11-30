import React, { useState, useEffect } from 'react';
import { X, AlertTriangle, Sparkles, CheckCircle2, Save } from 'lucide-react';

const NEED_TYPES = ['rescue', 'medical', 'shelter', 'food_water', 'evacuation', 'hazard_report', 'other'];
const URGENCIES = ['critical', 'high', 'medium', 'low'];
const STATUSES = ['received', 'needs_review', 'triaged', 'assigned', 'resolved'];

export function CaseDrawer({ triageCase, onClose, onSave, saving = false }) {
  const [finalNeedType, setFinalNeedType] = useState('');
  const [finalUrgency, setFinalUrgency] = useState('');
  const [status, setStatus] = useState('triaged');
  const [assignedTo, setAssignedTo] = useState('');
  const [authorityNotes, setAuthorityNotes] = useState('');

  useEffect(() => {
    if (triageCase) {
      setFinalNeedType(triageCase.final_need_type || triageCase.need_type || 'other');
      setFinalUrgency(triageCase.final_urgency || triageCase.urgency || 'medium');
      setStatus(triageCase.status || 'triaged');
      setAssignedTo(triageCase.assigned_to || '');
      setAuthorityNotes(triageCase.authority_notes || '');
    }
  }, [triageCase]);

  useEffect(() => {
    if (!triageCase) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triageCase, onClose]);

  if (!triageCase) return null;

  const handleAction = (overrideStatus = null) => {
    onSave(triageCase.id, {
      status: overrideStatus || status,
      final_need_type: finalNeedType,
      final_urgency: finalUrgency,
      assigned_to: assignedTo.trim() || null,
      authority_notes: authorityNotes.trim() || null,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Triage Case #${triageCase.id} Details`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(34, 18, 12, 0.45)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(960px, 100vw)',
          height: '100%',
          background: 'var(--bg-surface-card)',
          overflowY: 'auto',
          padding: '1.25rem',
          boxShadow: 'var(--shadow-xl)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--color-espresso-dark)' }}>
              Triage Case #{triageCase.id}
            </h3>
            {triageCase.life_safety_flagged && (
              <span className="badge badge-extreme" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <AlertTriangle size={12} aria-hidden="true" />
                <span>LIFE SAFETY</span>
              </span>
            )}
            {triageCase.is_drill && (
              <span className="badge badge-moderate">DRILL</span>
            )}
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm cb-touch-target"
            onClick={onClose}
            aria-label="Close case drawer"
          >
            <X size={16} aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        {/* Three-Column Layout: Raw Input | AI Fields | Editable Final Fields */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
          {/* Column 1: Raw Citizen Text */}
          <div style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-light)', borderRadius: 8, padding: '0.9rem' }}>
            <strong style={{ display: 'block', fontSize: '0.85rem', color: 'var(--color-espresso-dark)', marginBottom: 6 }}>
              1. Raw Citizen Input
            </strong>
            <p style={{ fontSize: '0.88rem', color: 'var(--color-espresso-base)', whiteSpace: 'pre-wrap', margin: '0 0 0.75rem 0' }}>
              {triageCase.raw_text || triageCase.summary}
            </p>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span><strong>Zone:</strong> {triageCase.response_zone_name || 'Unmatched'}</span>
              <span><strong>Language:</strong> {triageCase.language}</span>
              <span><strong>Cluster:</strong> {triageCase.cluster_id} ({triageCase.duplicate_count} report{triageCase.duplicate_count !== 1 ? 's' : ''})</span>
              {triageCase.latitude != null && (
                <span><strong>Coords:</strong> {triageCase.latitude.toFixed(5)}, {triageCase.longitude.toFixed(5)}</span>
              )}
            </div>
          </div>

          {/* Column 2: AI Structured Fields */}
          <div style={{ background: '#ffffff', border: '1px solid var(--color-terracotta-border)', borderRadius: 8, padding: '0.9rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
              <strong style={{ fontSize: '0.85rem', color: 'var(--color-terracotta)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={14} aria-hidden="true" />
                <span>2. AI Extracted Fields</span>
              </strong>
              <span className="badge badge-minor" style={{ fontSize: '0.68rem' }}>
                {triageCase.ai_label || 'AI-generated, review required'}
              </span>
            </div>

            {triageCase.is_fallback && (
              <div style={{ fontSize: '0.76rem', background: 'var(--status-moderate-bg)', color: 'var(--status-moderate)', padding: '0.4rem 0.6rem', borderRadius: 4, marginBottom: 8 }}>
                Deterministic triage fallback used ({triageCase.model_used}).
              </div>
            )}

            <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div><strong>AI Need Type:</strong> {triageCase.need_type}</div>
              <div><strong>AI Urgency:</strong> {triageCase.urgency}</div>
              <div><strong>People Affected:</strong> {triageCase.people_affected}</div>
              <div><strong>Hazard Visible:</strong> {triageCase.hazard_visible || 'None detected'}</div>
              <div><strong>Confidence:</strong> {Math.round((triageCase.confidence || 0) * 100)}%</div>
              <div><strong>Model:</strong> {triageCase.model_used}</div>
              <div style={{ marginTop: 4 }}>
                <strong>Summary:</strong>
                <div style={{ fontSize: '0.8rem', background: 'var(--bg-surface-subtle)', padding: '0.45rem', borderRadius: 4, marginTop: 2 }}>
                  {triageCase.summary}
                </div>
              </div>
            </div>
          </div>

          {/* Column 3: Editable Authority Final Fields */}
          <div style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-medium)', borderRadius: 8, padding: '0.9rem' }}>
            <strong style={{ display: 'block', fontSize: '0.85rem', color: 'var(--color-espresso-dark)', marginBottom: 8 }}>
              3. Authority Final Decision
            </strong>

            <div className="form-group" style={{ marginBottom: '0.65rem' }}>
              <label className="form-label" htmlFor="drawer-final-need">Final Need Type</label>
              <select id="drawer-final-need" className="form-select cb-touch-target" value={finalNeedType} onChange={(e) => setFinalNeedType(e.target.value)}>
                {NEED_TYPES.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: '0.65rem' }}>
              <label className="form-label" htmlFor="drawer-final-urgency">Final Urgency</label>
              <select id="drawer-final-urgency" className="form-select cb-touch-target" value={finalUrgency} onChange={(e) => setFinalUrgency(e.target.value)}>
                {URGENCIES.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: '0.65rem' }}>
              <label className="form-label" htmlFor="drawer-status">Status</label>
              <select id="drawer-status" className="form-select cb-touch-target" value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: '0.65rem' }}>
              <label className="form-label" htmlFor="drawer-assigned-to">Assigned Team / Unit</label>
              <input
                id="drawer-assigned-to"
                type="text"
                className="form-input cb-touch-target"
                placeholder="e.g. NDRF Boat Team 2"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="drawer-notes">Authority Notes</label>
              <textarea
                id="drawer-notes"
                className="form-textarea"
                rows={3}
                value={authorityNotes}
                onChange={(e) => setAuthorityNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap', borderTop: '1px solid var(--border-light)', paddingTop: '0.85rem' }}>
          <button
            type="button"
            className="btn btn-outline cb-touch-target"
            disabled={saving}
            onClick={() => handleAction(null)}
          >
            <Save size={15} aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
          <button
            type="button"
            className="btn btn-primary cb-touch-target"
            disabled={saving}
            onClick={() => handleAction('assigned')}
          >
            <span>Mark Assigned</span>
          </button>
          <button
            type="button"
            className="btn btn-success cb-touch-target"
            disabled={saving}
            onClick={() => handleAction('resolved')}
          >
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>Mark Resolved</span>
          </button>
        </div>
      </div>
    </div>
  );
}
