import { wallPlacement } from './light-cycle-geometry';
import type { RiderId, TrackPoint } from './light-cycle-geometry';
import { RaceSim } from './light-cycle-sim';
import type { Rider } from './light-cycle-sim';

const STAGE_WIDTH = 960;
const STAGE_HEIGHT = 400;

interface WallPanel {
  /** Position in the rider's corner list since the start, so panels can be matched to dropped corners. */
  index: number;
  el: HTMLElement;
}

interface RiderView {
  el: HTMLElement;
  trail: HTMLElement;
  tip: HTMLElement;
  panels: WallPanel[];
  /** How many finished wall panels exist so far, counting dropped ones. */
  built: number;
}

function queryRequired(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Light cycle markup is missing ${selector}`);
  return found;
}

function place(el: HTMLElement, from: TrackPoint, to: TrackPoint) {
  const { width, transform } = wallPlacement(from, to);
  el.style.width = width;
  el.style.transform = transform;
}

class RaceView {
  private readonly sim = new RaceSim();
  private readonly views: RiderView[];
  private seenRebases = 0;

  constructor(private readonly stage: HTMLElement) {
    this.views = this.sim.riders.map((rider) => this.createView(rider.id));
  }

  advance(dt: number) {
    this.sim.advance(dt);
  }

  private createView(id: RiderId): RiderView {
    const trail = queryRequired(this.stage, `[data-trail="${id}"]`);
    const tip = queryRequired(trail, '.lc-seg');
    // The build-time still frame already holds one wall panel per rider. Reuse it as the live tip.
    trail.replaceChildren(tip);
    return { el: queryRequired(this.stage, `[data-bike="${id}"]`), trail, tip, panels: [], built: 0 };
  }

  private newPanel(view: RiderView) {
    const el = document.createElement('div');
    el.className = 'lc-seg';
    view.trail.appendChild(el);
    return el;
  }

  // Turns each corner the sim has added into a finished panel, and removes panels for dropped corners.
  private syncWalls(rider: Rider, view: RiderView) {
    const finished = rider.dropped + rider.pts.length - 1;
    for (; view.built < finished; view.built++) {
      const local = view.built - rider.dropped;
      if (local < 0) continue;
      place(view.tip, rider.pts[local], rider.pts[local + 1]);
      view.panels.push({ index: view.built, el: view.tip });
      view.tip = this.newPanel(view);
    }
    while (view.panels.length > 0 && view.panels[0].index < rider.dropped) view.panels.shift()?.el.remove();

    if (this.seenRebases === this.sim.rebases) return;
    for (const panel of view.panels) {
      const local = panel.index - rider.dropped;
      place(panel.el, rider.pts[local], rider.pts[local + 1]);
    }
  }

  paint() {
    const { sim } = this;
    sim.riders.forEach((rider, i) => {
      const view = this.views[i];
      this.syncWalls(rider, view);
      view.el.style.setProperty('--x', sim.screenX(rider).toFixed(2));
      view.el.style.setProperty('--z', rider.z.toFixed(2));
      place(view.tip, rider.pts[rider.pts.length - 1], { s: rider.s, z: rider.z });
    });
    this.seenRebases = sim.rebases;
    this.stage.style.setProperty('--off', sim.off.toFixed(2));
    this.stage.style.setProperty('--fo', (sim.off % 100).toFixed(2));
  }
}

// Scales the 960x400 stage to cover the frame and centres the crop.
function fitStageToFrame(stage: HTMLElement, frame: HTMLElement) {
  const width = frame.clientWidth || STAGE_WIDTH;
  const height = frame.clientHeight || STAGE_HEIGHT;
  const scale = Math.max(width / STAGE_WIDTH, height / STAGE_HEIGHT);
  stage.style.setProperty('--k', String(scale));
  stage.style.setProperty('--ox', `${((width - STAGE_WIDTH * scale) / 2).toFixed(1)}px`);
  stage.style.setProperty('--oy', `${((height - STAGE_HEIGHT * scale) / 2).toFixed(1)}px`);
}

export function startLightCycle(frame: HTMLElement) {
  const stage = queryRequired(frame, '.lc-stage');
  fitStageToFrame(stage, frame);
  new ResizeObserver(() => fitStageToFrame(stage, frame)).observe(frame);

  const race = new RaceView(stage);
  race.paint();

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let frameOnScreen = true;
  let rafId = 0;
  let lastTime = 0;

  const loop = (time: number) => {
    const dt = Math.min(0.05, Math.max(0, (time - lastTime) / 1000));
    lastTime = time;
    race.advance(dt);
    race.paint();
    rafId = requestAnimationFrame(loop);
  };

  // Runs only while the hero is on screen, the tab is visible, and motion is allowed.
  const syncLoop = () => {
    const shouldRun = frameOnScreen && !document.hidden && !reducedMotion.matches;
    if (shouldRun && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    } else if (!shouldRun && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  new IntersectionObserver((entries) => {
    frameOnScreen = entries[entries.length - 1].isIntersecting;
    syncLoop();
  }).observe(frame);
  document.addEventListener('visibilitychange', syncLoop);
  reducedMotion.addEventListener('change', syncLoop);
  syncLoop();
}
