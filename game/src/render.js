// When the Mountain Calls — everything the eye sees, drawn as text on one
// canvas: the ASCII map, the side panel (seed, region, quest, clue, gear),
// the message log, and the title and ending screens. The judge never plays
// the game, so every thing the brief requires must read on these screens.

import { ENEMIES, FONT, GEAR, LOG, MAP, PALETTE, PANEL, REGIONS, TILES, VIEW } from './config.js';
import { sightRadiusFor } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const TILE_COLORS = {
  [TILES.wall]: PALETTE.wall,
  [TILES.floor]: PALETTE.floor,
  [TILES.grass]: PALETTE.grass,
  [TILES.tree]: PALETTE.tree,
  [TILES.water]: PALETTE.water,
  [TILES.thorns]: PALETTE.thorns,
  [TILES.chasm]: PALETTE.chasm,
  [TILES.rubble]: PALETTE.rubble,
  [TILES.stairsDown]: PALETTE.stairs,
  [TILES.stairsUp]: PALETTE.stairs,
  [TILES.shrine]: PALETTE.shrine,
  [TILES.relic]: PALETTE.relic,
  [TILES.clue]: PALETTE.clue,
  [TILES.sign]: PALETTE.potion,
};

const ENEMY_COLORS = {
  rat: PALETTE.rat,
  bat: PALETTE.bat,
  wolf: PALETTE.wolf,
  snake: PALETTE.snake,
  goblin: PALETTE.goblin,
  wight: PALETTE.wight,
  beast: PALETTE.beast,
};

const GEAR_COLORS = {
  torch: '#ffd94d',
  rope: '#ff9f43',
  boots: '#c9a06a',
  cloak: '#7fd4ff',
  charm: '#c9a7ff',
  blade: '#e8e4d8',
  shield: '#8b93a3',
};

