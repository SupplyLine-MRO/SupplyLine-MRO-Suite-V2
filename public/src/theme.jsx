// Theme — professional MRO blues. Calm, precise, trustworthy.

const THEMES = {
  default: {
    // base surfaces
    bg0: '#F5F7FA',           // page background (light mist)
    bg1: '#EEF2F7',
    surface: '#FFFFFF',
    surfaceAlt: '#F8FAFC',

    // deep blue scale (primary)
    ink: '#0B1C3A',           // darkest — headlines
    navy: '#1E3A5F',          // body strong
    blue: '#2D5A8C',          // mid blue
    steel: '#5B7FA8',         // muted blue
    sky: '#9FB8D4',           // soft blue
    mist: '#DCE6F2',          // pale blue

    // text
    text: '#0B1C3A',
    textStrong: '#1E3A5F',
    textDim: '#5B7FA8',
    textMuted: '#8AA4C1',

    // accents
    accent: '#2563EB',        // signature blue
    accentDeep: '#1D4ED8',
    accentSoft: '#DBEAFE',
    cyan: '#0EA5E9',          // precision/measurement
    teal: '#0D9488',

    // semantic (soft, not alarming)
    good: '#059669',
    warn: '#D97706',
    line: '#E2E8F0',
    lineStrong: '#CBD5E1',
    lineFaint: '#EEF2F7',
  },

  // Dark variant — still blue-forward, softened (for tweak option)
  dusk: {
    bg0: '#0B1426',
    bg1: '#0F1B30',
    surface: '#152238',
    surfaceAlt: '#1A2A44',
    ink: '#E6EDF8',
    navy: '#C8D5E8',
    blue: '#8CA9CC',
    steel: '#6B89AE',
    sky: '#4A6A90',
    mist: '#2A3E5E',
    text: '#E6EDF8',
    textStrong: '#C8D5E8',
    textDim: '#8CA9CC',
    textMuted: '#6B89AE',
    accent: '#3B82F6',
    accentDeep: '#60A5FA',
    accentSoft: '#1E3A6B',
    cyan: '#38BDF8',
    teal: '#14B8A6',
    good: '#10B981',
    warn: '#F59E0B',
    line: '#22314C',
    lineStrong: '#2E4266',
    lineFaint: '#182540',
  },

  // Paper/blueprint — very light, drafting vibe
  blueprint: {
    bg0: '#F0F4FA',
    bg1: '#E6EDF7',
    surface: '#FFFFFF',
    surfaceAlt: '#F5F8FC',
    ink: '#1A3356',
    navy: '#27487A',
    blue: '#3E6AA3',
    steel: '#6A8AB3',
    sky: '#A8BFDB',
    mist: '#D4E0F0',
    text: '#1A3356',
    textStrong: '#27487A',
    textDim: '#6A8AB3',
    textMuted: '#95ADCB',
    accent: '#1E6BD6',
    accentDeep: '#1553AE',
    accentSoft: '#D6E4F5',
    cyan: '#0891B2',
    teal: '#0F766E',
    good: '#047857',
    warn: '#B45309',
    line: '#D8E2EF',
    lineStrong: '#B8C8DF',
    lineFaint: '#E8EEF7',
  },
};

const TWEAKS = /*EDITMODE-BEGIN*/{
  "theme": "default",
  "routes": "live",
  "style": "atlas",
  "logo": "wrench"
}/*EDITMODE-END*/;

Object.assign(window, { THEMES, TWEAKS });
