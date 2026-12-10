// When the Mountain Calls — the whole game, as pure logic with no DOM in it,
// so the rules can be tested headless. One adventurer (@) crosses nine seeded
// regions of a mountain pass, one keyboard turn at a time. Each seed sets one
// quest (relic, curse or beast); gear found on the way opens the way past the
// dangers; and a region the adventurer walks back through has changed behind
// them. Death ends the run.

import { ENEMIES, GEAR, GEAR_PLAN, MAP, PLAYER, QUESTS, REGIONS, TILES } from './config.js';

const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
];

/** Sight radius of a state: the Dark Hollow (region 4) is pitch black
 * without a torch, and the torch opens it back up. Pure, so the renderer
 * can use it too without owning the world. */
export function sightRadiusFor(state) {
  if (state.regionIndex === 3 && !state.player.gear.includes('torch')) return PLAYER.darkSight;
  return PLAYER.sight;
}

/** The quest this seed sets: relic, curse or beast, by seed alone. */
export function questForSeed(seed) {
  return ['relic', 'curse', 'beast'][((seed % 3) + 3) % 3];
}

function makeGrid() {
  const grid = [];
  for (let y = 0; y < MAP.h; y += 1) grid.push(new Array(MAP.w).fill(TILES.wall));
  return grid;
}

function carveRoom(grid, room) {
  for (let y = room.y; y < room.y + room.h; y += 1) {
    for (let x = room.x; x < room.x + room.w; x += 1) grid[y][x] = TILES.floor;
  }
}

function carveHall(grid, x0, y0, x1, y1, rng) {
  let x = x0;
  let y = y0;
  const horizontalFirst = rng.chance(0.5);
  const walkX = () => {
    while (x !== x1) {
      grid[y][x] = TILES.floor;
      x += x1 > x ? 1 : -1;
    }
  };
  const walkY = () => {
    while (y !== y1) {
      grid[y][x] = TILES.floor;
      y += y1 > y ? 1 : -1;
    }
  };
  if (horizontalFirst) {
    walkX();
    walkY();
  } else {
    walkY();
    walkX();
  }
  grid[y][x] = TILES.floor;
}

function openTile(grid, x, y) {
  return (
    x >= 0 && y >= 0 && x < MAP.w && y < MAP.h &&
    (grid[y][x] === TILES.floor || grid[y][x] === TILES.grass)
  );
}

function scatterTheme(grid, rooms, rng, theme, visit) {
  const floorTiles = [];
  for (let y = 1; y < MAP.h - 1; y += 1) {
    for (let x = 1; x < MAP.w - 1; x += 1) {
      if (grid[y][x] === TILES.floor) floorTiles.push({ x, y });
    }
  }
  const shuffled = rng.shuffled(floorTiles);
  let i = 0;
  const take = (n) => shuffled.slice(i, (i += n));
  if (theme === 'grass') {
    for (const t of take(46)) grid[t.y][t.x] = TILES.grass;
  } else if (theme === 'trees') {
    for (const t of take(26)) grid[t.y][t.x] = TILES.tree;
    for (const t of take(30)) grid[t.y][t.x] = TILES.grass;
  } else if (theme === 'rocks') {
    for (const t of take(20)) grid[t.y][t.x] = TILES.rubble;
    for (const t of take(8)) grid[t.y][t.x] = TILES.wall;
  } else if (theme === 'water') {
    for (const t of take(16)) grid[t.y][t.x] = TILES.water;
    for (const t of take(24)) grid[t.y][t.x] = TILES.grass;
  } else if (theme === 'thorns') {
    for (const t of take(18)) grid[t.y][t.x] = TILES.thorns;
    for (const t of take(10)) grid[t.y][t.x] = TILES.tree;
  } else if (theme === 'cold') {
    for (const t of take(14)) grid[t.y][t.x] = TILES.rubble;
  } else if (theme === 'ruins') {
    for (const t of take(16)) grid[t.y][t.x] = TILES.rubble;
  }
  // A chasm crack splits the middle of the pass from the scree slopes on: it
  // can only be stepped on with a rope, so the rope found below matters.
  // Three gaps are always left in the crack, so the far side stays reachable.
  if (visit === 0 && (theme === 'rocks' || theme === 'dark' || theme === 'thorns' || theme === 'cold')) {
    const cy = 4 + rng.int(0, MAP.h - 8);
    const cracked = [];
    for (let x = 2; x < MAP.w - 2; x += 1) {
      if (grid[cy][x] === TILES.floor && rng.chance(0.75)) {
        grid[cy][x] = TILES.chasm;
        cracked.push(x);
      }
    }
    for (let g = 0; g < 3 && cracked.length > 0; g += 1) {
      const x = cracked.splice(rng.int(0, cracked.length), 1)[0];
      grid[cy][x] = TILES.floor;
    }
  }
  return rooms;
}

