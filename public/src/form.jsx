// Login form — clean professional MRO. No more tactical chrome.

const { useState: useFState, useEffect: useFEffect, useRef: useFRef } = React;

// ─── Icons ──────────────────────────────────────────────────────
function EmailIcon({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="5" width="18" height="14" rx="2" stroke={color} strokeWidth="1.6"/>
      <path d="M 3 7 L 12 13 L 21 7" stroke={color} strokeWidth="1.6" strokeLinecap="round"/>
    </svg>
  );
}
function LockIcon({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="5" y="11" width="14" height="10" rx="2" stroke={color} strokeWidth="1.6"/>
      <path d="M 8 11 V 8 a 4 4 0 0 1 8 0 V 11" stroke={color} strokeWidth="1.6"/>
    </svg>
  );
}
function EyeIcon({ size = 16, open = false, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d={open
        ? "M 2 12 S 5 5 12 5 22 12 22 12 19 19 12 19 2 12 2 12 Z"
        : "M 3 3 L 21 21 M 6.5 6.5 C 4 8.5 2 12 2 12 S 5 19 12 19 c 2 0 3.8 -.6 5.3 -1.4 M 10 10.2 a 2.5 2.5 0 0 1 3.8 3.2 M 14 7 C 19 8 22 12 22 12"}
        stroke={color} strokeWidth="1.6" strokeLinecap="round"/>
      {open && <circle cx="12" cy="12" r="3" stroke={color} strokeWidth="1.6"/>}
    </svg>
  );
}
function CheckIcon({ size = 14, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M 4 12 L 10 18 L 20 6" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}
function ArrowIcon({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M 5 12 H 19 M 13 6 L 19 12 L 13 18" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

// ─── Logo variants ──────────────────────────────────────────────
function LogoMark({ variant = 'wrench', theme, size = 32 }) {
  const c = theme.accent;
  const cD = theme.accentDeep;
  const ink = theme.ink;
  const sz = size;

  if (variant === 'wrench') {
    return (
      <svg width={sz} height={sz} viewBox="0 0 40 40" fill="none">
        <rect x="4" y="4" width="32" height="32" rx="6" fill={theme.accentSoft}/>
        <g transform="translate(20 20) rotate(-35)">
          {/* box end */}
          <circle cx="-8" cy="0" r="6" fill="none" stroke={cD} strokeWidth="2"/>
          <circle cx="-8" cy="0" r="2.5" fill={theme.accentSoft} stroke={cD} strokeWidth="1"/>
          {/* shaft */}
          <rect x="-4" y="-2.2" width="14" height="4.4" fill={cD}/>
          {/* open jaw */}
          <path d="M 10 -6 L 16 -6 L 16 -2 L 13 -2 L 13 2 L 16 2 L 16 6 L 10 6 Z" fill="none" stroke={cD} strokeWidth="2" strokeLinejoin="round"/>
        </g>
      </svg>
    );
  }
  if (variant === 'gear') {
    const teeth = Array.from({ length: 8 }, (_, i) => i * 45);
    return (
      <svg width={sz} height={sz} viewBox="0 0 40 40" fill="none">
        <rect x="4" y="4" width="32" height="32" rx="6" fill={theme.accentSoft}/>
        <g transform="translate(20 20)">
          {teeth.map(a => (
            <rect key={a} x="-2" y="-13" width="4" height="4" fill={cD} transform={`rotate(${a})`}/>
          ))}
          <circle r="9" fill="none" stroke={cD} strokeWidth="2.2"/>
          <circle r="3" fill={c}/>
        </g>
      </svg>
    );
  }
  if (variant === 'socket') {
    return (
      <svg width={sz} height={sz} viewBox="0 0 40 40" fill="none">
        <rect x="4" y="4" width="32" height="32" rx="6" fill={theme.accentSoft}/>
        <circle cx="20" cy="20" r="11" fill="none" stroke={cD} strokeWidth="2"/>
        <polygon
          points={Array.from({ length: 12 }).map((_, k) => {
            const a = (k / 12) * Math.PI * 2;
            const r = 6;
            return `${20 + Math.cos(a) * r},${20 + Math.sin(a) * r}`;
          }).join(' ')}
          fill="none" stroke={cD} strokeWidth="1.6"/>
        {/* knurl ticks */}
        {Array.from({ length: 8 }).map((_, k) => {
          const a = (k / 8) * Math.PI * 2;
          const x1 = 20 + Math.cos(a) * 11;
          const y1 = 20 + Math.sin(a) * 11;
          const x2 = 20 + Math.cos(a) * 13;
          const y2 = 20 + Math.sin(a) * 13;
          return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth="1.4"/>;
        })}
      </svg>
    );
  }
  // wordmark — single initial glyph
  return (
    <svg width={sz} height={sz} viewBox="0 0 40 40" fill="none">
      <rect x="4" y="4" width="32" height="32" rx="6" fill={cD}/>
      <text x="20" y="27" fill="white" fontFamily="Archivo, sans-serif" fontSize="15" fontWeight="900" textAnchor="middle" letterSpacing="-0.02em">SL</text>
    </svg>
  );
}

// ─── Field ──────────────────────────────────────────────────────
function Field({ theme, icon, focused, children, error }) {
  const borderColor = error ? '#DC2626'
    : focused ? theme.accent
    : theme.lineStrong;
  return (
    <div style={{
      display: 'flex', alignItems: 'center',
      background: theme.surface,
      border: `1px solid ${borderColor}`,
      borderRadius: 8,
      transition: 'border-color 150ms, box-shadow 150ms',
      boxShadow: focused ? `0 0 0 3px ${theme.accent}22` : 'none',
    }}>
      <div style={{ padding: '0 12px 0 14px', color: focused ? theme.accent : theme.textMuted, display: 'flex' }}>
        {icon}
      </div>
      {children}
    </div>
  );
}

// ─── Main Form ──────────────────────────────────────────────────
function LoginForm({ theme, logo = 'wrench' }) {
  const [email, setEmail] = useFState('');
  const [pw, setPw] = useFState('');
  const [showPw, setShowPw] = useFState(false);
  const [remember, setRemember] = useFState(true);
  const [focus, setFocus] = useFState(null);
  const [state, setState] = useFState('idle'); // idle | loading | success | error
  const [errorMsg, setErrorMsg] = useFState('');
  const emailRef = useFRef();

  useFEffect(() => { setTimeout(() => emailRef.current?.focus(), 300); }, []);

  const onSubmit = (e) => {
    e.preventDefault();
    if (state === 'loading' || state === 'success') return;
    if (!email || !pw) {
      setErrorMsg('Please enter your email and password.');
      setState('error');
      setTimeout(() => setState('idle'), 2400);
      return;
    }
    setState('loading');
    setErrorMsg('');
    setTimeout(() => {
      setState('success');
      setTimeout(() => setState('idle'), 2600);
    }, 1500);
  };

  return (
    <div style={{
      position: 'relative', width: '100%', maxWidth: 420,
      padding: '32px 36px 28px',
      background: theme.surface,
      border: `1px solid ${theme.line}`,
      borderRadius: 16,
      boxShadow: `0 1px 2px ${theme.ink}08, 0 20px 60px ${theme.ink}18, 0 40px 120px ${theme.ink}14`,
    }}>
      {/* Logo + wordmark */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
        <LogoMark variant={logo} theme={theme} size={32}/>
        <div style={{
          fontFamily: 'Archivo, sans-serif', fontWeight: 700,
          fontSize: 17, letterSpacing: '-0.01em', color: theme.ink,
        }}>
          SupplyLine
        </div>
      </div>

      {/* Title */}
      <div style={{ marginBottom: 22 }}>
        <h1 style={{
          fontFamily: 'Archivo, sans-serif', fontWeight: 700,
          fontSize: 24, lineHeight: 1.15, letterSpacing: '-0.02em',
          color: theme.ink, margin: 0, marginBottom: 4,
        }}>
          Welcome back
        </h1>
        <p style={{
          fontFamily: 'Space Grotesk, sans-serif', fontSize: 13,
          color: theme.textDim, margin: 0, lineHeight: 1.5,
        }}>
          Sign in to your workspace to manage tools and check-outs.
        </p>
      </div>

      <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label style={{
            display: 'block', marginBottom: 6,
            fontFamily: 'Space Grotesk, sans-serif', fontSize: 12,
            fontWeight: 600, color: theme.textStrong,
          }}>Email</label>
          <Field theme={theme} icon={<EmailIcon/>} focused={focus === 'email'}>
            <input
              ref={emailRef}
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onFocus={() => setFocus('email')}
              onBlur={() => setFocus(null)}
              placeholder="you@company.com"
              style={{
                flex: 1, background: 'transparent', border: 0, outline: 0,
                color: theme.ink, fontFamily: 'Space Grotesk, sans-serif',
                fontSize: 14, padding: '12px 14px 12px 0',
              }}
              autoComplete="username"
            />
          </Field>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
            <label style={{
              fontFamily: 'Space Grotesk, sans-serif', fontSize: 12,
              fontWeight: 600, color: theme.textStrong,
            }}>Password</label>
            <a href="#" style={{
              fontFamily: 'Space Grotesk, sans-serif', fontSize: 12,
              color: theme.accent, textDecoration: 'none', fontWeight: 500,
            }}>Forgot password?</a>
          </div>
          <Field theme={theme} icon={<LockIcon/>} focused={focus === 'pw'}>
            <input
              type={showPw ? 'text' : 'password'}
              value={pw}
              onChange={e => setPw(e.target.value)}
              onFocus={() => setFocus('pw')}
              onBlur={() => setFocus(null)}
              placeholder="••••••••"
              style={{
                flex: 1, background: 'transparent', border: 0, outline: 0,
                color: theme.ink, fontFamily: 'Space Grotesk, sans-serif',
                fontSize: 14, padding: '12px 14px 12px 0',
              }}
              autoComplete="current-password"
            />
            <button type="button" onClick={() => setShowPw(s => !s)}
              style={{
                background: 'transparent', border: 0, cursor: 'pointer',
                color: theme.textMuted, padding: '0 12px',
                display: 'flex', alignItems: 'center',
              }}
              aria-label={showPw ? 'Hide password' : 'Show password'}>
              <EyeIcon open={showPw}/>
            </button>
          </Field>
        </div>

        {/* Remember me */}
        <label style={{
          display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
          fontFamily: 'Space Grotesk, sans-serif', fontSize: 13,
          color: theme.textStrong, userSelect: 'none', marginTop: 2,
        }}>
          <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}
            style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }}/>
          <span style={{
            width: 18, height: 18, flexShrink: 0,
            borderRadius: 4,
            border: `1.5px solid ${remember ? theme.accent : theme.lineStrong}`,
            background: remember ? theme.accent : theme.surface,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'white', transition: 'all 150ms',
          }}>
            {remember && <CheckIcon size={12} color="white"/>}
          </span>
          Remember me for 30 days
        </label>

        {/* Error */}
        {state === 'error' && (
          <div style={{
            padding: '10px 12px',
            background: '#FEF2F2', border: '1px solid #FCA5A5',
            borderRadius: 8,
            fontFamily: 'Space Grotesk, sans-serif', fontSize: 13,
            color: '#B91C1C',
            animation: 'tb-shake 360ms',
          }}>
            {errorMsg}
          </div>
        )}

        {/* Primary button */}
        <button type="submit" disabled={state === 'loading' || state === 'success'}
          style={{
            position: 'relative', marginTop: 8,
            padding: '13px 20px',
            border: 0, cursor: state === 'loading' ? 'wait' : 'pointer',
            background: state === 'success' ? theme.good : theme.accent,
            color: 'white',
            fontFamily: 'Space Grotesk, sans-serif',
            fontWeight: 600, fontSize: 14, letterSpacing: '0.01em',
            borderRadius: 8,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            transition: 'background 200ms ease, transform 100ms ease, box-shadow 200ms',
            boxShadow: `0 1px 2px ${theme.ink}20, 0 4px 12px ${theme.accent}40`,
            overflow: 'hidden',
          }}
          onMouseDown={e => e.currentTarget.style.transform = 'translateY(1px)'}
          onMouseUp={e => e.currentTarget.style.transform = 'translateY(0)'}
          onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}>
          {state === 'loading' ? (
            <>
              <Spinner color="white"/>
              Signing in…
            </>
          ) : state === 'success' ? (
            <>
              <CheckIcon size={16} color="white"/>
              Signed in
            </>
          ) : (
            <>
              Sign in
              <ArrowIcon size={16} color="white"/>
            </>
          )}
        </button>
      </form>

      {/* Footer */}
      <div style={{
        marginTop: 22, paddingTop: 18, borderTop: `1px solid ${theme.lineFaint}`,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        fontFamily: 'Space Grotesk, sans-serif', fontSize: 12,
        color: theme.textDim,
      }}>
        <span>New to SupplyLine? <a href="#" style={{ color: theme.accent, textDecoration: 'none', fontWeight: 500 }}>Request access</a></span>
      </div>
    </div>
  );
}

function SSOButton({ theme, label, icon }) {
  const [hover, setHover] = useFState(false);
  return (
    <button type="button"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        padding: '11px 14px',
        background: hover ? theme.surfaceAlt : theme.surface,
        border: `1px solid ${theme.lineStrong}`,
        borderRadius: 8, cursor: 'pointer',
        fontFamily: 'Space Grotesk, sans-serif', fontSize: 13, fontWeight: 500,
        color: theme.textStrong, transition: 'background 150ms',
      }}>
      {icon}
      {label}
    </button>
  );
}

function SSOIcon({ color }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="11" width="18" height="10" rx="2" stroke={color} strokeWidth="1.6"/>
      <path d="M 7 11 V 8 a 5 5 0 0 1 10 0 V 11" stroke={color} strokeWidth="1.6"/>
      <circle cx="12" cy="16" r="1.5" fill={color}/>
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}

function Spinner({ color }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" style={{ animation: 'tb-spin 900ms linear infinite' }}>
      <circle cx="12" cy="12" r="9" fill="none" stroke={color} strokeOpacity="0.3" strokeWidth="3"/>
      <path d="M 12 3 A 9 9 0 0 1 21 12" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round"/>
    </svg>
  );
}

Object.assign(window, { LoginForm, LogoMark });
