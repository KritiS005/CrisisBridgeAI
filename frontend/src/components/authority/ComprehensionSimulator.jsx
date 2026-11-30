import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useNotification } from '../../context/NotificationContext';
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Edit3,
  Check,
  X,
  ShieldAlert,
  Info
} from 'lucide-react';

function ScoreGaugeSVG({ score }) {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const offset = circumference - (clamped / 100) * circumference;
  const strokeColor =
    clamped >= 80
      ? 'var(--status-stable)'
      : clamped >= 55
        ? 'var(--status-moderate)'
        : 'var(--status-extreme)';

  return (
    <svg
      width="92"
      height="92"
      viewBox="0 0 92 92"
      role="img"
      aria-label={`Comprehension score ${clamped} out of 100`}
      style={{ flexShrink: 0 }}
    >
      <circle
        cx="46"
        cy="46"
        r={radius}
        fill="none"
        stroke="var(--border-light)"
        strokeWidth="8"
      />
      <circle
        cx="46"
        cy="46"
        r={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth="8"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 46 46)"
      />
      <text
        x="46"
        y="46"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="18"
        fontWeight="800"
        fill="var(--color-espresso-dark)"
      >
        {clamped}
      </text>
    </svg>
  );
}

function HighlightPhrase({ text, phrase }) {
  if (!phrase || !text) return <span>{text}</span>;
  const idx = text.toLowerCase().indexOf(phrase.toLowerCase());
  if (idx === -1) return <span>{text}</span>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + phrase.length);
  const after = text.slice(idx + phrase.length);
  return (
    <span>
      {before}
      <mark className="comp-mark-risk">{match}</mark>
      {after}
    </span>
  );
}

function HighlightDiff({ text, terms, className }) {
  if (!text || !terms || terms.length === 0) return <span>{text}</span>;
  const validTerms = terms.filter((t) => t && t.length > 1);
  if (validTerms.length === 0) return <span>{text}</span>;
  const escaped = validTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return (
    <span>
      {parts.map((part, i) => {
        const isMatch = validTerms.some((t) => t.toLowerCase() === part.toLowerCase());
        return isMatch ? (
          <mark key={i} className={className}>
            {part}
          </mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        );
      })}
    </span>
  );
}

