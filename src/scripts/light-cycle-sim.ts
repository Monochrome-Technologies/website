// The race rules, with no DOM. light-cycle.ts maps this state onto elements.
// Coordinates: a rider's screen x is s minus the floor offset, and z is the lane depth.
import { EYE_DISTANCE, INITIAL_RIDERS, INITIAL_WALL_LENGTH, LANES } from './light-cycle-geometry';
import type { RiderId, TrackPoint } from './light-cycle-geometry';

export type Random = () => number;

export interface Turn {
  from: number;
  to: number;
  toLane: number;
  t: number;
}

export interface Rider {
  id: RiderId;
  lane: number;
  s: number;
  z: number;
  /** Distance ridden straight since the last corner. */
  run: number;
  turn: Turn | null;
  /** Corners of the light wall, oldest first. The wall runs on from the last one to the rider. */
  pts: TrackPoint[];
  /** How many old corners have been dropped from the front of pts. */
  dropped: number;
  /** Speed relative to the floor. Negative means falling back. */
  pace: number;
  /** Extra pull toward the front while a rider is pressing a move, eased in and out. */
  pushLevel: number;
  push: { amount: number; until: number } | null;
  noise: SmoothNoise;
  /** After the first turn of a double lane change: which way, and how far to ride before the second. */
  secondTurn: { direction: number; afterRun: number } | null;
}

interface Box {
  s0: number;
  s1: number;
  z0: number;
  z1: number;
}

interface Dodge {
  lane: number;
  delay: number;
}

// Knobs. Larger numbers in the move weights and pace limits make the race more aggressive.

/** Floor scroll speed. Riders cruise at this speed and pull ahead or fall back around it. */
export const SPEED = 260;
const TURN_SECONDS = 0.22;
const STEP_SECONDS = 1 / 60;
// Keeps the numbers small: the floor offset is wound back by this much when it grows past it.
const OFFSET_WRAP = 40000;

const PACE_FALLING_BACK = 0.4 * SPEED;
const PACE_SURGING = 0.55 * SPEED;
const PACE_CHANGE_RATE = 1.1 * SPEED;
const PACE_GAIN = 1.4;
const NOISE_KNOT_SECONDS = { min: 1.5, max: 3.5 };
// Where a rider's noise aims on screen. Riders slow to a halt at the left limit and stop gaining at the right.
const TARGET_X = { min: -35, max: 128 };
const TARGET_CENTRE_X = 45;
const NOISE_SWING_X = 40;
// The leader aims further forward than the chaser, so the lead only changes when the chaser presses a pass.
const LEAD_BONUS_X = 22;
const LEFT_LIMIT_X = -65;
const RIGHT_LIMIT_X = 135;
const LIMIT_EASE = 30;
// A turn costs about 57 of screen x, because the rider's track position stands still while it turns.
// These keep the rider from turning when that would carry it past the left edge of its range.
const MIN_X_TO_TURN = -35;
const MIN_X_TO_DODGE = -30;

const DECISION_SECONDS = { min: 0.6, max: 2 };
const QUIET_SECONDS = { min: 1.2, max: 2.5 };
const PUSH = { amount: 70, minSeconds: 2, maxSeconds: 4 };
const PUSH_EASE = 3;
const LEAD_CHANGE_DISTANCE = 12;
const CUT_AFTER_PASS_CHANCE = 0.85;
const CUT_WAIT_SECONDS = 4;
const MAX_CUT_LANES = 2;
// The chaser shadows the leader, answering its lane changes a beat later.
const FOLLOW_CHANCE = 0.8;
const FOLLOW_DELAY_SECONDS = { min: 0.3, max: 0.9 };
const FOLLOW_WAIT_SECONDS = 1.5;