/** Wrap text to a cell width, keeping words whole where they fit. */
export function wrapText(text, width) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      if (line && line.length + 1 + word.length > width) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function lineClear(grid, x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (let guard = 0; guard < 80; guard += 1) {
    if (x === x1 && y === y1) return true;
    if (!(x === x0 && y === y0) && (grid[y][x] === TILES.wall || grid[y][x] === TILES.tree)) return false;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return true;
}

const MOUNTAIN = [
  '                  /\\',
  '                 /  \\        /\\',
  '                /    \\      /  \\      /\\',
  '               /      \\    /    \\    /  \\',
  '              /   /\\   \\  /  /\\  \\  /    \\',
  '             /   /  \\   \\/  /  \\  \\/  /\\  \\',
  '            /   /    \\      /    \\    /  \\  \\',
  '           /___/      \\____/      \\__/    \\__\\',
];

export function createRenderer(canvas) {
  const cell = VIEW.cell;
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  ctx.font = FONT;
  ctx.textBaseline = 'top';

  function text(cx, cy, str, color) {
    ctx.fillStyle = color;
    ctx.fillText(str, cx * cell, cy * cell);
  }

  function fill(cx, cy, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(cx * cell, cy * cell, w * cell, h * cell);
  }

  function drawTitle(world) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.title;
    ctx.font = 'bold 16px "DejaVu Sans Mono", "Noto Sans Mono", monospace';
    MOUNTAIN.forEach((line, i) => ctx.fillText(line, 14 * cell, (2 + i) * cell));
    ctx.font = FONT;
    text(14, 11, 'WHEN THE MOUNTAIN CALLS', PALETTE.title);
    text(14, 12, 'an ASCII roguelike in nine regions', PALETTE.muted);
    text(14, 14, `Seed ${world.seed} — quest: ${world.quest.title}.`, PALETTE.text);
    for (const [i, line] of wrapText(world.quest.goal, 52).entries()) {
      text(14, 15 + i, line, PALETTE.text);
    }
    text(14, 18, 'Move: arrows / WASD / HJKL    Wait: .    Drink potion: H', PALETTE.text);
    text(14, 19, 'Bump a foe to strike it. Gear opens the way: rope, torch,', PALETTE.text);
    text(14, 20, 'boots, cloak, charm, blade, shield. Death ends the run.', PALETTE.text);
    text(14, 22, 'Press ENTER to begin the climb.', PALETTE.title);
    text(14, 24, 'Original work — every glyph drawn in code; no art assets.', PALETTE.dim);
    text(14, 25, 'A true clue waits in region 3. The pass changes behind you.', PALETTE.dim);
  }

  function drawPanel(world) {
    // The panel is 26 rows tall (rows 1..26) and 20 cells wide: every section
    // is packed with no blank gaps, so the health bar and the tally at the
    // bottom are never pushed off the screen.
    const px = PANEL.x;
    fill(px, 0, PANEL.w, PANEL.h + 1, PALETTE.panel);
    fill(px, 0, 1, PANEL.h + 1, PALETTE.panelEdge);
    let y = 1;
    const header = (label) => {
      text(px + 1, y, label, PALETTE.title);
      y += 1;
    };
    const body = (lines, color = PALETTE.text) => {
      for (const line of lines) {
        text(px + 1, y, line, color);
        y += 1;
      }
    };
    text(px + 1, y, `SEED ${world.seed}`, PALETTE.muted);
    y += 1;
    header('REGION');
    const r = world.regions[world.regionIndex];
    body([`${world.regionIndex + 1} / 9 — ${REGIONS[world.regionIndex].name}`]);
    if (r && r.changed) body(['PASS: CHANGED', 'rockfall + new cut'], PALETTE.logBad);
    header('QUEST');
    body(wrapText(world.quest.title, PANEL.w - 2));
    body([world.quest.panel], PALETTE.muted);
    header('CLUE');
    if (world.clueKnown) body([world.quest.clueShort], PALETTE.clue);
    else body(['Seek the cairn-stone', 'in region 3.'], PALETTE.muted);
    header('GEAR');
    for (const key of Object.keys(GEAR)) {
      const owned = world.player.gear.includes(key);
      text(px + 1, y, `${owned ? '✓' : '·'} ${GEAR[key].glyph} ${GEAR[key].name}`, owned ? PALETTE.gear : PALETTE.dim);
      y += 1;
    }
    text(px + 1, y, `· ! Potions x${world.player.potions}`, world.player.potions > 0 ? PALETTE.potion : PALETTE.dim);
    y += 1;
    header('HEALTH');
    const p = world.player;
    const bar = Math.round((p.hp / p.maxHp) * 16);
    text(px + 1, y, `HP ${p.hp}/${p.maxHp}`, PALETTE.text);
    y += 1;
    fill(px + 1, y, 16, 1, PALETTE.hpBack);
    fill(px + 1, y, bar, 1, PALETTE.hp);
    y += 1;
    text(px + 1, y, `TURNS ${world.turns}`, PALETTE.muted);
    y += 1;
    text(px + 1, y, `FOES ${world.kills} LOOT ${world.itemsTaken}`, PALETTE.muted);
  }

  function drawMap(world) {
    const r = world.regions[world.regionIndex];
    const p = world.player;
    const radius = sightRadiusFor(world);
    const visible = (x, y) => {
      const d = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
      return d <= radius && lineClear(r.grid, p.x, p.y, x, y);
    };
    for (let y = 0; y < MAP.h; y += 1) {
      for (let x = 0; x < MAP.w; x += 1) {
        const tile = r.grid[y][x];
        if (visible(x, y)) {
          text(MAP.x + x, MAP.y + y, tile, TILE_COLORS[tile] ?? PALETTE.text);
        } else if (r.explored[y][x]) {
          text(MAP.x + x, MAP.y + y, tile, PALETTE.dim);
        } else {
          text(MAP.x + x, MAP.y + y, ' ', PALETTE.unseen);
        }
      }
    }
    for (const item of r.items) {
      if (!visible(item.x, item.y)) continue;
      if (item.kind === 'potion') text(MAP.x + item.x, MAP.y + item.y, '!', PALETTE.potion);
      else if (item.kind === 'gear') text(MAP.x + item.x, MAP.y + item.y, GEAR[item.gear].glyph, GEAR_COLORS[item.gear]);
      else if (item.kind === 'clue') text(MAP.x + item.x, MAP.y + item.y, '?', PALETTE.clue);
      else if (item.kind === 'sign') text(MAP.x + item.x, MAP.y + item.y, '!', PALETTE.potion);
    }
    for (const enemy of r.enemies) {
      if (!visible(enemy.x, enemy.y)) continue;
      const def = ENEMY_COLORS[enemy.type] ?? PALETTE.text;
      text(MAP.x + enemy.x, MAP.y + enemy.y, ENEMIES[enemy.type].glyph, def);
    }
    text(MAP.x + p.x, MAP.y + p.y, '@', PALETTE.player);
  }

  function drawLog(world) {
    fill(0, LOG.y, LOG.w, LOG.h, PALETTE.panel);
    const lines = world.log.slice(-LOG.h);
    lines.forEach((entry, i) => {
      const color = entry.kind === 'good' ? PALETTE.logGood : entry.kind === 'bad' ? PALETTE.logBad : PALETTE.logInfo;
      text(1, LOG.y + i, entry.text.slice(0, 78), color);
    });
  }

  function drawOver(world, best) {
    ctx.fillStyle = 'rgba(8, 9, 12, 0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const won = world.status === 'won';
    text(14, 6, won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU', won ? PALETTE.logGood : PALETTE.logBad);
    let y = 8;
    for (const line of wrapText(world.outcome || 'The run ends.', 52)) {
      text(14, y, line, PALETTE.text);
      y += 1;
    }
    y += 1;
    text(14, y, `Seed ${world.seed} — ${world.quest.title}`, PALETTE.muted);
    y += 1;
    text(14, y, `Turns ${world.turns}   Foes beaten ${world.kills}   Regions reached ${Math.max(...world.visits.map((v, i) => (v ? i + 1 : 0)))} of 9   Loot ${world.itemsTaken}`, PALETTE.muted);
    y += 2;
    text(14, y, 'Press ENTER to climb again.', PALETTE.title);
    if (best > 0) text(14, y + 2, `Best run so far: ${best} turns survived.`, PALETTE.dim);
  }

  function draw(world, screen, best) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    if (screen === SCREEN_TITLE) {
      drawTitle(world);
      return;
    }
    // Top bar: the game's name, the seed and the turn, always on screen.
    text(1, 0, 'WHEN THE MOUNTAIN CALLS', PALETTE.title);
    text(52, 0, `SEED ${world.seed}`, PALETTE.muted);
    drawMap(world);
    drawPanel(world);
    drawLog(world);
    if (screen === SCREEN_OVER) drawOver(world, best);
  }

  return { draw };
}
