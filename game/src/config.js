// When the Mountain Calls — every tuning number, name and colour in one place.
// The playfield is a fixed 1280x480 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The map is 60x26 ASCII
// cells and the right-hand panel is 20 cells wide, at 16 px a cell.

export const VIEW = { width: 1280, height: 480, cell: 16, cols: 80, rows: 30 };
export const MAP = { x: 0, y: 1, w: 60, h: 26 };
export const PANEL = { x: 60, y: 1, w: 20, h: 26 };
export const LOG = { x: 0, y: 27, w: 80, h: 3 };

export const PLAYER = { hp: 20, atk: 3, sight: 9, darkSight: 5 };

// Nine connected regions, in the order the pass climbs them. Each region has a
// theme (what hazards its floor grows), a danger tier (what lives there) and a
// short line the panel shows while the adventurer stands in it.
export const REGIONS = [
  { name: 'Foothills', theme: 'grass', tier: 0, line: 'Green slopes. The trail starts here.' },
  { name: 'Pinewood', theme: 'trees', tier: 0, line: 'Tall pines. Something rustles.' },
  { name: 'Scree Slopes', theme: 'rocks', tier: 1, line: 'Loose stone underfoot. Watch the cracks.' },
  { name: 'Dark Hollow', theme: 'dark', tier: 1, line: 'Light dies a few steps out. Bring a torch.' },
  { name: 'Mist Marsh', theme: 'water', tier: 1, line: 'Cold mist. The ground gives underfoot.' },
  { name: 'Frozen Pass', theme: 'cold', tier: 2, line: 'Wind cuts through cloth. Bring a cloak.' },
  { name: 'Thorn Thicket', theme: 'thorns', tier: 2, line: 'Thorns thick as walls. Bring stout boots.' },
  { name: 'Ruined Shrine', theme: 'ruins', tier: 2, line: 'Broken stones. The curse hums here.' },
  { name: 'The Summit', theme: 'summit', tier: 3, line: 'Thin air. The mountain watches you.' },
];

// The three quests a seed can set. The clue stone in region 2 always tells the
// truth about where the goal waits; a weathered sign in region 1 points wrong.
export const QUESTS = {
  relic: {
    key: 'relic',
    title: 'Recover the Sun Relic',
    goal: 'Take the Sun Relic $ from the Ruined Shrine (region 8).',
    panel: 'Relic $: region 8',
    clue: 'The cairn-stone reads: the relic sleeps in the ruined shrine, region 8.',
    clueShort: 'Relic sleeps: region 8',
    targetRegion: 7,
  },
  curse: {
    key: 'curse',
    title: 'Break the Mountain Curse',
    goal: 'Stand on the shrine ◆ in region 8 carrying a charm %.',
    panel: 'Shrine: region 8 + charm',
    clue: 'The cairn-stone reads: the shrine waits past the frozen pass, region 8. Carry a charm.',
    clueShort: 'Shrine waits: region 8',
    targetRegion: 7,
  },
  beast: {
    key: 'beast',
    title: 'Drive Out the Beast',
    goal: 'Slay the beast B denning at the Summit (region 9).',
    panel: 'Beast B: region 9',
    clue: 'The cairn-stone reads: the beast dens at the summit, region 9. Bring a blade.',
    clueShort: 'Beast dens: region 9',
    targetRegion: 8,
  },
};

// Gear: the glyph on the floor, what it opens, and the line the log prints.
export const GEAR = {
  torch: { glyph: '*', name: 'Torch', line: 'Torch taken. The dark pulls back; wolves keep their distance.' },
  rope: { glyph: '=', name: 'Rope', line: 'Rope taken. Chasms can be crossed now.' },
  boots: { glyph: 'b', name: 'Stout Boots', line: 'Stout Boots taken. Thorns are only a nuisance now.' },
  cloak: { glyph: 'c', name: 'Warm Cloak', line: 'Warm Cloak taken. The frozen wind cannot bite now.' },
  charm: { glyph: '%', name: 'Charm', line: 'Charm taken. It hums against the curse.' },
  blade: { glyph: '/', name: 'Blade', line: 'Blade taken. Attacks hit much harder (+2).' },
  shield: { glyph: ']', name: 'Shield', line: 'Shield taken. Blows land softer (-1 damage).' },
};

// Where each piece of gear waits, by region index (0-based). Potions are extra.
export const GEAR_PLAN = [
  { region: 1, gear: 'rope' },
  { region: 1, gear: 'torch' },
  { region: 2, gear: 'boots' },
  { region: 3, gear: 'blade' },
  { region: 4, gear: 'charm' },
  { region: 5, gear: 'cloak' },
  { region: 5, gear: 'shield' },
];

// Everything that hunts the adventurer: glyph, name, health, attack, and the
// region tier it first appears in. Wolves fear torchlight; bats fly over
// water and thorns; the beast only ever lives at the summit.
export const ENEMIES = {
  rat: { glyph: 'r', name: 'rockrat', hp: 3, atk: 1, tier: 0 },
  bat: { glyph: 'v', name: 'cave bat', hp: 2, atk: 1, tier: 0, flies: true },
  wolf: { glyph: 'w', name: 'grey wolf', hp: 5, atk: 2, tier: 1, fearsTorch: true },
  snake: { glyph: 's', name: 'adder', hp: 3, atk: 2, tier: 1 },
  goblin: { glyph: 'g', name: 'goblin', hp: 6, atk: 2, tier: 2 },
  wight: { glyph: 'W', name: 'wight', hp: 8, atk: 3, tier: 2 },
  beast: { glyph: 'B', name: 'the beast', hp: 16, atk: 4, tier: 3 },
};

export const TILES = {
  wall: '#',
  floor: '.',
  grass: ',',
  tree: 'T',
  water: '~',
  thorns: '^',
  chasm: '≈',
  rubble: 'x',
  stairsDown: '>',
  stairsUp: '<',
  shrine: '◆',
  relic: '$',
  clue: '?',
  sign: '!',
};

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#12151d',
  panelEdge: '#2a3040',
  title: '#f2c94c',
  text: '#e8e4d8',
  muted: '#8b93a3',
  dim: '#4a5160',
  hp: '#e5534b',
  hpBack: '#2a1a18',
  player: '#ffd94d',
  wall: '#6b7280',
  floor: '#3a4152',
  grass: '#5d7a4a',
  tree: '#3f6b34',
  water: '#3d7ea6',
  thorns: '#7a4a8b',
  chasm: '#1c2436',
  rubble: '#8a6d4b',
  stairs: '#f2c94c',
  shrine: '#c9a7ff',
  relic: '#ffd94d',
  clue: '#7fd4ff',
  gear: '#ff9f43',
  potion: '#ff6b9d',
  rat: '#b8a88a',
  bat: '#9d8fd4',
  wolf: '#a8b0bd',
  snake: '#7fc76b',
  goblin: '#8fce6b',
  wight: '#d4d4d4',
  beast: '#ff5a4d',
  unseen: '#171a22',
  logGood: '#8fce6b',
  logBad: '#ff7a6b',
  logInfo: '#b8c4d4',
};

export const FONT = '16px "DejaVu Sans Mono", "Noto Sans Mono", monospace';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls.best';
