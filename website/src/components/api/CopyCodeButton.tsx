/** Copies the code shown in the card it sits in (API reference right panel). */
import React, {useCallback, useState, type ReactNode} from 'react';

function CopyIcon({copied}: {copied: boolean}): ReactNode {
  return copied ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M20 6 9 17l-5-5" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path fill="none" stroke="currentColor" strokeWidth="2" d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export default function CopyCodeButton({scope}: {scope: React.RefObject<HTMLElement | null>}): ReactNode {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(() => {
    const text = scope.current?.querySelector('pre')?.textContent ?? '';
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  }, [scope]);
  return (
    <button type="button" className="sw-card-copy" onClick={copy} aria-label={copied ? 'Copied' : 'Copy to clipboard'} title={copied ? 'Copied' : 'Copy to clipboard'}>
      <CopyIcon copied={copied} />
    </button>
  );
}
