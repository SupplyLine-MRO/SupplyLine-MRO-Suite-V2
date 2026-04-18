// App shell — full-bleed precision background, floating login card.

const { useState: useAppState, useEffect: useAppEffect } = React;

// Inject keyframes once
const KF = document.createElement('style');
KF.textContent = `
@keyframes tb-spin { to { transform: rotate(360deg); } }
@keyframes tb-shake { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(-4px); } 40% { transform: translateX(4px); } 60% { transform: translateX(-3px); } 80% { transform: translateX(3px); } }
@keyframes tb-fadein { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
input:focus { outline: none; }
`;
document.head.appendChild(KF);

function App() {
  const [tweaks, setTweaks] = useAppState(() => ({ ...TWEAKS }));
  const [panelOpen, setPanelOpen] = useAppState(false);

  const theme = THEMES[tweaks.theme] || THEMES.default;

  useAppEffect(() => {
    const onMsg = (e) => {
      const d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === '__activate_edit_mode') setPanelOpen(true);
      if (d.type === '__deactivate_edit_mode') setPanelOpen(false);
    };
    window.addEventListener('message', onMsg);
    try { window.parent.postMessage({ type: '__edit_mode_available' }, '*'); } catch {}
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useAppEffect(() => {
    document.body.style.background = theme.bg0;
    document.body.style.color = theme.text;
  }, [theme]);

  return (
    <div style={{
      width: '100vw', height: '100vh', position: 'relative',
      background: theme.bg0, overflow: 'hidden',
    }}>
      {/* Animated background — full bleed */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
        <Background theme={theme} routes={tweaks.routes} style={tweaks.style}/>
      </div>

      {/* Soft radial fade behind card for legibility */}
      <div style={{
        position: 'absolute', inset: 0, zIndex: 1, pointerEvents: 'none',
        background: `radial-gradient(ellipse 700px 500px at center, ${theme.bg0}dd 0%, ${theme.bg0}88 40%, transparent 70%)`,
      }}/>

      {/* Top-left brand wordmark (small, non-intrusive) */}
      <div style={{
        position: 'absolute', top: 28, left: 32, zIndex: 3,
        display: 'flex', alignItems: 'center', gap: 8,
        fontFamily: 'Space Grotesk, sans-serif',
        color: theme.textDim, fontSize: 13,
      }}>
        <svg width="20" height="20" viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="14" fill="none" stroke={theme.steel} strokeWidth="1.5"/>
          <circle cx="20" cy="20" r="4" fill={theme.accent}/>
          <line x1="20" y1="4" x2="20" y2="10" stroke={theme.steel} strokeWidth="1.5"/>
          <line x1="20" y1="30" x2="20" y2="36" stroke={theme.steel} strokeWidth="1.5"/>
          <line x1="4" y1="20" x2="10" y2="20" stroke={theme.steel} strokeWidth="1.5"/>
          <line x1="30" y1="20" x2="36" y2="20" stroke={theme.steel} strokeWidth="1.5"/>
        </svg>
        <span style={{ fontWeight: 500 }}>SupplyLine</span>
        <span style={{ color: theme.textMuted }}>· Precision MRO</span>
      </div>

      {/* Top-right status chip */}
      <div style={{
        position: 'absolute', top: 28, right: 32, zIndex: 3,
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '6px 12px',
        background: theme.surface,
        border: `1px solid ${theme.line}`,
        borderRadius: 999,
        fontFamily: 'Space Grotesk, sans-serif', fontSize: 12,
        color: theme.textStrong,
      }}>
        <span style={{
          width: 7, height: 7, borderRadius: '50%',
          background: theme.good, boxShadow: `0 0 0 3px ${theme.good}22`,
        }}/>
        All systems operational
      </div>

      {/* Bottom legal row */}
      <div style={{
        position: 'absolute', bottom: 24, left: 0, right: 0, zIndex: 3,
        display: 'flex', justifyContent: 'space-between',
        padding: '0 32px',
        fontFamily: 'Space Grotesk, sans-serif', fontSize: 12,
        color: theme.textMuted,
      }}>
        <span>© SupplyLine, Inc.</span>
        <div style={{ display: 'flex', gap: 18 }}>
          <a href="#" style={{ color: theme.textDim, textDecoration: 'none' }}>Privacy</a>
          <a href="#" style={{ color: theme.textDim, textDecoration: 'none' }}>Terms</a>
          <a href="#" style={{ color: theme.textDim, textDecoration: 'none' }}>Support</a>
        </div>
      </div>

      {/* Floating login card */}
      <div style={{
        position: 'absolute', inset: 0, zIndex: 4,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '72px 24px 60px',
        overflowY: 'auto', pointerEvents: 'none',
      }}>
        <div style={{
          pointerEvents: 'auto',
          animation: 'tb-fadein 500ms ease both',
          margin: 'auto',
        }}>
          <LoginForm theme={theme} logo={tweaks.logo}/>
        </div>
      </div>

      <TweaksPanel tweaks={tweaks} setTweaks={setTweaks} open={panelOpen}
        setOpen={setPanelOpen} theme={theme}/>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