// Safety geometry. The margins are generous so the walls never look touched.
const MIN_RUN_BETWEEN_TURNS = 70;
const MIN_RUN_BEFORE_DODGE = 40;
const WALL_MARGIN = 30;
const LANE_CLEARANCE = 50;
const BODY_LENGTH = 60;
const BODY_DEPTH = 100;
const MIN_CUT_GAP = 120;
// The victim swerves almost at once, never later than it safely can.
const DODGE_DELAY_SECONDS = { min: 0.02, max: 0.1 };
// How close the victim may come to the cutter's new wall before it must be turning.
const DODGE_CLEARANCE = BODY_LENGTH + 10;
const EASE_OFF_PACE = 0.15 * SPEED;

// Walls whose far end has scrolled this far left of the stage are no longer needed.
const VIEW_CENTER_X = 480;
const CULL_X = -60;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function between(random: Random, min: number, max: number) {
  return min + random() * (max - min);
}

function segmentBox(from: TrackPoint, to: TrackPoint): Box {
  return {
    s0: Math.min(from.s, to.s),
    s1: Math.max(from.s, to.s),
    z0: Math.min(from.z, to.z),
    z1: Math.max(from.z, to.z),
  };
}

function overlaps(a: Box, b: Box) {
  return a.s0 <= b.s1 && a.s1 >= b.s0 && a.z0 <= b.z1 && a.z1 >= b.z0;
}

// Smooth random wandering between -1 and 1: eased steps between random knots at random intervals.
class SmoothNoise {
  private from: number;
  private to: number;
  private fromTime = 0;
  private toTime: number;

  constructor(
    private readonly random: Random,
    start: number,
  ) {
    this.from = start;
    this.to = start;
    this.toTime = 0;
  }

  value(time: number) {
    while (time >= this.toTime) {
      this.from = this.to;
      this.to = between(this.random, -1, 1);
      this.fromTime = this.toTime;
      this.toTime += between(this.random, NOISE_KNOT_SECONDS.min, NOISE_KNOT_SECONDS.max);
    }
    const progress = (time - this.fromTime) / (this.toTime - this.fromTime);
    const eased = progress * progress * (3 - 2 * progress);
    return this.from + (this.to - this.from) * eased;
  }
}

export class RaceSim {
  readonly riders: Rider[];
  /** How far the floor has scrolled. */
  off = 0;
  /** Counts how often positions were wound back, so the renderer knows to place every wall again. */
  rebases = 0;
  time = 0;

  private leader: Rider;
  private nextDecisionAt = 0.4;
  private cut: { cutter: Rider; startAt: number; expiresAt: number } | null = null;
  // The rider who is being cut off. It leaves the lane after a short delay, easing off until then.
  private dodge: { victim: Rider; lane: number; dueAt: number; started: boolean } | null = null;
  private follow: { follower: Rider; startAt: number; expiresAt: number } | null = null;

  constructor(private readonly random: Random = Math.random) {
    this.riders = [this.createRider('a'), this.createRider('b')];
    this.leader = this.riders[0];
  }

  advance(seconds: number) {
    let left = seconds;
    while (left > 1e-9) {
      const step = Math.min(STEP_SECONDS, left);
      this.step(step);
      left -= step;
    }
  }

  screenX(rider: Rider) {
    return rider.s - this.off;
  }

  private createRider(id: RiderId): Rider {
    const { lane, s } = INITIAL_RIDERS[id];
    const z = LANES[lane];
    // Start the noise where the rider already is, so the race opens without a lurch.
    const bonus = id === 'a' ? LEAD_BONUS_X : -LEAD_BONUS_X;
    const startNoise = (s - TARGET_CENTRE_X - bonus) / NOISE_SWING_X;
    return {
      id,
      lane,
      s,
      z,
      run: 400,
      turn: null,
      pts: [{ s: s - INITIAL_WALL_LENGTH, z }],
      dropped: 0,
      pace: 0,
      pushLevel: 0,
      push: null,
      noise: new SmoothNoise(this.random, clamp(startNoise, -1, 1)),
      secondTurn: null,
    };
  }

