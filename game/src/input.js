// When the Mountain Calls — keyboard input: arrows, WASD and vi keys move one
// step a turn; '.' waits; H drinks a potion; Enter confirms; '?' toggles help.

export const ACTION_CONFIRM = 1;
export const ACTION_HELP = 2;

const MOVES = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  w: { dx: 0, dy: -1 },
  W: { dx: 0, dy: -1 },
  s: { dx: 0, dy: 1 },
  S: { dx: 0, dy: 1 },
  a: { dx: -1, dy: 0 },
  A: { dx: -1, dy: 0 },
  d: { dx: 1, dy: 0 },
  D: { dx: 1, dy: 0 },
  k: { dx: 0, dy: -1 },
  j: { dx: 0, dy: 1 },
  h: { dx: -1, dy: 0 },
  l: { dx: 1, dy: 0 },
  y: { dx: -1, dy: -1 },
  u: { dx: 1, dy: -1 },
  b: { dx: -1, dy: 1 },
  n: { dx: 1, dy: 1 },
};

export function createInput(target) {
  const queue = [];
  let actions = 0;
  let help = false;

  function onKey(event) {
    const key = event.key;
    if (key === 'Enter' || key === ' ') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
      return;
    }
    if (key === '?') {
      actions |= ACTION_HELP;
      return;
    }
    if (key === '.') {
      queue.push({ dx: 0, dy: 0, wait: true });
      event.preventDefault();
      return;
    }
    if (key === 'H') {
      queue.push({ dx: 0, dy: 0, potion: true });
      return;
    }
    const move = MOVES[key];
    if (move) {
      queue.push({ dx: move.dx, dy: move.dy });
      event.preventDefault();
    }
  }

  target.addEventListener('keydown', onKey);

  return {
    /** Take the next queued step, or null when the player has not moved. */
    takeStep() {
      return queue.shift() ?? null;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    toggleHelp() {
      help = !help;
      return help;
    },
    get help() {
      return help;
    },
  };
}
