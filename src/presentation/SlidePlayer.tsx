import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useMediaUrl } from '../storage/mediaUrl';
import { t } from '../strings/de';

export type MediaControls = { toggle(): void; restart(): void };
type PlayState = 'paused' | 'playing' | 'ended';

/**
 * Video/Audio auf einer Folie (SPEC §6): startet nie von selbst, Start/Pause per Klick
 * oder Taste (über `controlsRef`), beliebig wiederholbar.
 */
export function SlidePlayer({
  kind,
  mediaId,
  controlsRef,
}: {
  kind: 'video' | 'sound';
  mediaId: string | null;
  controlsRef?: MutableRefObject<MediaControls | null>;
}) {
  const url = useMediaUrl(mediaId ?? undefined);
  const el = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [state, setState] = useState<PlayState>('paused');
  const [progress, setProgress] = useState(0);

  const toggle = () => {
    const m = el.current;
    if (!m) return;
    if (m.paused) {
      if (m.ended) m.currentTime = 0;
      void m.play().catch(() => {});
    } else {
      m.pause();
    }
  };
  const restart = () => {
    const m = el.current;
    if (!m) return;
    m.currentTime = 0;
    void m.play().catch(() => {});
  };

  useEffect(() => {
    if (!controlsRef || !mediaId) return; // ohne Medium nichts steuern → Leertaste schaltet weiter
    controlsRef.current = { toggle, restart };
    return () => {
      controlsRef.current = null;
    };
  });

  if (!mediaId) return <div className="player player--missing">{t.presentation.mediaMissing}</div>;

  const label = state === 'playing' ? t.presentation.pause : state === 'ended' ? t.presentation.replay : t.presentation.play;
  const events = {
    onPlay: () => setState('playing'),
    onPause: () => setState((s) => (s === 'ended' ? s : 'paused')),
    onEnded: () => setState('ended'),
    onTimeUpdate: () => {
      const m = el.current;
      if (m && m.duration > 0) setProgress(m.currentTime / m.duration);
    },
  };

  return (
    <div
      className={`player player--${kind}`}
      data-state={state}
      role="button"
      aria-label={`${t.presentation.player[kind]}: ${label}`}
      onClick={(e) => {
        e.stopPropagation(); // Klick auf den Player schaltet nicht weiter
        toggle();
      }}
    >
      {kind === 'video' ? (
        <video ref={el} className="player__video" src={url} preload="auto" playsInline {...events} />
      ) : (
        <>
          <audio ref={el} src={url} preload="auto" {...events} />
          <span className="player__note" aria-hidden="true">
            ♪
          </span>
        </>
      )}
      {state !== 'playing' && (
        <span className="player__overlay" aria-hidden="true">
          {state === 'ended' ? '↺' : '▶'}
        </span>
      )}
      <div className="player__progress" aria-hidden="true">
        <div style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}