  private other(rider: Rider) {
    return rider === this.riders[0] ? this.riders[1] : this.riders[0];
  }

  private step(dt: number) {
    this.time += dt;
    this.off += SPEED * dt;
    for (const rider of this.riders) {
      this.updatePace(rider, dt);
      this.moveRider(rider, dt);
    }
    this.runDodge();
    this.runSecondTurns();
    this.runCut();
    this.runFollow();
    this.runDirector();
    this.trackLead();
    this.dropOffscreenWalls();
    this.wrapOffset();
  }

  // Pace follows a noise-driven target position on screen, so the gap opens and closes smoothly.
  private updatePace(rider: Rider, dt: number) {
    const x = this.screenX(rider);
    const pushing = rider.push && this.time < rider.push.until ? rider.push.amount : 0;
    rider.pushLevel += (pushing - rider.pushLevel) * Math.min(1, PUSH_EASE * dt);

    const roleBonus = rider === this.leader ? LEAD_BONUS_X : -LEAD_BONUS_X;
    const noiseTarget = TARGET_CENTRE_X + roleBonus + NOISE_SWING_X * rider.noise.value(this.time);
    const target = clamp(noiseTarget + rider.pushLevel, TARGET_X.min, TARGET_X.max);

    const beingCut = this.dodge?.victim === rider && !this.dodge.started;
    const wanted = beingCut ? -EASE_OFF_PACE : PACE_GAIN * (target - x);
    const clampedWanted = clamp(wanted, -PACE_FALLING_BACK, PACE_SURGING);
    const change = clamp(clampedWanted - rider.pace, -PACE_CHANGE_RATE * dt, PACE_CHANGE_RATE * dt);

    const slowestHere = -PACE_FALLING_BACK * clamp((x - LEFT_LIMIT_X) / LIMIT_EASE, 0, 1);
    const fastestHere = PACE_SURGING * clamp((RIGHT_LIMIT_X - x) / LIMIT_EASE, 0, 1);
    rider.pace = clamp(rider.pace + change, slowestHere, fastestHere);
  }

  private moveRider(rider: Rider, dt: number) {
    if (!rider.turn) {
      const distance = (SPEED + rider.pace) * dt;
      rider.s += distance;
      rider.run += distance;
      return;
    }
    // A quick square corner across to the next lane. The rider's track position stands still meanwhile.
    const turn = rider.turn;
    turn.t = Math.min(1, turn.t + dt / TURN_SECONDS);
    const eased = turn.t * turn.t * (3 - 2 * turn.t);
    rider.z = turn.from + (turn.to - turn.from) * eased;
    if (turn.t >= 1) {
      rider.z = turn.to;
      rider.lane = turn.toLane;
      rider.run = 0;
      rider.turn = null;
      rider.pts.push({ s: rider.s, z: rider.z });
    }
  }

  private beginTurn(rider: Rider, lane: number) {
    rider.pts.push({ s: rider.s, z: rider.z });
    rider.turn = { from: rider.z, to: LANES[lane], toLane: lane, t: 0 };
  }

  // Light walls as boxes: the finished corners, the live stretch to the rider, and where a turn is heading.
  private wallBoxes(rider: Rider, includeLiveWall: boolean) {
    const boxes: Box[] = [];
    const pts = rider.pts;
    for (let i = 0; i + 1 < pts.length; i++) boxes.push(segmentBox(pts[i], pts[i + 1]));
    if (!includeLiveWall) return boxes;

    const head = { s: rider.s, z: rider.z };
    boxes.push(segmentBox(pts[pts.length - 1], head));
    if (rider.turn) {
      const destination = { s: rider.s, z: rider.turn.to };
      boxes.push(segmentBox(head, destination));
      boxes.push({ s0: rider.s, s1: Infinity, z0: destination.z, z1: destination.z });
    }
    return boxes;
  }

