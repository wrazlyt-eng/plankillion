import { useState } from 'react';

export function ShareButton({ text }: { text: string }) {
  const [toast, setToast] = useState('');
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2200); };

  const share = async () => {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    if (navigator.share && isTouch) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      flash('Copied to clipboard!');
    } catch {
      // last-resort copy for older browsers
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      flash(ok ? 'Copied to clipboard!' : 'Could not copy. Try a screenshot!');
    }
  };

  return (
    <>
      <button className="btn gold" type="button" onClick={share}>SHARE ME RESULTS</button>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
