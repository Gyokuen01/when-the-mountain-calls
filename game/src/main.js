// Boot and the one loop: the game is turn-based, so the loop only redraws —
// a step happens when the player presses a key, and the world answers at
// once. The game moves between three screens: title, play and game over.
//
// ?seed=N fixes the pass. ?shot=start|play|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_HELP, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(window);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let help = false;

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes and each turn's outcome.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    help = false;
    announce(`Playing. Quest: ${world.state.quest.title}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.turns > best) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(world.state.outcome);
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    if (actions & ACTION_HELP && screen === SCREEN_PLAY) {
      help = input.toggleHelp();
      announce(help ? 'Help. Arrows or WASD move. Dot waits. H drinks a potion.' : 'Playing.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    }
    if (screen === SCREEN_PLAY) {
      const step = input.takeStep();
      if (step) {
        if (step.potion) world.drinkPotion();
        else if (step.wait) world.wait();
        else world.move(step.dx, step.dy);
        const last = world.state.log[world.state.log.length - 1];
        if (last) announce(last.text);
        if (world.state.status !== 'play') endGame();
      }
    }
    renderer.draw(world.state, screen, best);
    if (help && screen === SCREEN_PLAY) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(8, 9, 12, 0.9)';
      ctx.fillRect(14 * 16, 9 * 16, 52 * 16, 9 * 16);
      ctx.fillStyle = '#e8e4d8';
      ctx.font = '16px "DejaVu Sans Mono", "Noto Sans Mono", monospace';
      const lines = [
        'HELP — press ? to close',
        'Move: arrows / WASD / HJKL (diagonals YUBN)',
        'Wait a turn: .      Drink a potion: H',
        'Bump a foe to strike it. Step on a glyph to take it.',
        'Glyphs: * torch  = rope  b boots  c cloak  % charm',
        '        / blade  ] shield  ! potion  ? clue  $ relic',
        '        > down   < up   ◆ shrine   ≈ chasm (needs rope)',
      ];
      lines.forEach((line, i) => ctx.fillText(line, 15 * 16, (10 + i) * 16));
    }
  }

  announce('When the Mountain Calls. Press Enter to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