  // True when a turn started anywhere between sFrom and sTo meets no wall and no rider,
  // and the lane it ends in is free all the way ahead.
  private pathClear(rider: Rider, toLane: number, sFrom: number, sTo: number, extraWalls: Box[]) {
    const other = this.other(rider);
    const zFrom = rider.z;
    const zTo = LANES[toLane];
    const startSideEdge = zFrom + Math.sign(zTo - zFrom) * LANE_CLEARANCE;

    const sweep: Box = {
      s0: sFrom - WALL_MARGIN,
      s1: sTo + WALL_MARGIN,
      z0: Math.min(startSideEdge, zTo),
      z1: Math.max(startSideEdge, zTo),
    };
    const laneAhead: Box = { s0: sFrom - WALL_MARGIN, s1: Infinity, z0: zTo, z1: zTo };
    const walls = [...this.wallBoxes(other, true), ...this.wallBoxes(rider, false), ...extraWalls];
    if (walls.some((wall) => overlaps(wall, sweep) || overlaps(wall, laneAhead))) return false;

    const otherZ = {
      min: Math.min(other.z, other.turn?.to ?? other.z),
      max: Math.max(other.z, other.turn?.to ?? other.z),
    };
    const closeAlongTrack = other.s > sFrom - BODY_LENGTH && other.s < sTo + BODY_LENGTH;
    const closeInDepth =
      otherZ.max >= Math.min(zFrom, zTo) - BODY_DEPTH && otherZ.min <= Math.max(zFrom, zTo) + BODY_DEPTH;
    return !(closeAlongTrack && closeInDepth);
  }

  // Decides whether a turn is safe, and whether it cuts in front of the other rider.
  // A cut is only allowed when the other rider has a lane to dodge into, found in advance.
  private assess(rider: Rider, toLane: number, allowCut: boolean): { dodge: Dodge | null } | null {
    if (!this.pathClear(rider, toLane, rider.s, rider.s, [])) return null;

    const other = this.other(rider);
    const zFrom = rider.z;
    const zTo = LANES[toLane];
    const otherLaneZ = other.turn ? other.turn.to : other.z;
    const crossesOtherLane = otherLaneZ >= Math.min(zFrom, zTo) && otherLaneZ <= Math.max(zFrom, zTo);
    if (!crossesOtherLane || other.s >= rider.s + BODY_LENGTH) return { dodge: null };

    if (!allowCut || this.dodge || other.turn) return null;
    if (rider.s - other.s < MIN_CUT_GAP || other.run < MIN_RUN_BEFORE_DODGE) return null;
    if (this.screenX(other) < MIN_X_TO_DODGE) return null;

    const newWalls: Box[] = [
      { s0: rider.s, s1: rider.s, z0: Math.min(zFrom, zTo), z1: Math.max(zFrom, zTo) },
      { s0: rider.s, s1: Infinity, z0: zTo, z1: zTo },
    ];
    const dodge = this.findDodge(other, newWalls, rider.s);
    return dodge ? { dodge } : null;
  }

  private findDodge(victim: Rider, newWalls: Box[], cutAt: number): Dodge | null {
    // The cutter stands still along the track while it turns, so only the victim's own speed closes the gap.
    const victimSpeed = SPEED + Math.max(victim.pace, 0);
    const safeDelay = (cutAt - victim.s - DODGE_CLEARANCE) / victimSpeed;
    const delay = clamp(
      safeDelay,
      DODGE_DELAY_SECONDS.min,
      between(this.random, DODGE_DELAY_SECONDS.min, DODGE_DELAY_SECONDS.max),
    );
    const reach = victimSpeed * delay;

    const candidates: number[] = [];
    for (const distance of [1, 2]) {
      const pair = [victim.lane - distance, victim.lane + distance].filter((lane) => lane >= 0 && lane < LANES.length);
      if (this.random() < 0.5) pair.reverse();
      candidates.push(...pair);
    }
    const lane = candidates.find((candidate) =>
      this.pathClear(victim, candidate, victim.s, victim.s + reach, newWalls),
    );
    if (lane === undefined) return null;
    return { lane, delay };
  }

