import React from 'react';
import { BackButton } from '../components/common/BackButton';
import { TriageConsole } from '../components/authority/TriageConsole';

export function TriagePage() {
  return (
    <div style={{ maxWidth: 'var(--max-width-content)', margin: '0 auto', padding: '1.25rem' }}>
      <div style={{ marginBottom: '0.75rem' }}>
        <BackButton fallbackPath="/authority" label="Back to Authority Dashboard" />
      </div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 800, color: 'var(--color-espresso-dark)' }}>
          Intake &amp; Triage Console
        </h1>
        <p style={{ margin: '4px 0 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          Review citizen intake reports, verify AI-extracted fields, and dispatch or resolve cases.
        </p>
      </div>
      <TriageConsole />
    </div>
  );
}

export default TriagePage;
