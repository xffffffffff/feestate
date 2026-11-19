'use client';

import { useState } from 'react';
import { docToText, type DocModel } from '@/engine';
import { CopyButton } from '@/components/ui/bits';

export function DownloadWordButton({ doc, className = 'btn' }: { doc: DocModel; className?: string }) {
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle');
  return (
    <button
      type="button"
      className={className}
      disabled={state === 'working'}
      onClick={async () => {
        setState('working');
        try {
          const { downloadDocx } = await import('@/lib/docx');
          await downloadDocx(doc);
          setState('idle');
        } catch {
          setState('failed');
        }
      }}
    >
      {state === 'working' ? 'Preparing…' : state === 'failed' ? 'Could not create the file — try again' : 'Download Word (.docx)'}
    </button>
  );
}

export function DocActions({ doc, onPrint }: { doc: DocModel; onPrint?: () => void }) {
  return (
    <>
    {doc.deliveryNote ? (
      <p className="hint" style={{ margin: '0 0 8px' }}>
        {doc.deliveryNote}
      </p>
    ) : null}
    <div className="btn-row">
      <DownloadWordButton doc={doc} />
      <button
        type="button"
        className="btn secondary"
        onClick={() => {
          onPrint?.();
          window.print();
        }}
      >
        Print
      </button>
      <CopyButton className="btn secondary" label="Copy as text" text={() => docToText(doc)} />
    </div>
    </>
  );
}