  private canTurn(rider: Rider) {
    return !rider.turn && !this.dodge && rider.run >= MIN_RUN_BETWEEN_TURNS && this.screenX(rider) >= MIN_X_TO_TURN;
  }

  private tryTurn(rider: Rider, lane: number, allowCut: boolean) {
    if (lane < 0 || lane >= LANES.length || lane === rider.lane || !this.canTurn(rider)) return false;
    const plan = this.assess(rider, lane, allowCut);
    if (!plan) return false;

    this.beginTurn(rider, lane);
    if (plan.dodge) {
      const victim = this.other(rider);
      victim.secondTurn = null;
      this.dodge = { victim, lane: plan.dodge.lane, dueAt: this.time + plan.dodge.delay, started: false };
    }
    return true;
  }

  private runDodge() {
    const dodge = this.dodge;
    if (!dodge) return;
    const victim = dodge.victim;
    if (dodge.started) {
      if (!victim.turn) this.dodge = null;
      return;
    }
    if (this.time < dodge.dueAt) return;

    const lanes = [dodge.lane, ...LANES.keys()].filter((lane) => lane !== victim.lane);
    const lane = lanes.find((candidate) => this.pathClear(victim, candidate, victim.s, victim.s, []));
    if (lane === undefined) return;
    this.beginTurn(victim, lane);
    dodge.started = true;
  }

  private runSecondTurns() {
    for (const rider of this.riders) {
      const second = rider.secondTurn;
      if (!second || rider.turn) continue;
      if (rider.run > 400) rider.secondTurn = null;
      else if (rider.run >= second.afterRun && this.canTurn(rider)) {
        rider.secondTurn = null;
        this.tryTurn(rider, rider.lane + second.direction, false);
      }
    }
  }

  private runCut() {
    const cut = this.cut;
    if (!cut) return;
    const victim = this.other(cut.cutter);
    const gap = cut.cutter.s - victim.s;
    if (this.time > cut.expiresAt || Math.abs(cut.cutter.lane - victim.lane) > MAX_CUT_LANES) {
      this.cut = null;
      return;
    }
    if (this.time < cut.startAt) return;
    if (gap < MIN_CUT_GAP) {
      this.pushRider(cut.cutter, PUSH.amount * 1.4);
      this.pushRider(victim, -PUSH.amount / 2);
      return;
    }
    if (this.tryTurn(cut.cutter, victim.lane, true)) this.cut = null;
  }

  // Renewed every step while it matters, so it lapses soon after the reason for it ends.
  private pushRider(rider: Rider, amount: number) {
    rider.push = { amount, until: this.time + 0.4 };
  }

  private trackLead() {
    const challenger = this.other(this.leader);
    if (challenger.s - this.leader.s <= LEAD_CHANGE_DISTANCE) return;
    this.leader = challenger;
    if (this.random() < CUT_AFTER_PASS_CHANCE) {
      const startAt = this.time + between(this.random, 0.4, 1.2);
      this.cut = { cutter: challenger, startAt, expiresAt: startAt + CUT_WAIT_SECONDS };
    }
  }

  private runDirector() {
    if (this.time < this.nextDecisionAt || this.dodge) return;
    this.nextDecisionAt = this.time + between(this.random, DECISION_SECONDS.min, DECISION_SECONDS.max);

    const leader = this.leader;
    const chaser = this.other(leader);
    const gap = leader.s - chaser.s;
    const lanesApart = Math.abs(leader.lane - chaser.lane);
    const moves: Array<[number, () => void]> = [
      [lanesApart >= 2 ? 4 : 0, () => this.moveTowardLeader(chaser)],
      [4, () => this.shiftLane(this.pickRider())],
      [1.2, () => this.doubleShift(this.pickRider())],
      [gap < 170 ? 5 : 1.5, () => this.overtake(chaser)],
      [gap >= 40 ? 4.5 : 0, () => this.block(leader)],
      [1, () => this.goQuiet()],
    ];
    this.pickWeighted(moves)();
  }

