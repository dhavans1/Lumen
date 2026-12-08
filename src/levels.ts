import type { LevelDef } from './engine.ts'

// See parseLevel() in engine.ts for the map legend.
// Every level is checked by `npm run check-levels` to have exactly one solution.
export const LEVELS: LevelDef[] = [
  {
    name: 'First Light',
    hint: 'Tap a mirror to turn it. Guide the light into the crystal.',
    map: [
      '.....',
      '>./..',
      '.....',
      '.....',
      '..*..',
      '.....',
    ],
  },
  {
    name: 'Two Turns',
    hint: 'Light bounces off every mirror it meets.',
    map: [
      'v....',
      '.....',
      '/../.',
      '.....',
      '...*.',
      '.....',
    ],
  },
  {
    name: 'Detour',
    hint: 'Light every crystal. Walls stop the beam cold.',
    map: [
      '.....',
      '\\*../',
      '.....',
      '.....',
      '..*.\\',
      '^...#',
    ],
  },
  {
    name: 'Shadows',
    hint: 'Shadow nodes (✕) must stay dark. Never let the light touch them.',
    map: [
      '#.vx.',
      'x....',
      '\\../.',
      '...*.',
      '.....',
      '/.\\*.',
    ],
  },
  {
    name: 'Anchored',
    hint: 'Dimmed mirrors with a pin are fixed. They cannot be turned.',
    map: [
      '..f.<',
      '...x.',
      '\\.\\#x',
      '..*..',
      'b*\\..',
      '.....',
      '..#..',
    ],
  },
  {
    name: 'Prism',
    hint: 'Prisms split the beam: half passes straight through, half bounces.',
    map: [
      '....#',
      '\\.../',
      '....*',
      '*....',
      '..\\.z',
      '.x*..',
      '....^',
    ],
  },
  {
    name: 'Fork in the Road',
    map: [
      './../x',
      '....*.',
      '.x\\.f.',
      '.....#',
      '\\*z#..',
      '*.....',
      '..^...',
    ],
  },
  {
    name: 'Night Garden',
    map: [
      '..\\*v.',
      '.x..Z.',
      '.x..*.',
      '/.\\.\\.',
      '.#....',
      '*...#.',
      'b.\\...',
      '.x....',
    ],
  },
  {
    name: 'Twin Prisms',
    map: [
      '..\\.*.',
      '.....*',
      'f.\\*.\\',
      '...x..',
      '\\.Z#..',
      '.x.##.',
      '/.zx..',
      '*.^...',
    ],
  },
  {
    name: 'Radiance',
    map: [
      '\\..z*.',
      '......',
      '...*.#',
      '.\\.\\*#',
      '...x*.',
      '/...\\<',
      '...x..',
      '.z..\\.',
    ],
  },
]
