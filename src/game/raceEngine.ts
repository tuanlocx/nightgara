import type {
  GhostFrame,
  RaceConfig,
  RaceEvent,
  RaceEventType,
  RaceMode,
  RaceOutcome,
  RacePhase,
  RaceSnapshot,
  RacerSnapshot,
  ShiftFeedback,
  WeatherType,
} from '../types/race';
import {
  computeWearDelta,
  createRacerRuntime,
  launchRacer,
  runtimeToRaceStats,
  stepCountdownRev,
  stepRacer,
  type PhysicsEvent,
  type PhysicsInput,
  type RacerRuntime,
  type StepContext,
  type WearDelta,
} from './physics';
import { createAIController, updateAIController, type AIController } from './ai';
import { getAudioEngine, type EngineAudio } from './audio';
import { RaceRenderer, type VisualEventType } from './renderer';
import { clamp, clamp01, lerp } from '../utils/math';

export interface RaceEngineOptions {
  canvas: HTMLCanvasElement;
  config: RaceConfig;
  screenShake: boolean;
  onSnapshot: (snapshot: RaceSnapshot) => void;
  onFinish: (outcome: RaceOutcome, wearDelta: WearDelta) => void;
}

const FIXED_DT = 1 / 120;
const COUNTDOWN_SECONDS = 2.7;
const LIGHT_STEP = 0.9;
const SNAPSHOT_INTERVAL_MS = 45; // ~22 Hz UI updates while canvas renders at 60fps
const GHOST_SAMPLE_MS = 50; // 20 Hz ghost recording
const MAX_FRAME_DT = 0.1;
const POST_FINISH_WAIT_SEC = 12;

const KEY_THROTTLE = new Set(['Space']);
const KEY_SHIFT = new Set(['KeyW', 'ArrowUp']);
const KEY_TUCK = new Set(['ShiftLeft', 'ShiftRight']);
const KEY_NITRO = new Set(['KeyN']);

interface PlayerInputState {
  throttle: boolean;
  tuck: boolean;
  shiftQueued: boolean;
  nitroQueued: boolean;
}