export function ComprehensionSimulator({
  warningText,
  language = 'en',
  zoneId = null,
  affectedRegion = '',
  disasterType = '',
  warningTitle = '',
  onApplyDraft,
  onMetaChange,
}) {
  const { addToast } = useNotification();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [retrySeconds, setRetrySeconds] = useState(0);

  const [beforeResult, setBeforeResult] = useState(null);
  const [afterResult, setAfterResult] = useState(null);
  const [testedText, setTestedText] = useState('');
  const [afterTestedText, setAfterTestedText] = useState('');

  // Per-suggestion state: { [idx]: 'accepted' | 'ignored' | 'editing' }
  const [suggestionStates, setSuggestionStates] = useState({});
  const [editingIdx, setEditingIdx] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [acceptedRewritePendingRetest, setAcceptedRewritePendingRetest] = useState(false);

  const activeResult = afterResult || beforeResult;
  const isStale = Boolean(
    activeResult &&
      warningText.trim() !== (afterResult ? afterTestedText : testedText).trim()
  );

  // Rate-limit countdown timer
  useEffect(() => {
    if (retrySeconds <= 0) return;
    const timer = setTimeout(() => setRetrySeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [retrySeconds]);

  // Notify parent whenever test metadata or staleness changes
  useEffect(() => {
    if (!onMetaChange) return;
    if (!beforeResult) {
      onMetaChange(null);
      return;
    }
    const beforeStale = warningText.trim() !== testedText.trim() && !afterResult;
    const afterStale = afterResult ? warningText.trim() !== afterTestedText.trim() : false;
    onMetaChange({
      testId: beforeStale ? null : beforeResult.test_id,
      testIdAfter: afterResult && !afterStale ? afterResult.test_id : null,
      beforeResult,
      afterResult,
      isStale,
    });
  }, [beforeResult, afterResult, testedText, afterTestedText, warningText, isStale, onMetaChange]);

  const runTest = async (isRetest = false) => {
    const trimmed = (warningText || '').trim();
    if (trimmed.length < 5) return;

    setLoading(true);
    setError(null);
    try {
      const data = await api.testWarningComprehension({
        warning_text: trimmed,
        language,
        zone_id: zoneId,
        affected_region: (affectedRegion || '').trim() || null,
        disaster_type: (disasterType || '').trim() || null,
        title: (warningTitle || '').trim() || null,
      });

      if (isRetest && beforeResult) {
        setAfterResult(data);
        setAfterTestedText(trimmed);
        setAcceptedRewritePendingRetest(false);
        addToast(`Retest complete — score updated to ${data.score}/100.`, 'success');
      } else {
        setBeforeResult(data);
        setTestedText(trimmed);
        setAfterResult(null);
        setAfterTestedText('');
        setSuggestionStates({});
        setAcceptedRewritePendingRetest(false);
        addToast(`Comprehension test complete — score ${data.score}/100.`, 'info');
      }
      setEditingIdx(null);
    } catch (err) {
      if (err.status === 429) {
        setRetrySeconds(60);
        setError('Rate limit reached. Please try again in 60 seconds.');
      } else {
        setError(err.message || 'Failed to run comprehension test.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptSuggestion = (idx, change) => {
    if (!activeResult || !activeResult.grounding_passed) return;
    let updated = warningText;
    if (change) {
      const escaped = change.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      updated = warningText.replace(new RegExp(escaped, 'gi'), change.to);
    } else {
      updated = activeResult.rewrite.text;
    }
    setSuggestionStates((prev) => ({ ...prev, [idx]: 'accepted' }));
    setAcceptedRewritePendingRetest(true);
    if (onApplyDraft) onApplyDraft(updated);
    addToast('Copied suggestion into draft. Click "Retest Accepted Rewrite" to verify score.', 'success');
  };

  const handleAcceptFullRewrite = () => {
    if (!activeResult || !activeResult.grounding_passed) return;
    setAcceptedRewritePendingRetest(true);
    if (onApplyDraft) onApplyDraft(activeResult.rewrite.text);
    addToast('Copied rewrite into draft. Click "Retest Accepted Rewrite" to update score.', 'success');
  };

  const handleStartEdit = (idx, initialText) => {
    setEditingIdx(idx);
    setEditDraft(initialText);
  };

  const handleApplyEdit = (idx) => {
    if (!editDraft.trim()) return;
    setSuggestionStates((prev) => ({ ...prev, [idx]: 'edited' }));
    setEditingIdx(null);
    setAcceptedRewritePendingRetest(true);
    if (onApplyDraft) onApplyDraft(editDraft.trim());
    addToast('Edited text copied to draft. Retest required before approval.', 'info');
  };

  const handleIgnoreSuggestion = (idx) => {
    setSuggestionStates((prev) => ({ ...prev, [idx]: 'ignored' }));
  };

  const canRun = (warningText || '').trim().length >= 5 && !loading && retrySeconds === 0;

  return (
    <div style={{ marginTop: '0.65rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          id="btn-test-comprehension"
          className="btn btn-outline cb-touch-target"
          onClick={() => runTest(false)}
          disabled={!canRun}
          aria-label="Test warning comprehension across citizen personas"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <Sparkles size={16} color="var(--color-terracotta)" aria-hidden="true" />
          <span>{loading ? 'Testing...' : 'Test comprehension'}</span>
        </button>

        {beforeResult && (acceptedRewritePendingRetest || isStale) && (
          <button
            type="button"
            id="btn-retest-comprehension"
            className="btn btn-primary cb-touch-target"
            onClick={() => runTest(true)}
            disabled={!canRun}
            aria-label="Retest accepted or edited warning text"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>Retest Accepted Rewrite</span>
          </button>
        )}

        {(warningText || '').trim().length < 5 && (
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Enter at least 5 characters of safety instructions to test comprehension.
          </span>
        )}
      </div>

      {/* Live region for screen readers */}
      <div aria-live="polite" className="sr-only" style={{ position: 'absolute', left: '-9999px' }}>
        {activeResult ? `Comprehension score is ${activeResult.score} out of 100.` : ''}
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="comp-sim-panel" aria-busy="true" aria-label="Analyzing comprehension">
          <div className="cb-skeleton" style={{ height: 22, width: '45%', marginBottom: 12 }} />
          <div className="cb-skeleton" style={{ height: 80, width: '100%', marginBottom: 10 }} />
          <div className="cb-skeleton" style={{ height: 60, width: '100%' }} />
        </div>
      )}

      {/* Error / 429 State */}
      {error && !loading && (
        <div
          role="alert"
          style={{
            marginTop: '0.75rem',
            padding: '0.8rem 1rem',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--status-extreme-bg)',
            border: '1px solid var(--status-extreme-border)',
            color: 'var(--status-extreme)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>
            {retrySeconds > 0 ? `Rate limit reached — please try again in ${retrySeconds} seconds.` : error}
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm cb-touch-target"
            onClick={() => runTest(Boolean(beforeResult && acceptedRewritePendingRetest))}
            disabled={retrySeconds > 0}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Results Panel */}
      {activeResult && !loading && (
        <div className="comp-sim-panel" role="region" aria-label="Comprehension simulation results">
          {/* Header with AI label & Stale badge */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-minor" style={{ fontSize: '0.72rem' }}>
                {activeResult.ai_label || 'AI-generated, review required'}
              </span>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Model: {activeResult.model_used}
              </span>
            </div>

            {isStale && (
              <span
                className="badge badge-moderate"
                style={{ fontSize: '0.74rem', fontWeight: 700 }}
                role="status"
              >
                Outdated — draft changed, retest required
              </span>
            )}
          </div>

          {/* Fallback Notice */}
          {activeResult.is_fallback && (
            <div
              role="status"
              style={{
                background: 'var(--status-moderate-bg)',
                border: '1px solid var(--status-moderate-border)',
                color: 'var(--status-moderate)',
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.84rem',
                marginBottom: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Info size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
              <span>
                Basic readability check used instead of AI ({activeResult.notice || 'deterministic fallback active'}).
              </span>
            </div>
          )}

          {/* Grounding Warning */}
          {!activeResult.grounding_passed && (
            <div
              role="alert"
              style={{
                background: 'var(--status-extreme-bg)',
                border: '1px solid var(--status-extreme-border)',
                color: 'var(--status-extreme)',
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.84rem',
                marginBottom: '0.85rem',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
              }}
            >
              <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <div>
                <strong>Grounding check failed — Accept disabled:</strong>{' '}
                {(activeResult.grounding_warnings || []).join(' ')} You may still Edit and retest.
              </div>
            </div>
          )}

          {/* Score Gauge Summary */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--border-light)' }}>
            <ScoreGaugeSVG score={activeResult.score} />
            <div style={{ flex: 1, minWidth: 200 }}>
              <strong style={{ fontSize: '1rem', color: 'var(--color-espresso-dark)', display: 'block' }}>
                Readability &amp; Comprehension Score: {activeResult.score} / 100
              </strong>
              {beforeResult && afterResult && (
                <span style={{ fontSize: '0.84rem', color: 'var(--status-stable)', fontWeight: 600 }}>
                  Before: {beforeResult.score} &rarr; After Retest: {afterResult.score}
                </span>
              )}
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
                Nothing is applied automatically. Accept or Edit suggestions below, then retest if modified.
              </p>
            </div>
          </div>

          {/* 5 Persona Cards */}
          <h5 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--color-espresso-dark)', margin: '0 0 0.5rem 0' }}>
            Citizen Persona Checks
          </h5>
          <div className="comp-sim-grid" style={{ marginBottom: '1rem' }}>
            {activeResult.personas.map((p) => {
              const isRisk = p.status === 'risk';
              const ignoredKey = `persona-${p.id}`;
              const isIgnored = suggestionStates[ignoredKey] === 'ignored';
              return (
                <div key={p.id} className="comp-persona-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <strong style={{ fontSize: '0.85rem', color: 'var(--color-espresso-dark)' }}>{p.label}</strong>
                    <span className={`badge ${isRisk ? 'badge-extreme' : 'badge-stable'}`} style={{ fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {isRisk ? <AlertTriangle size={12} aria-hidden="true" /> : <CheckCircle2 size={12} aria-hidden="true" />}
                      <span>{isRisk ? 'Risk' : 'Pass'}</span>
                    </span>
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>{p.reason}</p>
                  {p.missing_element && (
                    <div>
                      <span className="badge badge-moderate" style={{ fontSize: '0.7rem' }}>
                        Missing: {p.missing_element}
                      </span>
                    </div>
                  )}
                  {p.flagged_phrase && (
                    <div style={{ fontSize: '0.76rem', background: '#ffffff', padding: '0.35rem 0.5rem', borderRadius: 4, border: '1px solid var(--border-light)' }}>
                      <HighlightPhrase text={activeResult === afterResult ? afterTestedText : testedText} phrase={p.flagged_phrase} />
                    </div>
                  )}
                  {p.suggested_fix && (
                    <div style={{ fontSize: '0.76rem', color: 'var(--color-espresso-base)' }}>
                      <strong>Fix:</strong> {p.suggested_fix}
                    </div>
                  )}
                  {isRisk && !activeResult.has_changes && (
                    <div style={{ marginTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm cb-touch-target"
                        onClick={() => handleIgnoreSuggestion(ignoredKey)}
                        disabled={isIgnored}
                        aria-label={`Ignore ${p.label} risk`}
                      >
                        <X size={13} aria-hidden="true" />
                        <span>{isIgnored ? 'Ignored' : 'Ignore'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Side-by-Side Original vs Rewrite (or No Automatic Rewrite Notice) */}
          {activeResult.has_changes ? (
            <>
              <h5 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--color-espresso-dark)', margin: '0 0 0.5rem 0' }}>
                Side-by-Side Original vs. Suggested Rewrite
              </h5>
              <div className="comp-diff-grid" style={{ marginBottom: '0.85rem' }}>
                <div style={{ background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-light)', borderRadius: 6, padding: '0.75rem', fontSize: '0.84rem', whiteSpace: 'pre-wrap' }}>
                  <strong style={{ display: 'block', fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>Original</strong>
                  <HighlightDiff
                    text={activeResult === afterResult ? afterTestedText : testedText}
                    terms={(activeResult.rewrite?.changes || []).map((c) => c.from)}
                    className="comp-mark-from"
                  />
                </div>
                <div style={{ background: '#ffffff', border: '1px solid var(--color-terracotta-border)', borderRadius: 6, padding: '0.75rem', fontSize: '0.84rem', whiteSpace: 'pre-wrap' }}>
                  <strong style={{ display: 'block', fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--color-terracotta)', marginBottom: 4 }}>Suggested Rewrite</strong>
                  <HighlightDiff
                    text={activeResult.rewrite?.text || ''}
                    terms={(activeResult.rewrite?.changes || []).map((c) => c.to)}
                    className="comp-mark-to"
                  />
                </div>
              </div>

              {/* Full Rewrite Actions (Accept / Edit) */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm cb-touch-target"
                  onClick={handleAcceptFullRewrite}
                  disabled={!activeResult.grounding_passed}
                  aria-label="Accept full suggested rewrite into draft"
                >
                  <Check size={14} aria-hidden="true" />
                  <span>Accept Full Rewrite</span>
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm cb-touch-target"
                  onClick={() => handleStartEdit('full', activeResult.rewrite?.text || warningText)}
                  aria-label="Edit suggested rewrite before applying"
                >
                  <Edit3 size={14} aria-hidden="true" />
                  <span>Edit Rewrite</span>
                </button>
              </div>
            </>
          ) : (
            <div
              role="status"
              style={{
                background: 'var(--bg-surface-subtle)',
                border: '1px solid var(--border-medium)',
                borderRadius: 6,
                padding: '0.75rem 0.9rem',
                marginBottom: '0.75rem',
                fontSize: '0.84rem',
                color: 'var(--color-espresso-base)',
              }}
            >
              <strong>No automatic rewrite suggested.</strong>{' '}
              Review any suggested fixes on the persona cards above or click Ignore to proceed.
            </div>
          )}

          {editingIdx === 'full' && (
            <div style={{ marginBottom: '0.85rem', padding: '0.75rem', background: 'var(--bg-surface-subtle)', borderRadius: 6, border: '1px solid var(--border-medium)' }}>
              <label htmlFor="comp-edit-full" style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                Edit Warning Text (retest required after applying)
              </label>
              <textarea
                id="comp-edit-full"
                className="form-textarea"
                rows={3}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" className="btn btn-primary btn-sm cb-touch-target" onClick={() => handleApplyEdit('full')}>
                  Apply to Draft
                </button>
                <button type="button" className="btn btn-outline btn-sm cb-touch-target" onClick={() => setEditingIdx(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Per-Suggestion Controls */}
          {activeResult.rewrite?.changes && activeResult.rewrite.changes.length > 0 && (
            <div>
              <strong style={{ fontSize: '0.82rem', color: 'var(--color-espresso-dark)', display: 'block', marginBottom: 6 }}>
                Word &amp; Phrase Suggestions ({activeResult.rewrite.changes.length})
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {activeResult.rewrite.changes.map((ch, idx) => {
                  const st = suggestionStates[idx];
                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                        padding: '0.5rem 0.75rem',
                        background: 'var(--bg-surface-subtle)',
                        borderRadius: 6,
                        border: '1px solid var(--border-light)',
                        fontSize: '0.82rem',
                      }}
                    >
                      <div>
                        <span className="comp-mark-from">{ch.from}</span>
                        {' \u2192 '}
                        <span className="comp-mark-to">{ch.to}</span>
                        {st && (
                          <span className="badge badge-standard" style={{ marginLeft: 8, fontSize: '0.68rem' }}>
                            {st}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm cb-touch-target"
                          onClick={() => handleAcceptSuggestion(idx, ch)}
                          disabled={!activeResult.grounding_passed || st === 'accepted'}
                          aria-label={`Accept replacing ${ch.from} with ${ch.to}`}
                        >
                          <Check size={13} aria-hidden="true" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm cb-touch-target"
                          onClick={() => handleStartEdit(idx, warningText.replace(new RegExp(ch.from, 'gi'), ch.to))}
                          aria-label={`Edit replacement for ${ch.from}`}
                        >
                          <Edit3 size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm cb-touch-target"
                          onClick={() => handleIgnoreSuggestion(idx)}
                          disabled={st === 'ignored'}
                          aria-label={`Ignore suggestion for ${ch.from}`}
                        >
                          <X size={13} aria-hidden="true" />
                          <span>Ignore</span>
                        </button>
                      </div>
                      {editingIdx === idx && (
                        <div style={{ width: '100%', marginTop: 6 }}>
                          <textarea
                            className="form-textarea"
                            rows={2}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            aria-label="Edit suggestion text"
                          />
                          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                            <button type="button" className="btn btn-primary btn-sm cb-touch-target" onClick={() => handleApplyEdit(idx)}>
                              Apply to Draft
                            </button>
                            <button type="button" className="btn btn-outline btn-sm cb-touch-target" onClick={() => setEditingIdx(null)}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
