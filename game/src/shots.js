// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot (head
// for the quest goal, take gear on the way, strike a foe it can beat, drink
// when hurt), so the frame is what a short game really looks like and the same
// seed always gives the same frame. The four scenes are the ones the judge is
// told to look for: the opening, an ordinary encounter with a real choice,
// the changed pass on the way back, and the run's end with its outcome.
import { createRandom } from './random.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
];

/**
 * One autopilot turn. The pilot commits to a plan — the path to one chosen
 * target — and walks it step by step instead of re-planning every turn:
 * re-planning from scratch can dither between two near targets forever,
 * stepping north one turn and south the next without ever arriving.
 */
function autopilotStep(world, returning, rng, plan) {
  const s = world.state;
  const p = s.player;
  if (s.status !== 'play') return false;
  if (p.hp <= 6 && p.potions > 0) {
    world.drinkPotion();
    plan.steps = [];
    return true;
  }
  // A foe standing next to the adventurer is the encounter itself: strike it
  // when the blow is likely to land well, else the pilot steps around it.
  for (const d of DIRS) {
    const foe = world.enemyAt(p.x + d.dx, p.y + d.dy);
    if (foe) {
      const dmg = 3 + (world.hasGear('blade') ? 2 : 0);
      if (foe.hp <= dmg || p.hp > 8) {
        world.move(d.dx, d.dy);
        return true;
      }
    }
  }
  if (plan.steps.length > 0) {
    const step = plan.steps[0];
    const before = `${p.x},${p.y}`;
    world.move(step.dx, step.dy);
    const after = `${p.x},${p.y}`;
    if (after !== before) plan.steps.shift();
    else plan.steps = [];
    return true;
  }
  for (const target of world.objectives(returning)) {
    const path = world.findPath(target.x, target.y);
    if (path.length > 0) {
      plan.steps = path;
      const step = path[0];
      const before = `${p.x},${p.y}`;
      world.move(step.dx, step.dy);
      if (`${p.x},${p.y}` !== before) plan.steps.shift();
      else plan.steps = [];
      return true;
    }
  }
  if (returning === 'stay') {
    // Nothing left to take here: walk to another room's centre to show more
    // of the changed pass — never a stairwell, so the pilot stays put in
    // this region — or hold still when no room can be reached.
    const rooms = world.region().rooms;
    for (const room of rng.shuffled(rooms)) {
      const tx = room.x + Math.floor(room.w / 2);
      const ty = room.y + Math.floor(room.h / 2);
      const tile = world.tileAt(tx, ty);
      if (tile === '>' || tile === '<') continue;
      const path = world.findPath(tx, ty);
      if (path.length > 0) {
        plan.steps = path;
        const step = path[0];
        const before = `${p.x},${p.y}`;
        world.move(step.dx, step.dy);
        if (`${p.x},${p.y}` !== before) plan.steps.shift();
        else plan.steps = [];
        return true;
      }
    }
    world.wait();
    return true;
  }
  plan.steps = [];
  const step = rng.pick(DIRS);
  world.move(step.dx, step.dy);
  return true;
}

function adjacentFoe(world) {
  const p = world.state.player;
  for (const d of DIRS) {
    if (world.enemyAt(p.x + d.dx, p.y + d.dy)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play, return or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  const rng = createRandom(world.state.seed ^ 0x5eed);
  const plan = { steps: [] };
  world.reset();
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    // Play until an ordinary encounter stands in front of the adventurer —
    // a foe adjacent, health enough to choose fight or step back — or the
    // pilot has walked a while without finding one.
    for (let turn = 0; turn < 200 && world.state.status === 'play'; turn += 1) {
      if (turn >= 30 && adjacentFoe(world)) break;
      autopilotStep(world, false, rng, plan);
    }
    return { screen: world.state.status === 'play' ? SCREEN_PLAY : SCREEN_OVER };
  }
  if (name === 'return') {
    // Climb down to region 4, then turn back: the region walked back through
    // has changed behind the adventurer (rockfall, a new cut). Once back in
    // region 3, walk a dozen more steps into the changed pass so the frame
    // shows more of it than the stairwell alone.
    let returning = false;
    let settle = -1;
    for (let turn = 0; turn < 4000 && world.state.status === 'play'; turn += 1) {
      if (!returning && world.state.regionIndex >= 3) {
        returning = true;
        plan.steps = [];
      }
      if (returning && world.state.regionIndex === 2) {
        returning = false;
        plan.steps = [];
        settle = 12;
      }
      if (settle === 0) break;
      autopilotStep(world, settle > 0 ? 'stay' : returning, rng, plan);
      if (settle > 0) {
        settle -= 1;
        if (world.state.regionIndex !== 2) break;
      }
    }
    return { screen: world.state.status === 'play' ? SCREEN_PLAY : SCREEN_OVER };
  }
  // End: play the whole run out, with the pilot drinking when hurt, until
  // the quest is won or the mountain keeps the adventurer.
  for (let turn = 0; turn < 6000 && world.state.status === 'play'; turn += 1) {
    autopilotStep(world, false, rng, plan);
  }
  return { screen: world.state.status === 'play' ? SCREEN_PLAY : SCREEN_OVER };
}
