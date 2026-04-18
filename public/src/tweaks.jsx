// Tweaks panel — floating, clean. Matches the light/professional style.

const { useState: useTState } = React;

function TweaksPanel({ tweaks, setTweaks, open, setOpen, theme }) {
  if (!open) return null;

  const update = (key, val) => {
    const next = { ...tweaks, [key]: val };
    setTweaks(next);
    try {
      window.parent.postMessage({ type: '__edit_mode_set_keys', edits: { [key]: val } }, '*');
    } catch {}
  };

  return (
    <div style={{
      position: 'fixed', bottom: 20, right: 20, zIndex: 100,
      width: 280,
      background: theme.surface,
      border: `1px solid ${theme.lineStrong}`,
      borderRadius: 12,
      boxShadow: `0 1px 2px ${theme.ink}10, 0 20px 40px ${theme.ink}20`,
      fontFamily: 'Space Grotesk, sans-serif',
      color: theme.ink,
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        padding: '12px 16px',
        borderBottom: `1px solid ${theme.line}`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>Tweaks</div>
        <button onClick={() => setOpen(false)} aria-label="Close"
          style={{
            background: 'transparent', border: 0, cursor: 'pointer',
            color: theme.textMuted, padding: 4, display: 'flex',
          }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M 6 6 L 18 18 M 6 18 L 18 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          </svg>
        </button>
      </div>

      {/* Body */}
      <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <TweakGroup label="Theme" theme={theme}
          value={tweaks.theme}
          onChange={v => update('theme', v)}
          options={[
            { v: 'default', l: 'Light' },
            { v: 'dusk', l: 'Dark' },
            { v: 'blueprint', l: 'Blueprint' },
          ]}/>

        <TweakGroup label="Map style" theme={theme}
          value={tweaks.style}
          onChange={v => update('style', v)}
          options={[
            { v: 'atlas', l: 'Atlas' },
            { v: 'dotmap', l: 'Dot map' },
            { v: 'wireframe', l: 'Wireframe' },
          ]}/>

        <TweakGroup label="Routes" theme={theme}
          value={tweaks.routes}
          onChange={v => update('routes', v)}
          options={[
            { v: 'minimal', l: 'Minimal' },
            { v: 'live', l: 'Live' },
            { v: 'dense', l: 'Dense' },
          ]}/>

        <TweakGroup label="Logo" theme={theme}
          value={tweaks.logo}
          onChange={v => update('logo', v)}
          options={[
            { v: 'wrench', l: 'Wrench' },
            { v: 'gear', l: 'Gear' },
            { v: 'socket', l: 'Socket' },
            { v: 'wordmark', l: 'Mono' },
          ]}/>
      </div>
    </div>
  );
}

function TweakGroup({ label, value, onChange, options, theme }) {
  return (
    <div>
      <div style={{
        fontSize: 11, fontWeight: 600, color: theme.textDim,
        textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6,
      }}>{label}</div>
      <div style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${Math.min(options.length, 2)}, 1fr)`,
        gap: 6,
      }}>
        {options.map(o => {
          const active = o.v === value;
          return (
            <button key={o.v} onClick={() => onChange(o.v)}
              style={{
                padding: '7px 10px', cursor: 'pointer',
                background: active ? theme.accentSoft : theme.surface,
                border: `1px solid ${active ? theme.accent : theme.line}`,
                color: active ? theme.accentDeep : theme.textStrong,
                fontFamily: 'Space Grotesk, sans-serif',
                fontSize: 12, fontWeight: active ? 600 : 500,
                borderRadius: 6, textAlign: 'center',
                transition: 'all 150ms',
              }}>
              {o.l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Collapsed trigger (not used — host toolbar handles open) but exports for completeness
Object.assign(window, { TweaksPanel });