/** Breadth-first reach from `start`, treating chasm as open (a rope opens it). */
function reachableFrom(grid, start) {
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [{ ...start }];
  while (queue.length) {
    const cur = queue.shift();
    for (const d of [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ]) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= MAP.w || ny >= MAP.h) continue;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      const t = grid[ny][nx];
      if (t === TILES.wall || t === TILES.tree) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/**
 * Guarantee every waypoint is reachable from the first: scattered trees,
 * rocks and rockfall can seal a corridor, so any cut-off point gets a fresh
 * hall carved to it. The repair hall is the "new cut" a changed pass opens.
 */
function ensureConnected(grid, points, rng) {
  if (points.length === 0) return;
  const start = points[0];
  for (let i = 1; i < points.length; i += 1) {
    const seen = reachableFrom(grid, start);
    if (!seen.has(`${points[i].x},${points[i].y}`)) {
      carveHall(grid, start.x, start.y, points[i].x, points[i].y, rng);
    }
  }
}

function randomFloorTile(grid, rooms, rng) {
  const room = rng.pick(rooms);
  return {
    x: rng.int(room.x, room.x + room.w),
    y: rng.int(room.y, room.y + room.h),
  };
}

/**
 * A floor tile fit to stand something on: open ground, not a stair, not a
 * quest goal, and not already holding an item or a foe.
 */
function spawnTile(grid, rooms, rng, region) {
  for (let tries = 0; tries < 24; tries += 1) {
    const at = randomFloorTile(grid, rooms, rng);
    const t = grid[at.y][at.x];
    if (t !== TILES.floor && t !== TILES.grass) continue;
    if (region.items.some((it) => it.x === at.x && it.y === at.y)) continue;
    if (region.enemies.some((e) => e.x === at.x && e.y === at.y)) continue;
    return at;
  }
  return randomFloorTile(grid, rooms, rng);
}

/**
 * Build one region. `visit` is 0 the first time through and grows each time
 * the adventurer walks back into it: on a return visit rockfall blocks old
 * ground and a fresh shortcut opens, so the pass is never the same twice.
 */
function genRegion(rng, index, quest, visit) {
  const def = REGIONS[index];
  const grid = makeGrid();
  const rooms = [];
  let tries = 0;
  while (rooms.length < 7 && tries < 120) {
    tries += 1;
    const w = rng.int(5, 12);
    const h = rng.int(4, 8);
    const x = rng.int(1, MAP.w - w - 1);
    const y = rng.int(1, MAP.h - h - 1);
    const overlap = rooms.some(
      (r) => x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y,
    );
    if (!overlap) {
      const room = { x, y, w, h };
      rooms.push(room);
      carveRoom(grid, room);
    }
  }
  const centres = rooms.map((r) => ({
    x: r.x + Math.floor(r.w / 2),
    y: r.y + Math.floor(r.h / 2),
  }));
  for (let i = 1; i < centres.length; i += 1) {
    carveHall(grid, centres[i - 1].x, centres[i - 1].y, centres[i].x, centres[i].y, rng);
  }
  // One loop back, so the pass is a ring as well as a line: a flank matters.
  if (centres.length > 3) {
    carveHall(grid, centres[0].x, centres[0].y, centres[centres.length - 1].x, centres[centres.length - 1].y, rng);
  }
  scatterTheme(grid, rooms, rng, def.theme, visit);

  const region = {
    index,
    grid,
    rooms,
    enemies: [],
    items: [],
    explored: Array.from({ length: MAP.h }, () => new Array(MAP.w).fill(false)),
    stairsUp: null,
    stairsDown: null,
    changed: visit > 0,
    visit,
  };

  // Stairs: down in the last room, up in the first (the trailhead has no up).
  const downAt = centres.length ? centres[centres.length - 1] : { x: 2, y: 2 };
  const upAt = centres.length ? centres[0] : { x: 2, y: 2 };
  if (index < 8) {
    grid[downAt.y][downAt.x] = TILES.stairsDown;
    region.stairsDown = { ...downAt };
  }
  if (index > 0) {
    grid[upAt.y][upAt.x] = TILES.stairsUp;
    region.stairsUp = { ...upAt };
  }

  // The return visit changes the pass: rockfall seals old ground, a new
  // shortcut is cut through the rock, and fresh things move in. The stairs
  // themselves are never sealed.
  if (visit > 0) {
    let sealed = 0;
    let guard = 0;
    while (sealed < 14 && guard < 300) {
      guard += 1;
      const x = rng.int(1, MAP.w - 1);
      const y = rng.int(1, MAP.h - 1);
      if (grid[y][x] === TILES.floor && !(region.stairsDown && x === region.stairsDown.x && y === region.stairsDown.y) && !(region.stairsUp && x === region.stairsUp.x && y === region.stairsUp.y)) {
        grid[y][x] = TILES.wall;
        sealed += 1;
      }
    }
    if (centres.length > 2) {
      carveHall(grid, centres[1].x, centres[1].y, centres[centres.length - 2].x, centres[centres.length - 2].y, rng);
    }
    if (region.stairsDown) grid[region.stairsDown.y][region.stairsDown.x] = TILES.stairsDown;
    if (region.stairsUp) grid[region.stairsUp.y][region.stairsUp.x] = TILES.stairsUp;
  }

  // Every room and both stairs stay reachable from the first room: scattered
  // trees, rocks and rockfall can seal a corridor, and a sealed pass is a
  // broken game, so a cut-off point gets a fresh hall carved to it.
  const waypoints = [...centres];
  if (region.stairsUp) waypoints.push(region.stairsUp);
  if (region.stairsDown) waypoints.push(region.stairsDown);
  ensureConnected(grid, waypoints, rng);
  if (region.stairsDown) grid[region.stairsDown.y][region.stairsDown.x] = TILES.stairsDown;
  if (region.stairsUp) grid[region.stairsUp.y][region.stairsUp.x] = TILES.stairsUp;

  // Gear waits where the plan puts it; potions are scattered everywhere.
  for (const plan of GEAR_PLAN) {
    if (plan.region !== index) continue;
    const at = spawnTile(grid, rooms, rng, region);
    region.items.push({ x: at.x, y: at.y, kind: 'gear', gear: plan.gear });
  }
  const potionCount = 1 + rng.int(0, 2);
  for (let i = 0; i < potionCount; i += 1) {
    const at = spawnTile(grid, rooms, rng, region);
    region.items.push({ x: at.x, y: at.y, kind: 'potion' });
  }

  // The true clue stands in region 2; a weathered sign in region 1 points wrong.
  if (index === 1) {
    const at = spawnTile(grid, rooms, rng, region);
    region.items.push({ x: at.x, y: at.y, kind: 'sign' });
  }
  if (index === 2) {
    const at = spawnTile(grid, rooms, rng, region);
    region.items.push({ x: at.x, y: at.y, kind: 'clue' });
  }

  // The quest's goal: the relic and the shrine wait in region 8, the beast
  // dens at the summit, region 9.
  if (index === 7 && quest === 'relic') {
    const at = spawnTile(grid, rooms, rng, region);
    grid[at.y][at.x] = TILES.relic;
    region.relicAt = { ...at };
  }
  if (index === 7 && quest === 'curse') {
    const at = spawnTile(grid, rooms, rng, region);
    grid[at.y][at.x] = TILES.shrine;
    region.shrineAt = { ...at };
  }
  if (index === 8 && quest === 'beast') {
    const at = centres.length ? centres[Math.floor(centres.length / 2)] : { x: 30, y: 13 };
    region.enemies.push({ x: at.x, y: at.y, type: 'beast', hp: ENEMIES.beast.hp, den: { ...at } });
  }

  // Ordinary inhabitants: more and meaner the higher the pass climbs.
  const kinds = Object.keys(ENEMIES).filter((k) => k !== 'beast' && ENEMIES[k].tier <= def.tier);
  const count = 2 + index + (visit > 0 ? 2 : 0) + rng.int(0, 2);
  for (let i = 0; i < count; i += 1) {
    const at = spawnTile(grid, rooms, rng, region);
    const type = rng.pick(kinds);
    region.enemies.push({ x: at.x, y: at.y, type, hp: ENEMIES[type].hp });
  }
  return region;
}

export function createWorld(random, seed) {
  const questKey = questForSeed(seed);
  const world = {
    seed,
    quest: QUESTS[questKey],
    regions: [],
    regionIndex: 0,
    visits: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    player: {
      x: 2,
      y: 2,
      hp: PLAYER.hp,
      maxHp: PLAYER.hp,
      gear: [],
      potions: 0,
    },
    log: [],
    status: 'play',
    outcome: '',
    cause: '',
    turns: 0,
    kills: 0,
    itemsTaken: 0,
    clueKnown: false,
    signRead: false,
    coldTimer: 0,
  };

  function regionRng(index, visit) {
    // A region's own stream, so a revisit re-rolls it without touching the rest.
    let a = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(visit + 1, 0x85ebca6b)) | 0;
    return {
      next() {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      int(min, max) {
        return min + Math.floor(this.next() * (max - min));
      },
      pick(list) {
        return list[Math.floor(this.next() * list.length)];
      },
      chance(p) {
        return this.next() < p;
      },
      shuffled(list) {
        const copy = list.slice();
        for (let i = copy.length - 1; i > 0; i -= 1) {
          const j = Math.floor(this.next() * (i + 1));
          const tmp = copy[i];
          copy[i] = copy[j];
          copy[j] = tmp;
        }
        return copy;
      },
    };
  }

  function region() {
    return world.regions[world.regionIndex];
  }

  function say(text, kind = 'info') {
    world.log.push({ text, kind });
    if (world.log.length > 40) world.log.shift();
  }

  function buildRegion(index, visit) {
    const r = genRegion(regionRng(index, visit), index, questKey, visit);
    // Gear already carried does not grow back: a revisit offers potions and
    // fresh foes, never a second copy of a tool already in hand.
    r.items = r.items.filter((it) => !(it.kind === 'gear' && world.player.gear.includes(it.gear)));
    world.regions[index] = r;
    return r;
  }

  function placePlayerAtStairs(fromDown) {
    const r = region();
    const at = fromDown ? r.stairsUp : r.stairsDown;
    if (at) {
      // Step off the stairs onto open ground beside them.
      for (const d of DIRS) {
        const nx = at.x + d.dx;
        const ny = at.y + d.dy;
        if (openTile(r.grid, nx, ny)) {
          world.player.x = nx;
          world.player.y = ny;
          return;
        }
      }
      world.player.x = at.x;
      world.player.y = at.y;
    } else {
      world.player.x = 2;
      world.player.y = 2;
    }
  }

  function enterRegion(index, fromDown) {
    world.regionIndex = index;
    if (!world.regions[index] || world.visits[index] === 0) {
      world.visits[index] = 1;
      buildRegion(index, 0);
      if (index > 0) say(`Region ${index + 1} of 9 — ${REGIONS[index].name}. ${REGIONS[index].line}`);
    } else {
      // Walking back through: the pass has changed behind the adventurer.
      world.visits[index] += 1;
      buildRegion(index, world.visits[index] - 1);
      say('The pass has changed behind you — rockfall seals the old way, a new cut opens.', 'bad');
      say(`Region ${index + 1} of 9 — ${REGIONS[index].name} (changed).`);
    }
    placePlayerAtStairs(fromDown);
    updateSight();
  }

  function tileAt(x, y) {
    const r = region();
    if (x < 0 || y < 0 || x >= MAP.w || y >= MAP.h) return TILES.wall;
    return r.grid[y][x];
  }

  function enemyAt(x, y) {
    return region().enemies.find((e) => e.x === x && e.y === y) ?? null;
  }

  function itemAt(x, y) {
    return region().items.find((it) => it.x === x && it.y === y) ?? null;
  }

  function hasGear(name) {
    return world.player.gear.includes(name);
  }

  function sightRadius() {
    return sightRadiusFor(world);
  }

  function lineClear(x0, y0, x1, y1) {
    const r = region();
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    for (let guard = 0; guard < 80; guard += 1) {
      if (x === x1 && y === y1) return true;
      if (!(x === x0 && y === y0) && (r.grid[y][x] === TILES.wall || r.grid[y][x] === TILES.tree)) return false;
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

  function updateSight() {
    const r = region();
    const p = world.player;
    const radius = sightRadius();
    for (let y = 0; y < MAP.h; y += 1) {
      for (let x = 0; x < MAP.w; x += 1) {
        const d = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
        if (d <= radius && lineClear(p.x, p.y, x, y)) r.explored[y][x] = true;
      }
    }
  }

  function canStep(x, y, forEnemy) {
    const t = tileAt(x, y);
    if (t === TILES.wall || t === TILES.tree) return false;
    if (t === TILES.chasm && !hasGear('rope')) return false;
    if (forEnemy && t === TILES.water) return false;
    if (forEnemy && t === TILES.chasm) return false;
    if (forEnemy && t === TILES.thorns) return false;
    return true;
  }

  function hurtPlayer(amount, cause) {
    const p = world.player;
    p.hp -= amount;
    if (p.hp <= 0) {
      p.hp = 0;
      world.status = 'dead';
      world.cause = cause;
      world.outcome = `The mountain keeps you. ${cause} — the run ends on turn ${world.turns}.`;
      say(world.outcome, 'bad');
    }
  }

  function win(outcome) {
    world.status = 'won';
    world.outcome = outcome;
    say(outcome, 'good');
  }

  function attackEnemy(enemy) {
    const bonus = hasGear('blade') ? 2 : 0;
    const dmg = PLAYER.atk + bonus;
    enemy.hp -= dmg;
    say(`You strike the ${ENEMIES[enemy.type].name} for ${dmg}.`, enemy.hp <= 0 ? 'good' : 'info');
    if (enemy.hp <= 0) {
      region().enemies = region().enemies.filter((e) => e !== enemy);
      world.kills += 1;
      say(`The ${ENEMIES[enemy.type].name} falls.`, 'good');
      if (enemy.type === 'beast' && questKey === 'beast') {
        win(`The beast is driven out! The pass is safe — the run ends in victory on turn ${world.turns}, ${world.kills} foes beaten.`);
      }
    }
  }

  function takeItem(item) {
    const r = region();
    r.items = r.items.filter((it) => it !== item);
    world.itemsTaken += 1;
    if (item.kind === 'potion') {
      world.player.potions += 1;
      say('Potion taken. Press H to drink it (+8 health).', 'good');
    } else if (item.kind === 'gear') {
      if (world.player.gear.includes(item.gear)) {
        say(`Already carrying the ${GEAR[item.gear].name}.`, 'info');
      } else {
        world.player.gear.push(item.gear);
        say(GEAR[item.gear].line, 'good');
      }
    } else if (item.kind === 'clue') {
      world.clueKnown = true;
      say(world.quest.clue, 'good');
    } else if (item.kind === 'sign') {
      world.signRead = true;
      say('A weathered sign points left, down the old goat track. It feels wrong.', 'info');
      if (world.clueKnown) say('The cairn-stone already told the truth — the sign lies.', 'info');
    }
  }

  function stepOnTile(x, y) {
    const t = tileAt(x, y);
    const p = world.player;
    if (t === TILES.thorns && !hasGear('boots')) {
      hurtPlayer(1, 'Thorns tore at you until you bled out');
      if (world.status === 'dead') return;
      say('Thorns tear at you (-1). Boots would help.', 'bad');
    }
    const item = itemAt(x, y);
    if (item) takeItem(item);
    if (world.status !== 'play') return;
    if (t === TILES.stairsDown) {
      say(`Down into region ${world.regionIndex + 2} of 9…`);
      enterRegion(world.regionIndex + 1, true);
      return;
    }
    if (t === TILES.stairsUp) {
      say(`Back up into region ${world.regionIndex} of 9…`);
      enterRegion(world.regionIndex - 1, false);
      return;
    }
    if (t === TILES.relic && questKey === 'relic') {
      region().grid[y][x] = TILES.floor;
      win(`The Sun Relic is yours! You lift it clear of the ruined shrine — the run ends in victory on turn ${world.turns}, ${world.kills} foes beaten.`);
      return;
    }
    if (t === TILES.shrine && questKey === 'curse') {
      if (hasGear('charm')) {
        win(`The charm flares on the shrine stone and the curse breaks like ice! The run ends in victory on turn ${world.turns}, ${world.kills} foes beaten.`);
      } else {
        say('The shrine hums with the curse. It wants a charm — one waits somewhere below.', 'bad');
      }
    }
  }

  function enemyTurn() {
    const r = region();
    const p = world.player;
    for (const enemy of [...r.enemies]) {
      if (world.status !== 'play') return;
      const def = ENEMIES[enemy.type];
      const dx = p.x - enemy.x;
      const dy = p.y - enemy.y;
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      if (dist === 1) {
        const dmg = Math.max(1, def.atk - (hasGear('shield') ? 1 : 0));
        hurtPlayer(dmg, `A ${def.name} struck you down`);
        if (world.status === 'play') say(`The ${def.name} hits you for ${dmg}.`, 'bad');
        continue;
      }
      // Wolves keep their distance from torchlight; the beast holds its den.
      if (def.fearsTorch && hasGear('torch') && dist <= 2) {
        const away = [
          { dx: -Math.sign(dx), dy: 0 },
          { dx: 0, dy: -Math.sign(dy) },
        ];
        for (const step of away) {
          const nx = enemy.x + step.dx;
          const ny = enemy.y + step.dy;
          if (canStep(nx, ny, true) && !enemyAt(nx, ny) && !(nx === p.x && ny === p.y)) {
            enemy.x = nx;
            enemy.y = ny;
            break;
          }
        }
        continue;
      }
      if (enemy.type === 'beast' && dist > 6) continue;
      if (dist > 8) {
        if (random.chance(0.3)) {
          const step = random.pick(DIRS);
          const nx = enemy.x + step.dx;
          const ny = enemy.y + step.dy;
          if (canStep(nx, ny, true) && !enemyAt(nx, ny) && !(nx === p.x && ny === p.y)) {
            enemy.x = nx;
            enemy.y = ny;
          }
        }
        continue;
      }
      // Chase: step along the axis that closes the gap, sliding around walls.
      const steps = [];
      if (Math.abs(dx) >= Math.abs(dy)) {
        steps.push({ dx: Math.sign(dx), dy: 0 }, { dx: 0, dy: Math.sign(dy) });
      } else {
        steps.push({ dx: 0, dy: Math.sign(dy) }, { dx: Math.sign(dx), dy: 0 });
      }
      for (const step of steps) {
        const nx = enemy.x + step.dx;
        const ny = enemy.y + step.dy;
        if (nx === p.x && ny === p.y) break;
        if (canStep(nx, ny, !def.flies) && !enemyAt(nx, ny)) {
          enemy.x = nx;
          enemy.y = ny;
          break;
        }
      }
    }
  }

  function endTurn() {
    world.turns += 1;
    // The frozen pass bites a traveller with no cloak.
    if (world.regionIndex === 5 && !hasGear('cloak')) {
      world.coldTimer += 1;
      if (world.coldTimer >= 15) {
        world.coldTimer = 0;
        hurtPlayer(1, 'The frozen wind wore you down');
        if (world.status === 'play') say('The frozen wind bites (-1). A cloak would help.', 'bad');
      }
    }
    if (world.status === 'play') enemyTurn();
    if (world.status === 'play') updateSight();
  }

  function move(dx, dy) {
    if (world.status !== 'play') return;
    const p = world.player;
    const nx = p.x + dx;
    const ny = p.y + dy;
    const foe = enemyAt(nx, ny);
    if (foe) {
      attackEnemy(foe);
      if (world.status === 'play') endTurn();
      return;
    }
    if (!canStep(nx, ny, false)) {
      const t = tileAt(nx, ny);
      if (t === TILES.chasm) say('A chasm cracks the way. A rope would let you cross.', 'bad');
      else if (t === TILES.wall) say('Solid rock. No way through here.');
      else if (t === TILES.tree) say('Pines crowd too thick to pass.');
      return;
    }
    p.x = nx;
    p.y = ny;
    stepOnTile(nx, ny);
    if (world.status === 'play') endTurn();
  }

  function wait() {
    if (world.status !== 'play') return;
    // Waiting is silent: the turn counter moves, and the log keeps the last
    // thing that mattered (a clue, a change in the pass) instead of a row
    // of "you hold still" lines.
    endTurn();
  }

  function drinkPotion() {
    if (world.status !== 'play') return;
    const p = world.player;
    if (p.potions <= 0) {
      say('No potion to drink. Potions (!) wait in the regions.', 'bad');
      return;
    }
    if (p.hp >= p.maxHp) {
      say('Already at full health — save the potion.', 'info');
      return;
    }
    p.potions -= 1;
    p.hp = Math.min(p.maxHp, p.hp + 8);
    say(`You drink a potion (+8). Health ${p.hp}/${p.maxHp}.`, 'good');
    endTurn();
  }

  function reset() {
    world.regions = [];
    world.regionIndex = 0;
    world.visits = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    world.player = { x: 2, y: 2, hp: PLAYER.hp, maxHp: PLAYER.hp, gear: [], potions: 0 };
    world.log = [];
    world.status = 'play';
    world.outcome = '';
    world.cause = '';
    world.turns = 0;
    world.kills = 0;
    world.itemsTaken = 0;
    world.clueKnown = false;
    world.signRead = false;
    world.coldTimer = 0;
    buildRegion(0, 0);
    world.visits[0] = 1;
    // The adventurer starts on open ground in the first room.
    const r = region();
    const start = r.rooms.length
      ? { x: r.rooms[0].x + 1, y: r.rooms[0].y + 1 }
      : { x: 2, y: 2 };
    world.player.x = start.x;
    world.player.y = start.y;
    say(`Seed ${seed} — quest: ${world.quest.title}.`, 'good');
    say(world.quest.goal);
    say('Region 1 of 9 — Foothills. Green slopes. The trail starts here.');
    say('Move with arrows / WASD. Bump a foe to strike it. H drinks a potion.');
    updateSight();
  }

  /** Breadth-first steps from the player to (tx, ty); [] when unreachable. */
  function findPath(tx, ty) {
    const r = region();
    const p = world.player;
    const prev = Array.from({ length: MAP.h }, () => new Array(MAP.w).fill(null));
    const queue = [{ x: p.x, y: p.y }];
    prev[p.y][p.x] = { x: -1, y: -1 };
    while (queue.length) {
      const cur = queue.shift();
      if (cur.x === tx && cur.y === ty) break;
      for (const d of DIRS) {
        const nx = cur.x + d.dx;
        const ny = cur.y + d.dy;
        if (nx < 0 || ny < 0 || nx >= MAP.w || ny >= MAP.h) continue;
        if (prev[ny][nx]) continue;
        // Stairs are a doorway, not a shortcut: the path only steps on one
        // when it is the destination, so the pilot never slips up or down
        // by accident on its way across a room.
        const t = r.grid[ny][nx];
        if ((t === TILES.stairsUp || t === TILES.stairsDown) && !(nx === tx && ny === ty)) continue;
        if (!canStep(nx, ny, false) && !(nx === tx && ny === ty)) continue;
        if (enemyAt(nx, ny) && !(nx === tx && ny === ty)) continue;
        prev[ny][nx] = cur;
        queue.push({ x: nx, y: ny });
      }
    }
    if (!prev[ty][tx]) return [];
    const steps = [];
    let cur = { x: tx, y: ty };
    while (!(cur.x === p.x && cur.y === p.y)) {
      const from = prev[cur.y][cur.x];
      steps.unshift({ dx: cur.x - from.x, dy: cur.y - from.y });
      cur = from;
    }
    return steps;
  }

  /**
   * What the autopilot (and a hint line) can aim at in this region, nearest
   * first: the quest goal, then useful gear, then the way down — or the way
   * back up, once the goal is done or the pilot is told to return. In 'stay'
   * mode the stairs are left out entirely, so the pilot explores the region
   * it stands in without slipping up or down.
   */
  function objectives(returning) {
    const r = region();
    const p = world.player;
    const list = [];
    const dist = (x, y) => Math.abs(x - p.x) + Math.abs(y - p.y);
    if (r.relicAt && questKey === 'relic') list.push({ x: r.relicAt.x, y: r.relicAt.y, kind: 'relic', score: 0 });
    if (r.shrineAt && questKey === 'curse') list.push({ x: r.shrineAt.x, y: r.shrineAt.y, kind: 'shrine', score: 0 });
    if (questKey === 'beast') {
      const beast = r.enemies.find((e) => e.type === 'beast');
      if (beast) list.push({ x: beast.x, y: beast.y, kind: 'beast', score: 0 });
    }
    for (const it of r.items) {
      if (it.kind === 'gear') list.push({ x: it.x, y: it.y, kind: 'gear', score: 10 + dist(it.x, it.y) });
      else if (it.kind === 'clue') list.push({ x: it.x, y: it.y, kind: 'clue', score: 5 + dist(it.x, it.y) });
      else if (it.kind === 'potion' && world.player.hp < world.player.maxHp - 4) list.push({ x: it.x, y: it.y, kind: 'potion', score: 20 + dist(it.x, it.y) });
    }
    if (returning === true) {
      if (r.stairsUp) list.push({ x: r.stairsUp.x, y: r.stairsUp.y, kind: 'up', score: 40 });
    } else if (returning === false && r.stairsDown) {
      list.push({ x: r.stairsDown.x, y: r.stairsDown.y, kind: 'down', score: 50 });
    }
    return list.sort((a, b) => a.score - b.score);
  }

  reset();
  return {
    state: world,
    reset,
    move,
    wait,
    drinkPotion,
    findPath,
    objectives,
    tileAt,
    enemyAt,
    itemAt,
    hasGear,
    sightRadius,
    region,
    say,
  };
}
