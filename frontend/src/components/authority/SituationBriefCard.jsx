import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api';
import { Sparkles, RefreshCw, AlertTriangle, Info } from 'lucide-react';

export function SituationBriefCard() {
  const [includeDrill, setIncludeDrill] = useState(false);
  const [brief, setBrief] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadBrief = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getSituationBrief(includeDrill);
      setBrief(data);
    } catch (err) {
      setError(err.message || 'Failed to load AI situation brief.');
    } finally {
      setLoading(false);
    }
  }, [includeDrill]);

  useEffect(() => {
    loadBrief();
  }, [loadBrief]);

  return (
    <section className="card" style={{ padding: '1.15rem', marginBottom: '1.25rem' }} aria-label="AI Situation Brief">
      {includeDrill && (
        <div
          role="status"
          style={{
            background: 'var(--status-moderate-bg)',
            border: '1.5px solid var(--status-moderate)',
            color: 'var(--status-moderate)',
            borderRadius: 'var(--radius-sm)',
            padding: '0.55rem 0.85rem',
            marginBottom: '0.85rem',
            fontWeight: 800,
            fontSize: '0.84rem',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertTriangle size={16} aria-hidden="true" />
          <span>DRILL DATA SHOWN — Synthetic drill cases are included in the brief and metrics below.</span>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Sparkles size={18} color="var(--color-terracotta)" aria-hidden="true" />
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--color-espresso-dark)' }}>
            Operational Situation Brief
          </h3>
          <span className="badge badge-minor" style={{ fontSize: '0.7rem' }}>
            {brief?.ai_label || 'AI-generated, review required'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', fontWeight: 600, minHeight: 44, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeDrill}
              onChange={(e) => setIncludeDrill(e.target.checked)}
            />
            <span>Include Drill Data</span>
          </label>
          <button
            type="button"
            className="btn btn-outline btn-sm cb-touch-target"
            onClick={loadBrief}
            disabled={loading}
            aria-label="Refresh situation brief"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div>
          <div className="cb-skeleton" style={{ height: 18, width: '75%', marginBottom: 8 }} />
          <div className="cb-skeleton" style={{ height: 42, width: '100%' }} />
        </div>
      ) : error ? (
        <div role="alert" style={{ color: 'var(--status-extreme)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm cb-touch-target" onClick={loadBrief}>Retry</button>
        </div>
      ) : brief && (
        <div>
          {brief.is_fallback && (
            <div style={{ fontSize: '0.78rem', color: 'var(--status-moderate)', background: 'var(--status-moderate-bg)', padding: '0.45rem 0.7rem', borderRadius: 4, marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Info size={14} aria-hidden="true" />
              <span>Deterministic brief template used ({brief.model_used}).</span>
            </div>
          )}

          <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.92rem', color: 'var(--color-espresso-base)', lineHeight: 1.55 }}>
            {brief.narrative}
          </p>

          {brief.metrics && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
              <span className="badge badge-standard">Active Warnings: {brief.metrics.active_warnings}</span>
              <span className="badge badge-standard">Avg WTA: {brief.metrics.average_wta_score}</span>
              <span className="badge badge-standard">Open Triage: {brief.metrics.triage_open_cases}</span>
              <span className={`badge ${brief.metrics.triage_life_safety_open > 0 ? 'badge-extreme' : 'badge-stable'}`}>
                Life-Safety Open: {brief.metrics.triage_life_safety_open}
              </span>
              <span className="badge badge-moderate">Needs Review: {brief.metrics.triage_needs_review}</span>
            </div>
          )}

          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            Model: {brief.model_used} &bull; Updated: {brief.generated_at ? new Date(brief.generated_at).toLocaleString() : '—'}
          </div>
        </div>
      )}
    </section>
  );
}
