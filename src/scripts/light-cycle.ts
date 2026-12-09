import { EYE_DISTANCE, INITIAL_RIDERS, INITIAL_WALL_LENGTH, LANES, wallPlacement } from './light-cycle-geometry';
import type { RiderId, TrackPoint } from './light-cycle-geometry';

const STAGE_WIDTH = 960;
const STAGE_HEIGHT = 400;

const SPEED = 260;
const AGGRESSION = 0.6;
const GAP = 75;
const TURN_SECONDS = 0.22;
// Keeps the numbers small: the floor offset is wound back by this much when it grows past it.
const OFFSET_WRAP = 40000;

interface Turn {
  from: number;
  to: number;
  toLane: number;
  t: number;
}

interface Rider {
  id: RiderId;
  el: HTMLElement;
  trail: HTMLElement;
  lane: number;
  s: number;
  z: number;
  /** Distance ridden straight since the last corner. */
  run: number;
  turn: Turn | null;
  pts: TrackPoint[];
  segs: HTMLElement[];
  tip: HTMLElement;
}

type Phase = 'idle' | 'cut' | 'leadTurn' | 'wait' | 'followTurn' | 'pass';

function queryRequired(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Light cycle markup is missing ${selector}`);
  return found;
}

class Race {
  private readonly stage: HTMLElement;
  private readonly riders: Rider[];
  private lead: Rider;
  private chase: Rider;
  private phase: Phase = 'idle';
  // off = how far the floor has scrolled.
  private off = 0;
  private turnTimer = 0.8;
  private swapTimer = 4 + Math.random() * 4;
  private cornerS = 0;
  private followLane = 0;
  private waited = 0;
  private passGap = 0;

  constructor(stage: HTMLElement) {
    this.stage = stage;
    const a = this.createRider('a');
    const b = this.createRider('b');
    this.riders = [a, b];
    this.lead = a;
    this.chase = b;
  }

  private createRider(id: RiderId): Rider {
    const { lane, s } = INITIAL_RIDERS[id];
    const z = LANES[lane];
    const trail = queryRequired(this.stage, `[data-trail="${id}"]`);
    const rider: Rider = {
      id,
      el: queryRequired(this.stage, `[data-bike="${id}"]`),
      trail,
      lane,
      s,
      z,
      run: 400,
      turn: null,
      pts: [{ s: s - INITIAL_WALL_LENGTH, z }],
      segs: [],
      tip: queryRequired(trail, '.lc-seg'),
    };
    this.adoptTip(rider);
    return rider;
  }

  // The build-time still frame already holds one wall panel per rider. Reuse it as the live tip.
  private adoptTip(rider: Rider) {
    rider.trail.replaceChildren(rider.tip);
  }

  private newSegment(rider: Rider) {
    const el = document.createElement('div');
    el.className = 'lc-seg';
    rider.trail.appendChild(el);
    return el;
  }

  private place(el: HTMLElement, from: TrackPoint, to: TrackPoint) {
    const { width, transform } = wallPlacement(from, to);
    el.style.width = width;
    el.style.transform = transform;
  }

  private corner(rider: Rider) {
    const point = { s: rider.s, z: rider.z };
    this.place(rider.tip, rider.pts[rider.pts.length - 1], point);
    rider.segs.push(rider.tip);
    rider.pts.push(point);
    rider.tip = this.newSegment(rider);
  }

  // True when a rider can enter this lane at track position s without meeting a light wall at or ahead of it.
  private free(lane: number, s: number, self: Rider) {
    const z = LANES[lane];
    for (const other of this.riders) {
      const p = other.pts;
      for (let i = 0; i + 1 < p.length; i++) {
        if (p[i].z === z && p[i + 1].z === z && Math.max(p[i].s, p[i + 1].s) >= s - 40) return false;
      }
      if (other !== self && !other.turn && other.z === z && other.s >= s - 40) return false;
      if (other !== self && other.turn && other.turn.to === z) return false;
    }
    return true;
  }

  private begin(rider: Rider, lane: number) {
    this.corner(rider);
    rider.turn = { from: rider.z, to: LANES[lane], toLane: lane, t: 0 };
  }

  private rest() {
    this.phase = 'idle';
    this.turnTimer = 0.35 + Math.random() * 1.5 * (1.3 - AGGRESSION);
  }

  // The leader picks a move at random.
  // Lead: it turns away from the chaser, and the chaser follows it round the same corner a moment later.
  // Cut: it turns into the chaser's lane, and the chaser gets out of the way in the same instant.
  private decide() {
    const leader = this.lead;
    const chaser = this.chase;
    const direction = Math.sign(chaser.lane - leader.lane);
    const laneCount = LANES.length;
    const away = leader.lane - direction;
    const dodge = chaser.lane + direction;
    const canLead = away >= 0 && away < laneCount && this.free(away, leader.s, leader);
    const canCut =
      dodge >= 0 && dodge < laneCount && this.free(chaser.lane, leader.s, leader) && this.free(dodge, chaser.s, chaser);
    if (!canLead && !canCut) return false;
    if (canLead && (!canCut || Math.random() < 0.65)) {
      this.cornerS = leader.s;
      this.followLane = leader.lane;
      this.waited = 0;
      this.begin(leader, away);
      this.phase = 'leadTurn';
    } else {
      this.begin(leader, chaser.lane);
      this.begin(chaser, dodge);
      this.phase = 'cut';
    }
    return true;
  }

  private startPass() {
    this.phase = 'pass';
    this.passGap = 60 + Math.random() * 35;
    this.swapTimer = 3 + Math.random() * 5 * (1.4 - AGGRESSION);
  }

  advance(dt: number) {
    // The floor scrolls at one constant speed, always.
    this.off += SPEED * dt;
    for (const rider of this.riders) this.moveRider(rider, dt);

    const leader = this.lead;
    const chaser = this.chase;
    const leaderX = leader.s - this.off;
    const chaserX = chaser.s - this.off;
    // Riders only ever gain ground: after a corner they surge forward to their marks.
    const surgeLeader = () => {
      const want = Math.max(40, chaserX + GAP);
      if (!leader.turn && leaderX < want) leader.s += Math.min(0.5 * SPEED * dt, want - leaderX);
    };
    const surgeChaser = () => {
      const want = leaderX - GAP;
      if (!chaser.turn && chaserX < want) chaser.s += Math.min(0.5 * SPEED * dt, want - chaserX);
    };

    if (this.phase === 'cut') {
      if (!leader.turn && !chaser.turn) this.rest();
    } else if (this.phase === 'leadTurn') {
      if (!leader.turn) this.phase = 'wait';
    } else if (this.phase === 'wait') {
      surgeLeader();
      this.waited += dt;
      if (chaser.s >= this.cornerS + 45 && (this.free(this.followLane, chaser.s, chaser) || this.waited > 3)) {
        this.begin(chaser, this.followLane);
        this.phase = 'followTurn';
      }
    } else if (this.phase === 'followTurn') {
      surgeLeader();
      if (!chaser.turn) this.rest();
    } else if (this.phase === 'pass') {
      // The chaser pulls ahead and takes over as leader.
      chaser.s += 0.6 * SPEED * dt;
      if (chaser.s >= leader.s + this.passGap) {
        this.lead = chaser;
        this.chase = leader;
        this.phase = 'idle';
        this.turnTimer = 0.3 + Math.random() * 0.5;
      }
    } else {
      surgeLeader();
      surgeChaser();
      // Rare: too far right with nowhere to turn. Ease back very slowly.
      if (leaderX > 130) {
        leader.s -= 0.06 * SPEED * dt;
        chaser.s -= 0.06 * SPEED * dt;
      }
      this.swapTimer -= dt;
      this.turnTimer -= dt;
      const gap = leader.s - chaser.s;
      const ready = gap >= 55 && Math.min(leader.run, chaser.run) > 60;
      if (this.swapTimer <= 0 && ready && leaderX < 70) this.startPass();
      else if (this.turnTimer <= 0 && ready) {
        if (!this.decide() && leaderX < 70) this.startPass();
      }
    }

    this.dropOffscreenWalls();
    this.wrapOffset();
  }

  private moveRider(rider: Rider, dt: number) {
    if (!rider.turn) {
      // Riding straight keeps pace with the floor.
      rider.s += SPEED * dt;
      rider.run += SPEED * dt;
      return;
    }
    // A quick square corner across to the next lane.
    const turn = rider.turn;
    turn.t = Math.min(1, turn.t + dt / TURN_SECONDS);
    const eased = turn.t * turn.t * (3 - 2 * turn.t);
    rider.z = turn.from + (turn.to - turn.from) * eased;
    if (turn.t >= 1) {
      rider.z = turn.to;
      rider.lane = turn.toLane;
      rider.run = 0;
      rider.turn = null;
      this.corner(rider);
    }
  }

  private dropOffscreenWalls() {
    for (const rider of this.riders) {
      while (rider.pts.length > 2 && 480 + ((rider.pts[1].s - this.off) * EYE_DISTANCE) / rider.pts[1].z < -60) {
        rider.pts.shift();
        rider.segs.shift()?.remove();
      }
    }
  }

  private wrapOffset() {
    if (this.off <= OFFSET_WRAP) return;
    this.off -= OFFSET_WRAP;
    this.cornerS -= OFFSET_WRAP;
    for (const rider of this.riders) {
      rider.s -= OFFSET_WRAP;
      rider.pts.forEach((point) => {
        point.s -= OFFSET_WRAP;
      });
      rider.segs.forEach((seg, i) => this.place(seg, rider.pts[i], rider.pts[i + 1]));
    }
  }

  paint() {
    for (const rider of this.riders) {
      rider.el.style.setProperty('--x', (rider.s - this.off).toFixed(2));
      rider.el.style.setProperty('--z', rider.z.toFixed(2));
      this.place(rider.tip, rider.pts[rider.pts.length - 1], { s: rider.s, z: rider.z });
    }
    this.stage.style.setProperty('--off', this.off.toFixed(2));
    this.stage.style.setProperty('--fo', (this.off % 100).toFixed(2));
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

  const race = new Race(stage);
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