function gearLabelOf(gearIndex: number): string {
  return gearIndex < 0 ? 'N' : String(gearIndex + 1);
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export class RaceEngine {
  private config: RaceConfig;
  private mode: RaceMode;
  private weather: WeatherType;
  private onSnapshot: (snapshot: RaceSnapshot) => void;
  private onFinish: (outcome: RaceOutcome, wearDelta: WearDelta) => void;
  private renderer: RaceRenderer;
  private audio: EngineAudio;

  private rafId: number | null = null;
  private running = false;
  private destroyed = false;
  private lastFrameTime = 0;
  private accumulator = 0;

  private phase: 'countdown' | 'racing' | 'ended' = 'countdown';
  private countdownElapsed = 0;
  private lightsOn = 0;
  private greenLight = false;
  private raceElapsedSec = 0;

  private player!: RacerRuntime;
  private rival: RacerRuntime | null = null;
  private rivalController: AIController | null = null;

  private input: PlayerInputState = { throttle: false, tuck: false, shiftQueued: false, nitroQueued: false };

  private events: RaceEvent[] = [];
  private eventCounter = 0;
  private lastEvent: RaceEvent | null = null;
  private liveBanner: RaceSnapshot['liveBanner'] = null;
  private feedback: ShiftFeedback | null = null;
  private feedbackTimer = 0;

  private ghostFrames: GhostFrame[] = [];
  private ghostNextSampleMs = 0;

  private snapshotAccumMs = 0;
  private fps = 60;
  private lastSnapshotAt = 0;
  private playerFinishWallSec: number | null = null;

  private flameCooldown = 0;

  constructor(options: RaceEngineOptions) {
    this.config = options.config;
    this.mode = options.config.mode;
    this.weather = options.config.weather;
    this.onSnapshot = options.onSnapshot;
    this.onFinish = options.onFinish;
    this.audio = getAudioEngine();
    this.renderer = new RaceRenderer(options.canvas, options.config, options.screenShake);

    this.setupRacers();
    this.attachListeners();
  }

  // ── Setup ──────────────────────────────────────────────────────────────────

  private setupRacers(): void {
    const cfg = this.config;
    this.player = createRacerRuntime('player', cfg.playerName || 'Bạn', true, cfg.playerBuild);
    this.player.isGhost = false;

    if (cfg.mode === 'race' && cfg.rival) {
      const rivalBuild = cfg.rival.build;
      this.rival = createRacerRuntime('rival', cfg.rival.name, false, rivalBuild);
      this.rivalController = createAIController(cfg.rival.ai, 23);
    } else {
      this.rival = null;
      this.rivalController = null;
    }
    this.ghostFrames = [{ t: 0, distance: 0, speed: 0, wheelie: 0 }];
    this.ghostNextSampleMs = GHOST_SAMPLE_MS;
  }

  private attachListeners(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private detachListeners(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (this.destroyed || isTypingTarget(event.target)) return;
    const code = event.code;
    if (KEY_THROTTLE.has(code)) {
      event.preventDefault();
      this.input.throttle = true;
      return;
    }
    if (KEY_TUCK.has(code)) {
      event.preventDefault();
      this.input.tuck = true;
      return;
    }
    if (event.repeat) return;
    if (KEY_SHIFT.has(code)) {
      event.preventDefault();
      this.requestShift();
    } else if (KEY_NITRO.has(code)) {
      event.preventDefault();
      this.requestNitro();
    }
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    const code = event.code;
    if (KEY_THROTTLE.has(code)) {
      this.input.throttle = false;
    } else if (KEY_TUCK.has(code)) {
      this.input.tuck = false;
    }
  };

  private handleBlur = (): void => {
    this.input.throttle = false;
    this.input.tuck = false;
  };

  // ── Public touch control API ───────────────────────────────────────────────

  setThrottle(pressed: boolean): void {
    this.input.throttle = pressed;
  }

  setTuck(pressed: boolean): void {
    this.input.tuck = pressed;
  }

  requestShift(): void {
    if (this.destroyed) return;
    this.input.shiftQueued = true;
  }

  requestNitro(): void {
    if (this.destroyed) return;
    this.input.nitroQueued = true;
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  start(): void {
    if (this.running || this.destroyed) return;
    this.running = true;
    this.lastFrameTime = performance.now();
    this.lastSnapshotAt = this.lastFrameTime;
    void this.audio.unlock();
    this.audio.setMuted(this.audio.isMuted());
    this.audio.startEngine(this.config.playerVisual.exhaustStyle);
    this.audio.setScreech(0);
    this.rafId = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.detachListeners();
    this.audio.setScreech(0);
    this.audio.stopEngine();
    this.renderer.dispose();
  }

  // ── Main loop ──────────────────────────────────────────────────────────────

  private frame = (now: number): void => {
    if (this.destroyed || !this.running) return;
    const rawDtMs = now - this.lastFrameTime;
    this.lastFrameTime = now;
    const dt = clamp(rawDtMs / 1000, 0, MAX_FRAME_DT);
    if (rawDtMs > 0) {
      const instantFps = 1000 / Math.max(1, rawDtMs);
      this.fps = lerp(this.fps, clamp(instantFps, 10, 144), 0.08);
    }

    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 12 && this.phase !== 'ended') {
      this.simulate(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps += 1;
    }
    if (this.phase === 'ended') {
      this.accumulator = 0;
      return;
    }

    const snapshot = this.buildSnapshot();
    this.renderer.render(snapshot, dt);
    this.updateAudio(snapshot);

    this.snapshotAccumMs += rawDtMs;
    const throttleInterval = snapshot.phase === 'countdown' ? 0 : SNAPSHOT_INTERVAL_MS;
    if (this.snapshotAccumMs >= throttleInterval && now - this.lastSnapshotAt >= 30) {
      this.snapshotAccumMs = 0;
      this.lastSnapshotAt = now;
      this.onSnapshot(snapshot);
    }

    this.rafId = requestAnimationFrame(this.frame);
  };

  private simulate(dt: number): void {
    if (this.phase === 'countdown') {
      this.simulateCountdown(dt);
      return;
    }
    if (this.phase === 'racing') {
      this.simulateRacing(dt);
    }
  }

  private simulateCountdown(dt: number): void {
    const prevElapsed = this.countdownElapsed;
    this.countdownElapsed = Math.min(COUNTDOWN_SECONDS, this.countdownElapsed + dt);

    // Christmas tree lights come on at 0.0 / 0.9 / 1.8 seconds.
    const desiredLights = Math.min(3, Math.floor(this.countdownElapsed / LIGHT_STEP + 0.0001));
    while (this.lightsOn < desiredLights) {
      this.lightsOn += 1;
      if (prevElapsed > 0 || this.lightsOn > 1) {
        this.audio.playBeep(this.lightsOn === 1 ? 520 : 600, 0.13, 'count');
      }
    }

    const playerThrottle = this.input.throttle ? 1 : 0;
    stepCountdownRev(this.player, playerThrottle, dt);

    if (this.rival && this.rivalController) {
      const aiInput = updateAIController(this.rivalController, this.rival, {
        phase: 'countdown',
        dt,
        raceTimeMs: 0,
        raceDistance: this.config.distance,
        countdownElapsed: this.countdownElapsed,
      });
      stepCountdownRev(this.rival, aiInput.throttle, dt);
    }

    if (this.countdownElapsed >= COUNTDOWN_SECONDS - 1e-9) {
      this.startRace();
    }
    void prevElapsed;
  }

  private startRace(): void {
    this.phase = 'racing';
    this.greenLight = true;
    this.raceElapsedSec = 0;
    this.audio.playBeep(920, 0.3, 'go');

    const launchEvents: PhysicsEvent[] = [];
    const playerThrottle = this.input.throttle ? 1 : 0;
    launchRacer(this.player, playerThrottle, launchEvents);
    this.handlePhysicsEvents(launchEvents, this.player);

    if (this.rival && this.rivalController) {
      const aiInput = updateAIController(this.rivalController, this.rival, {
        phase: 'countdown',
        dt: 0,
        raceTimeMs: 0,
        raceDistance: this.config.distance,
        countdownElapsed: COUNTDOWN_SECONDS,
      });
      const rivalEvents: PhysicsEvent[] = [];
      launchRacer(this.rival, aiInput.throttle, rivalEvents);
      this.resetAIControllerAfterLaunch(this.rivalController, this.rival);
      this.handleRivalPhysicsEvents(rivalEvents, this.rival);
    }

    this.ghostFrames = [{ t: 0, distance: 0, speed: 0, wheelie: 0 }];
    this.ghostNextSampleMs = GHOST_SAMPLE_MS;
    this.playerFinishWallSec = null;
  }

  private resetAIControllerAfterLaunch(controller: AIController, rival: RacerRuntime): void {
    controller.lastShiftGear = -1;
    controller.liftTimer = 0;
    controller.shiftHold = 0;
    controller.nitroCooldown = 0;
    controller.lastBottles = rival.nitroBottlesLeft;
    controller.heatLift = false;
  }

  private simulateRacing(dt: number): void {
    const raceTimeMs = this.raceElapsedSec * 1000;
    const events: PhysicsEvent[] = [];
    const ctx: StepContext = {
      weather: this.weather,
      raceDistance: this.config.distance,
      raceTimeMs,
      events,
    };

    // ── Player ────────────────────────────────────────────────────────────────
    const playerInput: PhysicsInput = {
      throttle: this.input.throttle ? 1 : 0,
      shift: this.input.shiftQueued,
      tuck: this.input.tuck,
      nitro: this.input.nitroQueued,
    };
    this.input.shiftQueued = false;
    this.input.nitroQueued = false;

    const wasShifting = this.player.shifting;
    const prevNitro = this.player.nitroActive;
    stepRacer(this.player, playerInput, dt, ctx);
    this.handlePhysicsEvents(events, this.player, wasShifting, prevNitro);

    // ── Rival ─────────────────────────────────────────────────────────────────
    if (this.rival && this.rivalController) {
      const rivalInput = updateAIController(this.rivalController, this.rival, {
        phase: 'racing',
        dt,
        raceTimeMs,
        raceDistance: this.config.distance,
        countdownElapsed: COUNTDOWN_SECONDS,
      });
      const rivalEvents: PhysicsEvent[] = [];
      const wasShiftingR = this.rival.shifting;
      const prevNitroR = this.rival.nitroActive;
      stepRacer(this.rival, rivalInput, dt, {
        weather: this.weather,
        raceDistance: this.config.distance,
        raceTimeMs,
        events: rivalEvents,
      });
      this.handleRivalPhysicsEvents(rivalEvents, this.rival, wasShiftingR, prevNitroR);
    }

    this.raceElapsedSec += dt;
    const nowMs = this.raceElapsedSec * 1000;

    // ── Ghost recording at 20 Hz ──────────────────────────────────────────────
    while (nowMs >= this.ghostNextSampleMs && this.ghostNextSampleMs < 3_600_000) {
      this.recordGhostFrame(this.ghostNextSampleMs);
      this.ghostNextSampleMs += GHOST_SAMPLE_MS;
    }

    this.flameCooldown = Math.max(0, this.flameCooldown - dt);
    this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
    if (this.feedbackTimer <= 0) this.feedback = null;

    // ── End conditions ────────────────────────────────────────────────────────
    const playerDone = this.player.finished || this.player.dnf;
    if (playerDone) {
      if (this.playerFinishWallSec === null) this.playerFinishWallSec = this.raceElapsedSec;
      if (this.player.dnf) {
        this.finishRace();
        return;
      }
      const rivalDone = !this.rival || this.rival.finished || this.rival.dnf;
      const waited = this.raceElapsedSec - this.playerFinishWallSec;
      if (rivalDone || waited >= POST_FINISH_WAIT_SEC) {
        this.finishRace();
        return;
      }
    }
    if (this.raceElapsedSec > 180) {
      // Safety valve: never loop forever.
      if (!this.player.dnf) this.player.dnf = true;
      this.finishRace();
    }
  }

  private recordGhostFrame(t: number): void {
    if (this.player.dnf) return;
    const frame: GhostFrame = {
      t,
      distance: Math.min(this.player.distance, this.config.distance + 30),
      speed: this.player.speed,
      wheelie: this.player.wheelieAngle,
    };
    const last = this.ghostFrames[this.ghostFrames.length - 1];
    if (last && Math.abs(last.t - t) < 1) {
      this.ghostFrames[this.ghostFrames.length - 1] = frame;
    } else {
      this.ghostFrames.push(frame);
    }
  }

  // ── Physics event handling ─────────────────────────────────────────────────

  private pushEvent(
    type: RaceEventType,
    text: string,
    subtext: string | undefined,
    tone: NonNullable<RaceSnapshot['liveBanner']>['tone'],
  ): void {
    const timeMs = this.raceElapsedSec * 1000;
    this.eventCounter += 1;
    const ev: RaceEvent = {
      id: this.eventCounter,
      type,
      text,
      subtext,
      timeMs,
    };
    this.events.push(ev);
    if (this.events.length > 16) this.events.splice(0, this.events.length - 16);
    this.lastEvent = ev;
    this.liveBanner = { text, tone, timeMs };
  }

  private handlePhysicsEvents(
    physEvents: PhysicsEvent[],
    _racer: RacerRuntime,
    wasShifting = false,
    prevNitro = false,
  ): void {
    for (const ev of physEvents) {
      // A shift request that was queued while a previous shift was still in
      // progress fires silently after the clutch engages; just announce it
      // once the shift completes on a later tick below.
      if (ev.type === 'shiftGood') continue;

      const visualType = this.toVisualType(ev.type);
      if (visualType) {
        this.renderer.onVisualEvent(visualType, 'player', true);
      }

      switch (ev.type) {
        case 'perfectStart': {
          this.audio.playBackfire('orange');
          this.audio.playShift(true);
          this.pushEvent('perfectStart', 'PERFECT START!', 'Đề-pa chuẩn • +9% lực kéo', 'green');
          break;
        }
        case 'goodStart': {
          this.audio.playBackfire('crackle');
          this.pushEvent('goodStart', 'GOOD START', ev.subtext, 'cyan');
          break;
        }
        case 'badStart': {
          this.audio.playBackfire('crackle');
          this.pushEvent('badStart', 'BAD START', ev.subtext, 'orange');
          break;
        }
        case 'shiftPerfect': {
          this.audio.playShift(true);
          this.audio.playBackfire('blue');
          const kind: ShiftFeedback['kind'] = 'perfect';
          this.feedback = { kind, text: 'PERFECT SHIFT!' };
          this.feedbackTimer = 1.15;
          this.pushEvent('perfectShift', 'PERFECT SHIFT!', ev.subtext ?? 'Chuẩn vòng tua • +7% lực kéo', 'green');
          break;
        }
        case 'shiftEarly': {
          this.audio.playShift(false);
          this.feedback = { kind: 'early', text: 'SANG SỚM!' };
          this.feedbackTimer = 1.0;
          this.pushEvent('earlyShift', ev.text ?? 'HỤT TUA', ev.subtext, 'orange');
          break;
        }
        case 'shiftOverrev': {
          this.audio.playShift(false);
          this.audio.playBackfire('crackle');
          this.feedback = { kind: 'overrev', text: 'QUÁ TUA!' };
          this.feedbackTimer = 1.0;
          this.pushEvent('overRev', 'QUÁ TUA!', 'Over-rev • Máy nóng thêm', 'red');
          break;
        }
        case 'nitroStart': {
          this.audio.playNitro();
          this.pushEvent('nitro', 'NOS!', 'Bình khí cười • Tăng áp tức thời', 'cyan');
          break;
        }
        case 'wheelspinStart': {
          this.audio.playScreech(0.25);
          this.pushEvent('wheelspin', 'WHEELSPIN!', 'Trượt bánh • Bám đường kém', 'red');
          break;
        }
        case 'wheelieDanger': {
          break;
        }
        case 'wheelieOver': {
          this.pushEvent('wheelieOver', 'WHEELIE OVER!', 'Mất lái nhẹ • Nhả ga hoặc lên số', 'red');
          break;
        }
        case 'overheat': {
          this.audio.playOverheat();
          this.pushEvent('overheat', 'QUÁ NHIỆT!', 'Máy quá nóng • Hạ ga hoặc núp gió', 'orange');
          break;
        }
        case 'dnf': {
          this.audio.playDnf();
          this.audio.stopEngine();
          this.pushEvent('dnf', 'LỘT DÊN!', 'Quá nhiệt • DNF', 'red');
          break;
        }
        case 'finish': {
          this.audio.playShift(true);
          this.pushEvent('finish', 'FINISH!', undefined, 'green');
          if (!this.player.dnf) this.recordGhostFrame(this.player.finishTimeMs ?? this.raceElapsedSec * 1000);
          break;
        }
        case 'backfire': {
          // Backfire audio is triggered by the parent event (perfectStart / shiftPerfect)
          break;
        }
        default:
          break;
      }
    }
    void wasShifting;
    void prevNitro;
  }

  private handleRivalPhysicsEvents(
    physEvents: PhysicsEvent[],
    rival: RacerRuntime,
    wasShifting = false,
    prevNitro = false,
  ): void {
    for (const ev of physEvents) {
      if (ev.type === 'backfire' || ev.type === 'shiftGood') continue;
      const visualType = this.toVisualType(ev.type);
      if (visualType) {
        this.renderer.onVisualEvent(visualType, 'rival', false);
      }
      if (ev.type === 'finish') {
        this.pushEvent('finish', `${rival.name.toUpperCase()} VỀ ĐÍCH`, undefined, 'orange');
      } else if (ev.type === 'dnf') {
        this.pushEvent('dnf', `${rival.name.toUpperCase()} LỘT DÊN!`, 'Đối thủ bỏ cuộc', 'green');
      }
    }
    void wasShifting;
    void prevNitro;
  }

  private toVisualType(type: PhysicsEvent['type']): VisualEventType | null {
    switch (type) {
      case 'perfectStart':
        return 'perfectStart';
      case 'goodStart':
        return 'goodStart';
      case 'badStart':
        return 'badStart';
      case 'shiftPerfect':
        return 'perfectShift';
      case 'shiftEarly':
        return 'earlyShift';
      case 'shiftOverrev':
        return 'overrev';
      case 'nitroStart':
        return 'nitro';
      case 'wheelspinStart':
        return 'wheelspin';
      case 'wheelieOver':
        return 'wheelieOver';
      case 'overheat':
        return 'overheat';
      case 'dnf':
        return 'dnf';
      case 'finish':
        return 'finish';
      case 'backfire':
        return 'backfire';
      default:
        return null;
    }
  }

  // ── Audio ──────────────────────────────────────────────────────────────────

  private updateAudio(snapshot: RaceSnapshot): void {
    const p = this.player;
    const active = this.phase !== 'ended' && !p.dnf;
    this.audio.updateEngine({
      rpm: p.rpm,
      throttle: this.phase === 'countdown' ? (this.input.throttle ? 1 : 0.08) : this.input.throttle ? 1 : 0.05,
      redline: p.build.redlineRpm,
      gearLabel: gearLabelOf(p.gearIndex),
      exhaustStyle: this.config.playerVisual.exhaustStyle,
      cylinders: this.config.bike.cylinders,
      active,
    });
    this.audio.setScreech(p.spinning && snapshot.phase === 'racing' ? clamp(p.spinAmount * 0.9, 0, 0.9) : 0);
  }

  // ── Snapshot ───────────────────────────────────────────────────────────────

  private racerToSnapshot(
    racer: RacerRuntime,
    isGhost = false,
    gapToPlayerM = 0,
  ): RacerSnapshot {
    const raceDistance = this.config.distance;
    return {
      id: isGhost ? 'ghost' : racer.id,
      name: racer.name,
      isPlayer: racer.isPlayer && !isGhost,
      isGhost,
      distance: racer.distance,
      progress: clamp01(racer.distance / raceDistance),
      speedMs: racer.speed,
      speedKmh: racer.speed * 3.6,
      rpm: racer.rpm,
      gearIndex: racer.gearIndex,
      gearLabel: gearLabelOf(racer.gearIndex),
      heat: racer.heat,
      wheelieAngle: racer.wheelieAngle,
      wheelspin: racer.spinning,
      wheelspinAmount: racer.spinAmount,
      tucking: racer.tucking,
      nitroActive: racer.nitroActive,
      nitroBottlesLeft: racer.nitroBottlesLeft,
      nitroRemaining: racer.nitroRemaining,
      nitroDuration: racer.build.nitroDuration,
      finished: racer.finished,
      finishTimeMs: racer.finishTimeMs,
      dnf: racer.dnf,
      wheelieOverTimer: racer.wheelieOverTimer,
      gapToPlayerM,
    };
  }

  private ghostToSnapshot(raceTimeMs: number): RacerSnapshot | null {
    const cfg = this.config;
    const frames = cfg.ghostFrames;
    if (cfg.mode !== 'ghost' || !frames || frames.length === 0) return null;

    const raceDistance = cfg.distance;
    let distance = 0;
    let speed = 0;
    let wheelie = 0;

    if (raceTimeMs >= frames[frames.length - 1].t) {
      distance = frames[frames.length - 1].distance;
      speed = 0;
      wheelie = 0;
    } else if (raceTimeMs <= frames[0].t) {
      distance = frames[0].distance;
      speed = frames[0].speed;
      wheelie = frames[0].wheelie;
    } else {
      // Binary search for the segment containing raceTimeMs.
      let lo = 0;
      let hi = frames.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (frames[mid].t <= raceTimeMs) lo = mid;
        else hi = mid;
      }
      const a = frames[lo];
      const b = frames[hi];
      const span = Math.max(1, b.t - a.t);
      const t = clamp01((raceTimeMs - a.t) / span);
      distance = lerp(a.distance, b.distance, t);
      speed = lerp(a.speed, b.speed, t);
      wheelie = lerp(a.wheelie, b.wheelie, t);
    }

    const ghostTime = cfg.ghostTimeMs;
    const finished = ghostTime !== null && raceTimeMs >= ghostTime;
    const playerDistance = this.player.distance;
    return {
      id: 'ghost',
      name: 'GHOST',
      isPlayer: false,
      isGhost: true,
      distance,
      progress: clamp01(distance / raceDistance),
      speedMs: speed,
      speedKmh: speed * 3.6,
      rpm: 0,
      gearIndex: 0,
      gearLabel: 'G',
      heat: 0,
      wheelieAngle: wheelie,
      wheelspin: false,
      wheelspinAmount: 0,
      tucking: false,
      nitroActive: false,
      nitroBottlesLeft: 0,
      nitroRemaining: 0,
      nitroDuration: 0,
      finished,
      finishTimeMs: finished ? ghostTime : null,
      dnf: false,
      wheelieOverTimer: 0,
      gapToPlayerM: distance - playerDistance,
    };
  }

  private countdownLabel(): string {
    if (this.phase === 'racing' || this.phase === 'ended') return 'GO!';
    if (this.countdownElapsed < LIGHT_STEP) return '3';
    if (this.countdownElapsed < LIGHT_STEP * 2) return '2';
    return '1';
  }

  private buildSnapshot(): RaceSnapshot {
    const raceTimeMs = this.phase === 'countdown' ? 0 : this.raceElapsedSec * 1000;
    const phase: RacePhase = this.phase === 'ended' ? 'finished' : this.phase;

    const playerSnap = this.racerToSnapshot(this.player);

    let rivalSnap: RacerSnapshot | null = null;
    if (this.rival) {
      rivalSnap = this.racerToSnapshot(this.rival, false, this.rival.distance - this.player.distance);
    }

    const ghostSnap = this.ghostToSnapshot(
      this.phase === 'countdown' ? 0 : raceTimeMs,
    );

    const banner = this.liveBanner;
    const liveBanner =
      banner && raceTimeMs - banner.timeMs <= 1700 ? banner : null;

    return {
      phase,
      raceTimeMs,
      countdown: this.countdownElapsed,
      countdownLabel: this.countdownLabel(),
      lightsOn: this.phase === 'countdown' ? this.lightsOn : 3,
      greenLight: this.greenLight,
      raceDistance: this.config.distance,
      weather: this.weather,
      mode: this.mode,
      player: playerSnap,
      rival: rivalSnap,
      ghost: ghostSnap,
      ghostTimeMs: this.config.ghostTimeMs,
      events: this.events.slice(),
      lastEvent: this.lastEvent,
      lastEventAgeMs: this.lastEvent ? raceTimeMs - this.lastEvent.timeMs : 0,
      liveBanner,
      isTucking: this.player.tucking,
      feedback: this.feedback,
      fps: Math.round(this.fps),
    };
  }

  // ── Finish ─────────────────────────────────────────────────────────────────

  private finishRace(): void {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.setScreech(0);
    this.audio.stopEngine();

    // Make sure ghost recording includes the finish frame.
    const player = this.player;
    if (player.finished && player.finishTimeMs !== null) {
      const finishFrame: GhostFrame = {
        t: player.finishTimeMs,
        distance: Math.min(player.distance, this.config.distance),
        speed: player.speed,
        wheelie: player.wheelieAngle,
      };
      const last = this.ghostFrames[this.ghostFrames.length - 1];
      if (!last || player.finishTimeMs > last.t) {
        this.ghostFrames.push(finishFrame);
      } else if (Math.abs(last.t - player.finishTimeMs) < 1) {
        this.ghostFrames[this.ghostFrames.length - 1] = finishFrame;
      }
    }

    const finalSnapshot = this.buildSnapshot();
    this.renderer.render(finalSnapshot, 1 / 60);
    this.onSnapshot(finalSnapshot);

    const outcome = this.buildOutcome();
    const wearDelta = computeWearDelta(player, this.config.distance, this.weather);
    this.detachListeners();
    this.onFinish(outcome, wearDelta);
  }

  private buildOutcome(): RaceOutcome {
    const player = this.player;
    const rival = this.rival;
    const cfg = this.config;
    const playerTimeMs = player.finished ? player.finishTimeMs : null;
    const rivalTimeMs = rival && rival.finished ? rival.finishTimeMs : null;
    const rivalDnf = rival ? rival.dnf || (!rival.finished && !rival.dnf) : false;

    let won = false;
    if (!player.dnf && player.finished && playerTimeMs !== null) {
      if (cfg.mode === 'ghost') {
        won = cfg.ghostTimeMs === null || playerTimeMs < cfg.ghostTimeMs;
      } else if (!rival) {
        won = true;
      } else {
        won = rivalDnf || rivalTimeMs === null || playerTimeMs < rivalTimeMs;
      }
    }

    const ghostDeltaMs =
      cfg.ghostTimeMs !== null && playerTimeMs !== null
        ? playerTimeMs - cfg.ghostTimeMs
        : null;

    return {
      won,
      dnf: player.dnf,
      playerTimeMs,
      rivalTimeMs,
      rivalDnf,
      rivalName: rival ? rival.name : null,
      ghostTimeMs: cfg.ghostTimeMs,
      ghostDeltaMs,
      trapSpeedKmh: player.trapSpeedMs * 3.6,
      stats: runtimeToRaceStats(player),
      ghostFrames: this.ghostFrames.slice(),
    };
  }

}

/** Helper for callers: convert a recorded finish time to a formatted delta. */
export function ghostDeltaText(deltaMs: number | null): string {
  if (deltaMs === null) return '—';
  const sign = deltaMs <= 0 ? '−' : '+';
  return `${sign}${(Math.abs(deltaMs) / 1000).toFixed(3)}s`;
}