  private pickWeighted(moves: Array<[number, () => void]>) {
    let roll = this.random() * moves.reduce((sum, [weight]) => sum + weight, 0);
    for (const [weight, move] of moves) {
      roll -= weight;
      if (roll < 0) return move;
    }
    return moves[moves.length - 1][1];
  }

  private pickRider() {
    return this.riders[this.random() < 0.5 ? 0 : 1];
  }

  // Tries the lanes on either side, in the given order. Returns which way it went, or 0 if it stayed.
  private shiftLane(rider: Rider, preferred?: (lane: number) => number) {
    const sides = [-1, 1];
    if (preferred) sides.sort((a, b) => preferred(rider.lane + a) - preferred(rider.lane + b));
    else if (this.random() < 0.5) sides.reverse();
    const direction = sides.find((side) => this.tryTurn(rider, rider.lane + side, false));
    if (direction && rider === this.leader) this.maybeFollow(this.other(rider));
    return direction ?? 0;
  }

  private maybeFollow(follower: Rider) {
    if (this.random() >= FOLLOW_CHANCE) return;
    const startAt = this.time + between(this.random, FOLLOW_DELAY_SECONDS.min, FOLLOW_DELAY_SECONDS.max);
    this.follow = { follower, startAt, expiresAt: startAt + FOLLOW_WAIT_SECONDS };
  }

  private runFollow() {
    const follow = this.follow;
    if (!follow || this.time < follow.startAt) return;
    if (this.time > follow.expiresAt || follow.follower === this.leader || this.moveTowardLeader(follow.follower)) {
      this.follow = null;
    }
  }

  // One lane toward the leader, stopping beside its wall rather than behind it.
  private moveTowardLeader(chaser: Rider) {
    const leaderLane = this.leader.turn ? this.leader.turn.toLane : this.leader.lane;
    if (Math.abs(leaderLane - chaser.lane) < 2) return false;
    return this.tryTurn(chaser, chaser.lane + Math.sign(leaderLane - chaser.lane), false);
  }

  private doubleShift(rider: Rider) {
    const direction = this.shiftLane(rider);
    if (direction) rider.secondTurn = { direction, afterRun: between(this.random, 70, 130) };
  }

  // The trailing rider presses on and moves to a lane beside the leader. Leadership changes when the pass lands.
  private overtake(trailer: Rider) {
    const leader = this.other(trailer);
    trailer.push = { amount: PUSH.amount, until: this.time + between(this.random, PUSH.minSeconds, PUSH.maxSeconds) };
    this.shiftLane(trailer, (lane) => Math.abs(lane - leader.lane) + this.random() * 0.1);
  }

  // The leader looks to move into the chaser's lane ahead of it.
  private block(leader: Rider) {
    const startAt = this.time + between(this.random, 0.2, 0.7);
    this.cut = { cutter: leader, startAt, expiresAt: startAt + CUT_WAIT_SECONDS };
  }

  private goQuiet() {
    this.nextDecisionAt = this.time + between(this.random, QUIET_SECONDS.min, QUIET_SECONDS.max);
  }

  private dropOffscreenWalls() {
    for (const rider of this.riders) {
      while (rider.pts.length > 2) {
        const corner = rider.pts[1];
        const screenX = VIEW_CENTER_X + ((corner.s - this.off) * EYE_DISTANCE) / corner.z;
        if (screenX >= CULL_X) break;
        rider.pts.shift();
        rider.dropped++;
      }
    }
  }

  private wrapOffset() {
    if (this.off <= OFFSET_WRAP) return;
    this.off -= OFFSET_WRAP;
    this.rebases++;
    for (const rider of this.riders) {
      rider.s -= OFFSET_WRAP;
      for (const point of rider.pts) point.s -= OFFSET_WRAP;
    }
  }
}
