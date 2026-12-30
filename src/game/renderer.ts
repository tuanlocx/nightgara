import type { BikeModel, BuildStats, VisualConfig } from '../types/bike';
import type { RaceConfig, RaceSnapshot, RacerSnapshot, WeatherType } from '../types/race';
import { drawBike } from './bikeArt';
import { clamp, clamp01, hexToRgba, mulberry32, TAU } from '../utils/math';

export type VisualEventType =
  | 'perfectStart'
  | 'goodStart'
  | 'badStart'
  | 'perfectShift'
  | 'earlyShift'
  | 'overrev'
  | 'nitro'
  | 'wheelspin'
  | 'wheelieOver'
  | 'overheat'
  | 'dnf'
  | 'finish'
  | 'backfire';

interface VehicleSetup {
  bike: BikeModel;
  visual: VisualConfig;
  build: BuildStats | null;
}

interface RendererSetup {
  weather: WeatherType;
  raceDistance: number;
  player: VehicleSetup;
  rival: VehicleSetup | null;
  ghost: VehicleSetup | null;
  screenShake: boolean;
  seed: number;
}

interface Particle {
  kind: 'smoke' | 'flame' | 'spark' | 'spray' | 'mist' | 'debris';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  spin: number;
}

interface Building {
  x: number;
  w: number;
  h: number;
  color: string;
  windows: number;
  litRatio: number;
  hasSign: boolean;
  signColor: string;
  signText: string;
  antenna: boolean;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface SpeedLine {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface RacerPos {
  x: number;
  y: number;
  scale: number;
}

const SIGN_TEXTS = ['GARA ĐÊM', 'PHỐ ĐÊM', 'NITRO', 'DRAG 400', 'NIGHT TUNERS', 'TỐC ĐỘ', 'ĐƯỜNG TRƯỜNG', 'VÔ ĐỊCH ĐÊM'];
const SIGN_COLORS = ['#f97316', '#06b6d4', '#ec4899', '#22c55e', '#eab308', '#8b5cf6'];
const FLAME_ORANGE = ['#fef3c7', '#fdba74', '#fb923c', '#f97316', '#ef4444'];
const FLAME_BLUE = ['#f0f9ff', '#bae6fd', '#60a5fa', '#3b82f6', '#1d4ed8'];
const SMOKE_COLORS = ['rgba(226,232,240,', 'rgba(203,213,225,', 'rgba(148,163,184,', 'rgba(244,244,245,'];

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export class RaceRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private setup: RendererSetup;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private time = 0;

  private shake = 0;
  private shakeX = 0;
  private shakeY = 0;

  private farBuildings: Building[] = [];
  private farTileWidth = 0;
  private midBuildings: Building[] = [];
  private midTileWidth = 0;
  private stars: Array<{ x: number; y: number; size: number; phase: number; speed: number }> = [];
  private rain: RainDrop[] = [];
  private speedLines: SpeedLine[] = [];
  private particles: Particle[] = [];

  private spinExtra = new Map<string, number>();
  private smokeAcc = new Map<string, number>();
  private sprayAcc = new Map<string, number>();
  private heatAcc = new Map<string, number>();
  private racerPos = new Map<string, RacerPos>();
  private playerSpeedPx = 0;

  constructor(canvas: HTMLCanvasElement, config: RaceConfig, screenShake: boolean) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D context is not available');
    this.ctx = context;
    const seed = (hashString(`${config.tournamentId}:${config.distance}:${config.rival?.id ?? 'ghost'}`) % 100000) + 17;
    this.setup = {
      weather: config.weather,
      raceDistance: config.distance,
      player: { bike: config.bike, visual: config.playerVisual, build: config.playerBuild },
      rival:
        config.rival && config.mode === 'race'
          ? { bike: config.rival.bike, visual: config.rival.visual, build: config.rival.build }
          : null,
      ghost:
        config.mode === 'ghost' && config.ghostFrames && config.ghostFrames.length > 0
          ? {
              bike: config.ghostBike ?? config.bike,
              visual: config.ghostVisual ?? config.playerVisual,
              build: null,
            }
          : null,
      screenShake,
      seed,
    };
    this.generateBackground();
    this.generateWeather();
  }

  private generateBackground(): void {
    const rng = mulberry32(this.setup.seed);
    // Far skyline
    let x = 0;
    for (let i = 0; i < 26; i += 1) {
      const w = 34 + rng() * 66;
      const h = 55 + rng() * 150 + (i % 5 === 0 ? 60 : 0);
      this.farBuildings.push({
        x,
        w,
        h,
        color: i % 3 === 0 ? '#0a0e1d' : '#080b17',
        windows: 3 + Math.floor(rng() * 3),
        litRatio: 0.2 + rng() * 0.25,
        hasSign: false,
        signColor: '#000',
        signText: '',
        antenna: rng() > 0.8,
      });
      x += w + 2 + rng() * 12;
    }
    this.farTileWidth = x;

    // Mid skyline
    x = 0;
    for (let i = 0; i < 18; i += 1) {
      const w = 86 + rng() * 92;
      const h = 110 + rng() * 160;
      const hasSign = rng() > 0.45;
      this.midBuildings.push({
        x,
        w,
        h,
        color: i % 2 === 0 ? '#0d1223' : '#101527',
        windows: 4 + Math.floor(rng() * 3),
        litRatio: 0.18 + rng() * 0.25,
        hasSign,
        signColor: SIGN_COLORS[Math.floor(rng() * SIGN_COLORS.length)],
        signText: SIGN_TEXTS[Math.floor(rng() * SIGN_TEXTS.length)],
        antenna: rng() > 0.7,
      });
      x += w + 10 + rng() * 28;
    }
    this.midTileWidth = x;

    // Stars
    for (let i = 0; i < 90; i += 1) {
      this.stars.push({
        x: rng(),
        y: rng() * 0.55,
        size: 0.6 + rng() * 1.6,
        phase: rng() * TAU,
        speed: 0.5 + rng() * 1.8,
      });
    }

    // Speed lines
    for (let i = 0; i < 26; i += 1) {
      this.speedLines.push({
        x: rng(),
        y: 0.12 + rng() * 0.72,
        len: 40 + rng() * 150,
        speed: 0.9 + rng() * 1.3,
        alpha: 0.25 + rng() * 0.45,
      });
    }
  }

  private generateWeather(): void {
    const rng = mulberry32(this.setup.seed + 99);
    for (let i = 0; i < 170; i += 1) {
      this.rain.push({
        x: rng(),
        y: rng(),
        len: 12 + rng() * 18,
        speed: 0.8 + rng() * 0.5,
        alpha: 0.18 + rng() * 0.28,
      });
    }
  }

  /** Set up new shake state without rebuilding the world. */
  reset(): void {
    this.particles = [];
    this.shake = 0;
    this.spinExtra.clear();
    this.smokeAcc.clear();
    this.sprayAcc.clear();
    this.heatAcc.clear();
    this.racerPos.clear();
  }

  setScreenShake(enabled: boolean): void {
    this.setup.screenShake = enabled;
  }

  triggerShake(amount: number): void {
    if (!this.setup.screenShake) return;
    this.shake = Math.max(this.shake, amount);
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.25);
    const pixelW = Math.round(cssW * dpr);
    const pixelH = Math.round(cssH * dpr);
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
    }
    this.width = cssW;
    this.height = cssH;
    this.dpr = dpr;
  }

  // ── Particles & effects API ────────────────────────────────────────────────

  private getRacerPos(racerId: string): RacerPos {
    return this.racerPos.get(racerId) ?? { x: this.width * 0.34, y: this.height * 0.82, scale: 1 };
  }

  private spawnParticle(p: Particle): void {
    if (this.particles.length > 420) this.particles.splice(0, 40);
    this.particles.push(p);
  }

  spawnSmokeBurst(x: number, y: number, scale: number, count: number, force = 1): void {
    for (let i = 0; i < count; i += 1) {
      const size = (8 + Math.random() * 12) * scale * (0.8 + force * 0.4);
      this.spawnParticle({
        kind: 'smoke',
        x: x + (Math.random() - 0.5) * 16 * scale,
        y: y - Math.random() * 8 * scale,
        vx: (-30 - Math.random() * 110 * force) * scale,
        vy: (-18 - Math.random() * 55 * force) * scale,
        life: 0.55 + Math.random() * 0.8,
        maxLife: 1.35,
        size,
        color: SMOKE_COLORS[Math.floor(Math.random() * SMOKE_COLORS.length)],
        gravity: -14 * scale,
        drag: 0.9,
        spin: (Math.random() - 0.5) * 2,
      });
    }
  }

  spawnFlameBurst(x: number, y: number, scale: number, blue: boolean, count = 14): void {
    const palette = blue ? FLAME_BLUE : FLAME_ORANGE;
    for (let i = 0; i < count; i += 1) {
      this.spawnParticle({
        kind: 'flame',
        x: x + (Math.random() - 0.5) * 6 * scale,
        y: y + (Math.random() - 0.5) * 6 * scale,
        vx: (-90 - Math.random() * 220) * scale,
        vy: (-22 + Math.random() * 46) * scale,
        life: 0.14 + Math.random() * 0.22,
        maxLife: 0.36,
        size: (4 + Math.random() * 6.5) * scale,
        color: palette[Math.floor(Math.random() * palette.length)],
        gravity: -20 * scale,
        drag: 0.92,
        spin: 0,
      });
    }
    for (let i = 0; i < 6; i += 1) {
      this.spawnParticle({
        kind: 'spark',
        x,
        y,
        vx: (-150 - Math.random() * 280) * scale,
        vy: (-80 + Math.random() * 160) * scale,
        life: 0.2 + Math.random() * 0.3,
        maxLife: 0.5,
        size: 1.1 + Math.random() * 1.5,
        color: blue ? '#93c5fd' : '#fdba74',
        gravity: 320 * scale,
        drag: 0.99,
        spin: 0,
      });
    }
  }

  spawnSparks(x: number, y: number, scale: number, count = 12, color = '#fbbf24'): void {
    for (let i = 0; i < count; i += 1) {
      this.spawnParticle({
        kind: 'spark',
        x: x + (Math.random() - 0.5) * 18 * scale,
        y: y + (Math.random() - 0.5) * 10 * scale,
        vx: (-120 - Math.random() * 220) * scale,
        vy: (-140 + Math.random() * 100) * scale,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
        size: 1.2 + Math.random() * 1.8,
        color,
        gravity: 520 * scale,
        drag: 0.98,
        spin: 0,
      });
    }
  }

  spawnMist(x: number, y: number, scale: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.spawnParticle({
        kind: 'mist',
        x: x + (Math.random() - 0.5) * 20 * scale,
        y,
        vx: (-70 - Math.random() * 80) * scale,
        vy: -8 * scale,
        life: 0.6 + Math.random() * 0.5,
        maxLife: 1.1,
        size: (14 + Math.random() * 16) * scale,
        color: 'rgba(165,210,255,',
        gravity: 0,
        drag: 0.9,
        spin: 0,
      });
    }
  }

  /** Handle gameplay visual events. Called by RaceEngine as physics events occur. */
  onVisualEvent(type: VisualEventType, racerId: string, isPlayer: boolean): void {
    const pos = this.getRacerPos(racerId);
    const { x, y, scale } = pos;
    const exhaustX = x - 52 * scale;
    const exhaustY = y - 34 * scale;
    const rearX = x + 2 * scale;
    const rearY = y - 3 * scale;

    switch (type) {
      case 'perfectStart':
        this.triggerShake(9);
        this.spawnFlameBurst(exhaustX, exhaustY, scale, false, 18);
        this.spawnSmokeBurst(rearX, rearY, scale, 10, 1.2);
        break;
      case 'goodStart':
        this.triggerShake(4);
        this.spawnSmokeBurst(rearX, rearY, scale, 5, 0.8);
        break;
      case 'badStart':
        this.spawnSmokeBurst(rearX, rearY, scale, 7, 0.7);
        if (isPlayer) this.triggerShake(3);
        break;
      case 'perfectShift':
        this.triggerShake(isPlayer ? 7 : 4);
        this.spawnFlameBurst(exhaustX, exhaustY, scale, true, 15);
        break;
      case 'earlyShift':
        this.spawnSmokeBurst(exhaustX, exhaustY, scale, 4, 0.4);
        break;
      case 'overrev':
        this.spawnSmokeBurst(exhaustX, exhaustY + 6 * scale, scale, 8, 0.8);
        if (isPlayer) this.triggerShake(5);
        break;
      case 'nitro':
        this.triggerShake(isPlayer ? 8 : 4);
        this.spawnFlameBurst(exhaustX, exhaustY, scale, true, 20);
        break;
      case 'wheelspin':
        this.spawnSmokeBurst(rearX, rearY, scale, 12, 1);
        break;
      case 'wheelieOver':
        this.spawnSparks(x + 60 * scale, y - 10 * scale, scale, 16);
        this.spawnSmokeBurst(rearX, rearY, scale, 8, 1);
        if (isPlayer) this.triggerShake(9);
        break;
      case 'overheat':
        this.spawnSmokeBurst(x + 25 * scale, y - 45 * scale, scale, 8, 0.7);
        if (isPlayer) this.triggerShake(3);
        break;
      case 'dnf':
        this.spawnSmokeBurst(x + 22 * scale, y - 36 * scale, scale, 34, 1.7);
        this.spawnSparks(x + 20 * scale, y - 28 * scale, scale, 14, '#cbd5e1');
        if (isPlayer) this.triggerShake(14);
        break;
      case 'finish':
        if (isPlayer) this.triggerShake(5);
        break;
      case 'backfire':
        this.spawnFlameBurst(exhaustX, exhaustY, scale, false, 8);
        break;
      default:
        break;
    }
  }

  dispose(): void {
    this.particles = [];
    this.racerPos.clear();
  }

  // ── Main render loop ───────────────────────────────────────────────────────

  render(snapshot: RaceSnapshot, dt: number): void {
    this.resize();
    const W = this.width;
    const H = this.height;
    if (W < 2 || H < 2) return;
    const ctx = this.ctx;
    const safeDt = clamp(dt, 0, 0.05);
    this.time += safeDt;

    // Screen shake decay
    this.shake = Math.max(0, this.shake - safeDt * 42 - this.shake * safeDt * 2.2);
    if (this.shake > 0.05) {
      this.shakeX = (Math.random() * 2 - 1) * this.shake;
      this.shakeY = (Math.random() * 2 - 1) * this.shake;
    } else {
      this.shake = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const player = snapshot.player;
    this.playerSpeedPx = player.speedMs * 46 * clamp(Math.min(W / 900, H / 560), 0.52, 1.12);

    ctx.save();
    ctx.translate(this.shakeX, this.shakeY);

    const scale = clamp(Math.min(W / 900, H / 560), 0.52, 1.12);
    const groundY = H - clamp(H * 0.2, 128, 190);
    const horizonY = groundY - clamp(H * 0.27, 110, 225);
    const roadTop = horizonY + 12;
    const playerX = W * (W < 620 ? 0.36 : 0.34);
    const pxPerMeter = 46 * Math.max(0.62, scale);
    const camPx = player.distance * pxPerMeter;

    this.drawSky(ctx, W, H, horizonY);
    this.drawStars(ctx, W, horizonY);
    this.drawMoon(ctx, W, horizonY, scale);
    this.drawSkyline(ctx, W, horizonY, camPx, scale, true);
    this.drawSkyline(ctx, W, horizonY, camPx, scale, false);
    this.drawHorizonHaze(ctx, W, horizonY);

    this.drawRoad(ctx, W, H, roadTop, groundY, camPx, pxPerMeter, player.distance, playerX, scale);
    this.drawStreetLampsAndSigns(ctx, W, roadTop, player.distance, playerX, pxPerMeter, scale);
    this.drawStartAndFinish(ctx, W, H, roadTop, horizonY, player.distance, playerX, pxPerMeter, scale);

    // Update racer screen positions
    const rival = snapshot.rival;
    const ghost = snapshot.ghost;
    const playerPos: RacerPos = { x: playerX, y: groundY, scale };
    this.racerPos.set(player.id, playerPos);
    if (rival) {
      this.racerPos.set(rival.id, {
        x: playerX + (rival.distance - player.distance) * pxPerMeter + 46 * scale,
        y: groundY - 5 * scale,
        scale,
      });
    }
    if (ghost) {
      this.racerPos.set(ghost.id, {
        x: playerX + (ghost.distance - player.distance) * pxPerMeter - 36 * scale,
        y: groundY - 2 * scale,
        scale,
      });
    }

    // Emit continuous effects
    if (snapshot.phase !== 'countdown') {
      this.emitContinuous(player, this.setup.player.visual, safeDt, scale);
      if (rival && this.setup.rival) this.emitContinuous(rival, this.setup.rival.visual, safeDt, scale);
    }

    // Particles behind racers
    this.updateParticles(safeDt, scale);
    this.drawParticles(ctx, false);

    // Ghost
    if (ghost && this.setup.ghost && snapshot.phase !== 'countdown') {
      this.drawRacer(ctx, ghost, this.setup.ghost, true, safeDt, scale);
    }
    // Rival
    if (rival && this.setup.rival) {
      this.drawRacer(ctx, rival, this.setup.rival, false, safeDt, scale);
    }
    // Player
    this.drawRacer(ctx, player, this.setup.player, false, safeDt, scale);

    // Off-screen gap indicators
    if (rival) this.drawGapIndicator(ctx, W, groundY, scale, player, rival, '#f97316', 'ĐỐI THỦ');
    if (ghost) this.drawGapIndicator(ctx, W, groundY - 54 * scale, scale * 0.85, player, ghost, '#22d3ee', 'GHOST');

    // Flames and sparks on top
    this.drawParticles(ctx, true);

    // Speed lines when fast
    this.drawSpeedLines(ctx, W, H, horizonY, player.speedKmh, safeDt, scale);

    // Weather overlays & rain
    this.drawWeather(ctx, W, H, horizonY, roadTop, groundY, scale, safeDt, snapshot);

    // Start tree lights
    if (snapshot.phase === 'countdown' || snapshot.raceTimeMs < 1100) {
      this.drawStartTree(ctx, W, snapshot, scale);
    }

    // Subtle racing vignette
    const vignette = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.36, W * 0.5, H * 0.5, Math.max(W, H) * 0.76);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);

    ctx.restore();
  }

  // ── Sky & skyline ──────────────────────────────────────────────────────────

  private drawSky(ctx: CanvasRenderingContext2D, W: number, H: number, horizonY: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 30);
    sky.addColorStop(0, '#03030a');
    sky.addColorStop(0.38, '#080b1c');
    sky.addColorStop(0.7, '#181131');
    sky.addColorStop(0.9, '#321b3d');
    sky.addColorStop(1, '#4a2742');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizonY + 30);

    // distant city glow
    const glow = ctx.createRadialGradient(W * 0.62, horizonY, 10, W * 0.62, horizonY, W * 0.6);
    glow.addColorStop(0, 'rgba(249,115,22,0.22)');
    glow.addColorStop(0.38, 'rgba(236,72,153,0.12)');
    glow.addColorStop(0.7, 'rgba(6,182,212,0.06)');
    glow.addColorStop(1, 'rgba(6,182,212,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, horizonY + 30);

    // subtle night aurora ribbon high in the sky
    ctx.save();
    const auroraShift = Math.sin(this.time * 0.22) * W * 0.08;
    const aurora = ctx.createLinearGradient(0, horizonY * 0.08, W, horizonY * 0.56);
    aurora.addColorStop(0, 'rgba(6,182,212,0)');
    aurora.addColorStop(0.32, 'rgba(6,182,212,0.075)');
    aurora.addColorStop(0.55, 'rgba(139,92,246,0.085)');
    aurora.addColorStop(0.78, 'rgba(236,72,153,0.055)');
    aurora.addColorStop(1, 'rgba(236,72,153,0)');
    ctx.fillStyle = aurora;
    ctx.beginPath();
    ctx.moveTo(-20, horizonY * 0.34);
    ctx.quadraticCurveTo(W * 0.28 + auroraShift, horizonY * 0.08, W * 0.62 + auroraShift * 0.6, horizonY * 0.28);
    ctx.quadraticCurveTo(W * 0.86, horizonY * 0.42, W + 20, horizonY * 0.22);
    ctx.lineTo(W + 20, horizonY * 0.52);
    ctx.quadraticCurveTo(W * 0.72, horizonY * 0.64, W * 0.38 + auroraShift * 0.5, horizonY * 0.44);
    ctx.quadraticCurveTo(W * 0.14, horizonY * 0.34, -20, horizonY * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // occasional shooting star streak
    const cycle = this.time % 9.5;
    if (cycle < 0.75) {
      const p = cycle / 0.75;
      const sx = W * (0.18 + p * 0.45);
      const sy = horizonY * (0.06 + p * 0.22);
      const len = Math.max(24, W * 0.075);
      const sg = ctx.createLinearGradient(sx, sy, sx - len, sy - len * 0.36);
      const alpha = Math.sin(p * Math.PI) * 0.72;
      sg.addColorStop(0, `rgba(248,250,252,${alpha.toFixed(3)})`);
      sg.addColorStop(0.45, `rgba(125,211,252,${(alpha * 0.55).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(125,211,252,0)');
      ctx.save();
      ctx.strokeStyle = sg;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - len, sy - len * 0.36);
      ctx.stroke();
      ctx.restore();
    }

    // drifting cloud bands
    ctx.save();
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 0.31 + this.time * (0.004 + i * 0.0015)) % 1.25) * W - W * 0.1;
      const cy = horizonY * (0.25 + i * 0.11);
      const cw = W * (0.28 + (i % 2) * 0.12);
      const ch = Math.max(10, horizonY * 0.035);
      const cg = ctx.createLinearGradient(0, cy - ch, 0, cy + ch);
      cg.addColorStop(0, 'rgba(30,27,75,0)');
      cg.addColorStop(0.5, 'rgba(49,46,129,0.25)');
      cg.addColorStop(1, 'rgba(30,27,75,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    void H;
  }

  private drawStars(ctx: CanvasRenderingContext2D, W: number, horizonY: number): void {
    ctx.save();
    for (const star of this.stars) {
      const alpha = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(this.time * star.speed + star.phase));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = star.size > 1.6 ? '#e0f2fe' : '#fef9c3';
      const x = star.x * W - ((this.playerSpeedPx * 0.0008 * this.time) % 20);
      ctx.fillRect(x, star.y * horizonY, star.size, star.size);
    }
    ctx.restore();
  }

  private drawMoon(ctx: CanvasRenderingContext2D, W: number, horizonY: number, scale: number): void {
    const mx = W * 0.79;
    const my = horizonY * 0.24;
    const r = clamp(horizonY * 0.08, 16, 34);
    const glow = ctx.createRadialGradient(mx, my, r * 0.5, mx, my, r * 7);
    glow.addColorStop(0, 'rgba(224,231,255,0.24)');
    glow.addColorStop(0.4, 'rgba(165,180,252,0.08)');
    glow.addColorStop(1, 'rgba(165,180,252,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mx, my, r * 7, 0, TAU);
    ctx.fill();
    // crescent via offset mask-like second circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, TAU);
    ctx.clip();
    const moon = ctx.createLinearGradient(mx - r, my - r, mx + r, my + r);
    moon.addColorStop(0, '#f8fafc');
    moon.addColorStop(1, '#c7d2fe');
    ctx.fillStyle = moon;
    ctx.fillRect(mx - r, my - r, r * 2, r * 2);
    ctx.fillStyle = 'rgba(24,17,49,0.92)';
    ctx.beginPath();
    ctx.arc(mx + r * 0.46, my - r * 0.18, r * 0.9, 0, TAU);
    ctx.fill();
    ctx.restore();
    void scale;
  }

  private drawSkyline(
    ctx: CanvasRenderingContext2D,
    W: number,
    horizonY: number,
    camPx: number,
    scale: number,
    far: boolean,
  ): void {
    const buildings = far ? this.farBuildings : this.midBuildings;
    const tileW = far ? this.farTileWidth : this.midTileWidth;
    const parallax = far ? 0.045 : 0.14;
    const offset = (camPx * parallax) % tileW;
    const baseY = horizonY + 6;
    const worldScale = far ? 0.82 : 1.05;

    for (let tile = -1; tile <= Math.ceil(W / tileW) + 1; tile += 1) {
      for (let bi = 0; bi < buildings.length; bi += 1) {
        const b = buildings[bi];
        const x = tile * tileW + b.x - offset;
        if (x + b.w < -20 || x > W + 20) continue;
        const h = b.h * worldScale * (far ? 1 : 0.95);
        const y = baseY - h;

        // body
        const g = ctx.createLinearGradient(0, y, 0, baseY);
        g.addColorStop(0, far ? b.color : '#12182c');
        g.addColorStop(1, far ? '#070a14' : '#090d19');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, b.w, h + 4);

        // rooftop details
        if (b.antenna) {
          ctx.strokeStyle = 'rgba(100,116,139,0.5)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + b.w * 0.5, y);
          ctx.lineTo(x + b.w * 0.5, y - 16 * worldScale);
          ctx.stroke();
          // blinking aviation light
          const blink = Math.sin(this.time * 2.4 + bi * 1.7) > 0.2;
          if (blink) {
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(x + b.w * 0.5, y - 16 * worldScale, 1.8, 0, TAU);
            ctx.fill();
          }
        }

        if (far) {
          // sparse tiny windows
          const cols = b.windows;
          const rows = Math.min(7, Math.floor(h / 13));
          const cw = b.w / (cols + 1);
          for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
              const seed = Math.sin(bi * 17.3 + r * 7.7 + c * 3.1 + tile) * 43758.5453;
              const frac = seed - Math.floor(seed);
              if (frac > b.litRatio) continue;
              const flick = frac > 0.08 && Math.sin(this.time * 0.6 + frac * 40) > -0.6;
              if (!flick) continue;
              ctx.fillStyle = frac > b.litRatio * 0.7 ? 'rgba(253,230,138,0.35)' : 'rgba(125,211,252,0.24)';
              ctx.fillRect(x + cw * (c + 0.7), y + 7 + r * 12, Math.max(1.5, cw * 0.35), 3);
            }
          }
        } else {
          // mid-layer windows
          const cols = b.windows;
          const rows = Math.min(11, Math.floor((h - 30) / 13));
          const cw = b.w / (cols + 1);
          for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
              const seed = Math.sin(bi * 13.7 + r * 5.3 + c * 9.1 + tile * 2.7) * 43758.5453;
              const frac = seed - Math.floor(seed);
              if (frac > b.litRatio) continue;
              const warm = frac > b.litRatio * 0.55;
              ctx.fillStyle = warm ? 'rgba(253,224,138,0.5)' : 'rgba(103,232,249,0.4)';
              ctx.fillRect(x + cw * (c + 0.75), y + 12 + r * 12, Math.max(2, cw * 0.42), 4.5);
            }
          }
          // vertical neon edge on some buildings
          if (b.hasSign) {
            ctx.save();
            ctx.strokeStyle = b.signColor;
            ctx.globalAlpha = 0.65;
            ctx.shadowColor = b.signColor;
            ctx.shadowBlur = 8;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x + 4, y + 12);
            ctx.lineTo(x + 4, baseY - 14);
            ctx.stroke();
            ctx.restore();

            // rooftop billboard
            const bw = Math.min(b.w * 0.82, 150 * scale);
            const bh = Math.max(18, 24 * scale);
            const bx = x + (b.w - bw) * 0.5;
            const by = y - bh - 8;
            ctx.save();
            roundedRect(ctx, bx, by, bw, bh, 3);
            ctx.fillStyle = 'rgba(7,9,18,0.9)';
            ctx.fill();
            ctx.strokeStyle = b.signColor;
            ctx.globalAlpha = 0.85;
            ctx.lineWidth = 1.5;
            ctx.shadowColor = b.signColor;
            ctx.shadowBlur = 12;
            ctx.stroke();
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = b.signColor;
            ctx.font = `700 ${Math.max(8, Math.round(bh * 0.46))}px "Segoe UI", Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(b.signText, bx + bw / 2, by + bh / 2 + 1);
            ctx.restore();
            // support poles
            ctx.strokeStyle = 'rgba(63,63,70,0.8)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(bx + bw * 0.2, by + bh);
            ctx.lineTo(bx + bw * 0.2, y);
            ctx.moveTo(bx + bw * 0.8, by + bh);
            ctx.lineTo(bx + bw * 0.8, y);
            ctx.stroke();
          }
        }
      }
    }
  }

  private drawHorizonHaze(ctx: CanvasRenderingContext2D, W: number, horizonY: number): void {
    const pulse = 0.92 + 0.08 * Math.sin(this.time * 1.1);
    const haze = ctx.createLinearGradient(0, horizonY - 68, 0, horizonY + 30);
    haze.addColorStop(0, 'rgba(244,114,182,0)');
    haze.addColorStop(0.6, `rgba(244,114,182,${(0.14 * pulse).toFixed(3)})`);
    haze.addColorStop(0.8, `rgba(249,115,22,${(0.2 * pulse).toFixed(3)})`);
    haze.addColorStop(1, `rgba(6,182,212,${(0.11 * pulse).toFixed(3)})`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizonY - 68, W, 98);
  }

  // ── Road ───────────────────────────────────────────────────────────────────

  private drawRoad(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    roadTop: number,
    groundY: number,
    camPx: number,
    pxPerMeter: number,
    playerDistance: number,
    playerX: number,
    scale: number,
  ): void {
    const weather = this.setup.weather;
    const wet = weather === 'rain' ? 0.8 : weather === 'damp' ? 0.45 : 0;
    // barrier / sidewalk strip between horizon and road
    ctx.fillStyle = '#13131c';
    ctx.fillRect(0, roadTop - 16, W, 16);
    ctx.fillStyle = '#1e1e2b';
    ctx.fillRect(0, roadTop - 16, W, 3);

    // asphalt
    const road = ctx.createLinearGradient(0, roadTop, 0, H);
    road.addColorStop(0, wet > 0 ? '#0b0d16' : '#191922');
    road.addColorStop(0.35, wet > 0 ? '#0b0c13' : '#14141b');
    road.addColorStop(1, wet > 0 ? '#05060a' : '#0b0b10');
    ctx.fillStyle = road;
    ctx.fillRect(0, roadTop, W, H - roadTop);

    // far edge line
    ctx.fillStyle = 'rgba(226,232,240,0.32)';
    ctx.fillRect(0, roadTop + 3, W, 2);
    ctx.fillStyle = 'rgba(249,115,22,0.5)';
    ctx.fillRect(0, roadTop, W, 2);

    // subtle asphalt texture streaks
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    const seedRng = mulberry32(4242);
    for (let i = 0; i < 24; i += 1) {
      const y = roadTop + 12 + seedRng() * (H - roadTop - 16);
      const length = 30 + seedRng() * 110;
      const offset = (this.time * (40 + seedRng() * 40) * (0.4 + (y - roadTop) / (H - roadTop))) % (W + 300);
      const x = W + 150 - offset - seedRng() * W;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + length, y);
      ctx.stroke();
    }
    ctx.restore();

    // wet sheen & neon reflections
    if (wet > 0) {
      const sheen = ctx.createLinearGradient(0, roadTop, 0, H);
      sheen.addColorStop(0, `rgba(56,189,248,${0.1 * wet})`);
      sheen.addColorStop(0.3, `rgba(139,92,246,${0.05 * wet})`);
      sheen.addColorStop(1, `rgba(249,115,22,${0.04 * wet})`);
      ctx.fillStyle = sheen;
      ctx.fillRect(0, roadTop, W, H - roadTop);
      // shimmering reflection streaks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const colors = ['#f97316', '#06b6d4', '#ec4899', '#8b5cf6', '#22c55e'];
      for (let i = 0; i < 16; i += 1) {
        const rx = ((i * 197.3 - (camPx * 0.08) % (W + 300) + W + 300) % (W + 300)) - 150;
        const rw = 22 + ((i * 37) % 46);
        const ry = roadTop + 8 + ((i * 53) % Math.max(20, groundY - roadTop));
        const rh = 20 + ((i * 29) % 70);
        const color = colors[i % colors.length];
        const g = ctx.createLinearGradient(rx, ry, rx, ry + rh);
        g.addColorStop(0, hexToRgba(color, 0));
        g.addColorStop(0.5, hexToRgba(color, 0.2 * wet));
        g.addColorStop(1, hexToRgba(color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(rx, ry, rw, rh);
      }
      ctx.restore();
    }

    // lane divider dashes (middle of road)
    const laneY = roadTop + (groundY - roadTop) * 0.5;
    const firstDash = Math.floor((playerDistance - 8) / 4.5) * 4.5;
    ctx.fillStyle = 'rgba(226,232,240,0.3)';
    for (let d = firstDash; d < playerDistance + W / pxPerMeter + 10; d += 4.5) {
      const x = playerX + (d - playerDistance) * pxPerMeter;
      ctx.fillRect(x, laneY, pxPerMeter * 2.2, Math.max(2, 2.6 * scale));
    }
    // near dashed line below riders
    const nearY = groundY + 22 * scale;
    if (nearY < H) {
      ctx.fillStyle = 'rgba(249,115,22,0.36)';
      ctx.fillRect(0, nearY, W, Math.max(1.5, 2 * scale));
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, nearY + 5 * scale, W, 1);
    }

    // guard rail along the far barrier, posts scroll with world speed
    const railY = roadTop - 10;
    ctx.strokeStyle = 'rgba(161,161,170,0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, railY);
    ctx.lineTo(W, railY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244,244,245,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, railY - 2);
    ctx.lineTo(W, railY - 2);
    ctx.stroke();
    const postSpacing = 9;
    const firstPost = Math.floor((playerDistance - 6) / postSpacing) * postSpacing;
    ctx.strokeStyle = 'rgba(82,82,91,0.75)';
    ctx.lineWidth = Math.max(2, 3 * scale);
    for (let d = firstPost; d < playerDistance + W / pxPerMeter + 6; d += postSpacing) {
      const x = playerX + (d - playerDistance) * pxPerMeter;
      ctx.beginPath();
      ctx.moveTo(x, roadTop - 1);
      ctx.lineTo(x, railY);
      ctx.stroke();
    }
  }

  private drawStreetLampsAndSigns(
    ctx: CanvasRenderingContext2D,
    W: number,
    roadTop: number,
    playerDistance: number,
    playerX: number,
    pxPerMeter: number,
    scale: number,
  ): void {
    const lampSpacing = 44;
    const firstLamp = Math.floor((playerDistance - 15) / lampSpacing) * lampSpacing;
    for (let d = firstLamp; d < playerDistance + W / pxPerMeter + 20; d += lampSpacing) {
      const x = playerX + (d - playerDistance) * pxPerMeter;
      if (x < -160 * scale || x > W + 160 * scale) continue;
      const poleTop = roadTop - 82 * scale;
      ctx.save();
      // light cone
      const cone = ctx.createLinearGradient(x, poleTop, x, roadTop + 95 * scale);
      cone.addColorStop(0, 'rgba(253,230,138,0.2)');
      cone.addColorStop(0.5, 'rgba(253,230,138,0.06)');
      cone.addColorStop(1, 'rgba(253,230,138,0)');
      const coneGrad = ctx.createLinearGradient(x, poleTop + 10, x, roadTop + 95 * scale);
      coneGrad.addColorStop(0, 'rgba(253,230,138,0.2)');
      coneGrad.addColorStop(1, 'rgba(253,230,138,0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(x, poleTop + 8);
      ctx.lineTo(x - 56 * scale, roadTop + 110 * scale);
      ctx.lineTo(x + 100 * scale, roadTop + 110 * scale);
      ctx.closePath();
      ctx.fill();
      // glow
      const gl = ctx.createRadialGradient(x + 8 * scale, poleTop + 8 * scale, 2, x + 8 * scale, poleTop + 8 * scale, 68 * scale);
      gl.addColorStop(0, 'rgba(254,240,138,0.85)');
      gl.addColorStop(0.25, 'rgba(253,224,71,0.28)');
      gl.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(x + 8 * scale, poleTop + 8 * scale, 68 * scale, 0, TAU);
      ctx.fill();
      // pole
      ctx.strokeStyle = '#3f3f46';
      ctx.lineWidth = Math.max(2, 3.4 * scale);
      ctx.beginPath();
      ctx.moveTo(x - 22 * scale, roadTop - 6);
      ctx.lineTo(x - 22 * scale, poleTop);
      ctx.quadraticCurveTo(x - 22 * scale, poleTop - 12 * scale, x - 6 * scale, poleTop - 10 * scale);
      ctx.lineTo(x + 12 * scale, poleTop - 4 * scale);
      ctx.stroke();
      // lamp fixture
      ctx.fillStyle = '#fef9c3';
      ctx.shadowColor = '#fde68a';
      ctx.shadowBlur = 14;
      roundedRect(ctx, x + 2 * scale, poleTop - 4 * scale, 24 * scale, 9 * scale, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();

      // wet reflection under lamp
      if (this.setup.weather !== 'dry') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const a = this.setup.weather === 'rain' ? 0.17 : 0.08;
        const rg = ctx.createLinearGradient(0, roadTop + 10, 0, roadTop + 150 * scale);
        rg.addColorStop(0, `rgba(253,230,138,${a})`);
        rg.addColorStop(1, 'rgba(253,230,138,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(x - 12 * scale, roadTop + 10, 40 * scale, 150 * scale);
        ctx.restore();
      }
    }

    // Neon signs mounted on the barrier
    const signSpacing = 56;
    const firstSign = Math.floor((playerDistance - 20) / signSpacing) * signSpacing;
    let idx = 0;
    for (let d = firstSign; d < playerDistance + W / pxPerMeter + 30; d += signSpacing) {
      idx += 1;
      const x = playerX + (d - playerDistance) * pxPerMeter;
      if (x < -180 * scale || x > W + 80 * scale) continue;
      const ti = Math.abs(Math.round(d / signSpacing)) + idx;
      const text = SIGN_TEXTS[ti % SIGN_TEXTS.length];
      const color = SIGN_COLORS[(ti * 3) % SIGN_COLORS.length];
      const bw = Math.max(86, 118 * scale);
      const bh = Math.max(24, 30 * scale);
      const by = roadTop - 16 - bh - 26 * scale;
      const bx = x;
      // support posts
      ctx.strokeStyle = '#3f3f46';
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      ctx.beginPath();
      ctx.moveTo(bx + bw * 0.16, by + bh);
      ctx.lineTo(bx + bw * 0.16, roadTop - 14);
      ctx.moveTo(bx + bw * 0.84, by + bh);
      ctx.lineTo(bx + bw * 0.84, roadTop - 14);
      ctx.stroke();
      ctx.save();
      roundedRect(ctx, bx, by, bw, bh, 5 * scale);
      ctx.fillStyle = 'rgba(7,8,16,0.82)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = `800 ${Math.max(10, Math.round(14 * scale))}px "Segoe UI", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + bw / 2, by + bh / 2 + 1);
      ctx.restore();
      // glow reflection on wet road
      if (this.setup.weather !== 'dry') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const a = this.setup.weather === 'rain' ? 0.14 : 0.06;
        const g = ctx.createLinearGradient(0, roadTop + 14, 0, roadTop + 100 * scale);
        g.addColorStop(0, hexToRgba(color, a));
        g.addColorStop(1, hexToRgba(color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(bx + 8, roadTop + 14, bw - 16, 86 * scale);
        ctx.restore();
      }
    }
  }

  private drawStartAndFinish(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    roadTop: number,
    horizonY: number,
    playerDistance: number,
    playerX: number,
    pxPerMeter: number,
    scale: number,
  ): void {
    const finishWorld = this.setup.raceDistance - 0.8;
    const lines: Array<{ world: number; kind: 'start' | 'finish' }> = [
      { world: -0.8, kind: 'start' },
      { world: finishWorld, kind: 'finish' },
    ];
    for (const line of lines) {
      const x = playerX + (line.world - playerDistance) * pxPerMeter;
      if (x < -220 || x > W + 220) continue;
      const bandW = (line.kind === 'finish' ? 15 : 9) * scale;
      // ground stripe
      const y0 = roadTop + 8;
      const y1 = H - 6;
      const rows = Math.max(8, Math.floor((y1 - y0) / (bandW * 0.9)));
      for (let r = 0; r < rows; r += 1) {
        const ry = y0 + ((y1 - y0) * r) / rows;
        const rh = (y1 - y0) / rows;
        for (let c = 0; c < (line.kind === 'finish' ? 2 : 1); c += 1) {
          const isWhite = line.kind === 'start' ? true : (r + c) % 2 === 0;
          ctx.fillStyle = isWhite ? (line.kind === 'start' ? 'rgba(241,245,249,0.7)' : 'rgba(244,244,245,0.85)') : 'rgba(9,9,11,0.9)';
          ctx.fillRect(x + c * bandW, ry, bandW, rh + 0.5);
        }
      }
      if (line.kind === 'finish') {
        // overhead finish gantry
        const beamY = horizonY - 78 * scale;
        const postX = x + bandW;
        ctx.save();
        const post = ctx.createLinearGradient(postX - 6 * scale, 0, postX + 8 * scale, 0);
        post.addColorStop(0, '#71717a');
        post.addColorStop(0.5, '#d4d4d8');
        post.addColorStop(1, '#3f3f46');
        ctx.fillStyle = post;
        ctx.fillRect(postX - 5 * scale, beamY, 10 * scale, y1 - beamY);
        // banner beam
        const bw = Math.min(190 * scale, 240);
        const bx = postX - bw + 14 * scale;
        const bh = Math.max(26, 34 * scale);
        ctx.fillStyle = '#0c0d15';
        ctx.fillRect(bx, beamY, bw, bh);
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2 * scale;
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 12;
        ctx.strokeRect(bx, beamY, bw, bh);
        ctx.shadowBlur = 0;
        // checkered edges
        const sq = bh * 0.42;
        for (let i = 0; i < Math.floor(bw / sq); i += 1) {
          ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#09090b';
          ctx.fillRect(bx + i * sq, beamY - sq * 0.45, sq, sq * 0.45);
          ctx.fillRect(bx + i * sq, beamY + bh, sq, sq * 0.45);
        }
        ctx.fillStyle = '#f8fafc';
        ctx.font = `900 ${Math.max(13, Math.round(19 * scale))}px "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 10;
        ctx.fillText('FINISH', bx + bw / 2, beamY + bh / 2 + 1);
        ctx.restore();
      } else {
        // small start gantry sign
        const beamY = horizonY - 66 * scale;
        const postX = x + bandW * 0.5;
        ctx.save();
        ctx.fillStyle = '#52525b';
        ctx.fillRect(postX - 3 * scale, beamY, 6 * scale, y1 - beamY);
        const bw = 105 * scale;
        ctx.fillStyle = 'rgba(9,9,11,0.9)';
        ctx.fillRect(postX - bw / 2, beamY - 8 * scale, bw, 26 * scale);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 1.8 * scale;
        ctx.shadowColor = '#22c55e';
        ctx.shadowBlur = 10;
        ctx.strokeRect(postX - bw / 2, beamY - 8 * scale, bw, 26 * scale);
        ctx.fillStyle = '#bbf7d0';
        ctx.font = `800 ${Math.max(11, Math.round(14 * scale))}px "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('START', postX, beamY + 5 * scale);
        ctx.restore();
      }
    }
  }

  // ── Racers ─────────────────────────────────────────────────────────────────

  private emitContinuous(racer: RacerSnapshot, visual: VisualConfig, dt: number, scale: number): void {
    if (racer.isGhost || racer.finished) return;
    const pos = this.racerPos.get(racer.id);
    if (!pos || pos.x < -160 || pos.x > this.width + 160) return;
    const { x, y } = pos;
    const roadSpeed = racer.speedMs * 46 * Math.max(0.62, scale);

    // tire smoke while spinning
    if (racer.wheelspinAmount > 0.04 && !racer.dnf) {
      const key = `${racer.id}:smoke`;
      const rate = 24 * racer.wheelspinAmount + 10;
      const acc = (this.smokeAcc.get(key) ?? 0) + rate * dt;
      let count = Math.floor(acc);
      this.smokeAcc.set(key, acc - count);
      count = Math.min(count, 4);
      for (let i = 0; i < count; i += 1) {
        const size = (8 + Math.random() * 11) * scale;
        this.spawnParticle({
          kind: 'smoke',
          x: x - Math.random() * 10 * scale,
          y: y - 3 * scale - Math.random() * 5 * scale,
          vx: -roadSpeed * 0.12 - (20 + Math.random() * 80) * scale,
          vy: (-14 - Math.random() * 46) * scale,
          life: 0.55 + Math.random() * 0.8,
          maxLife: 1.35,
          size,
          color: SMOKE_COLORS[Math.floor(Math.random() * SMOKE_COLORS.length)],
          gravity: -10 * scale,
          drag: 0.9,
          spin: (Math.random() - 0.5) * 2,
        });
      }
    }

    // NOS continuous flame
    if (racer.nitroActive) {
      for (let i = 0; i < 2; i += 1) {
        const palette = FLAME_BLUE;
        this.spawnParticle({
          kind: 'flame',
          x: x - 52 * scale + (Math.random() - 0.5) * 4 * scale,
          y: y - 34 * scale + (Math.random() - 0.5) * 5 * scale,
          vx: -roadSpeed * 0.15 - (120 + Math.random() * 160) * scale,
          vy: (-15 + Math.random() * 30) * scale,
          life: 0.12 + Math.random() * 0.15,
          maxLife: 0.28,
          size: (4.5 + Math.random() * 5) * scale,
          color: palette[Math.floor(Math.random() * palette.length)],
          gravity: -10 * scale,
          drag: 0.93,
          spin: 0,
        });
      }
    }

    // heat smoke
    if (racer.heat > 87 && !racer.dnf) {
      const key = `${racer.id}:heat`;
      const rate = (racer.heat - 85) * 1.5;
      const acc = (this.heatAcc.get(key) ?? 0) + rate * dt;
      let count = Math.floor(acc);
      this.heatAcc.set(key, acc - count);
      count = Math.min(count, 2);
      for (let i = 0; i < count; i += 1) {
        this.spawnParticle({
          kind: 'smoke',
          x: x + (18 + Math.random() * 20) * scale,
          y: y - (44 + Math.random() * 14) * scale,
          vx: -roadSpeed * 0.08 - (10 + Math.random() * 30) * scale,
          vy: (-35 - Math.random() * 35) * scale,
          life: 0.45 + Math.random() * 0.5,
          maxLife: 0.95,
          size: (5 + Math.random() * 6) * scale,
          color: SMOKE_COLORS[Math.floor(Math.random() * SMOKE_COLORS.length)],
          gravity: -22 * scale,
          drag: 0.93,
          spin: (Math.random() - 0.5) * 2,
        });
      }
    }

    // rain spray behind rear wheel
    if (this.setup.weather !== 'dry' && racer.speedMs > 5 && !racer.dnf) {
      const key = `${racer.id}:spray`;
      const rainFactor = this.setup.weather === 'rain' ? 1 : 0.35;
      const rate = (18 + racer.speedMs * 1.9) * rainFactor;
      const acc = (this.sprayAcc.get(key) ?? 0) + rate * dt;
      let count = Math.floor(acc);
      this.sprayAcc.set(key, acc - count);
      count = Math.min(count, 5);
      for (let i = 0; i < count; i += 1) {
        this.spawnParticle({
          kind: 'spray',
          x: x - (6 + Math.random() * 12) * scale,
          y: y - (4 + Math.random() * 4) * scale,
          vx: -roadSpeed * (0.14 + Math.random() * 0.14) - 20 * scale,
          vy: (-45 - Math.random() * 95) * scale,
          life: 0.22 + Math.random() * 0.32,
          maxLife: 0.55,
          size: (1.4 + Math.random() * 2.2) * scale,
          color: this.setup.weather === 'rain' ? 'rgba(191,219,254,' : 'rgba(224,231,255,',
          gravity: 420 * scale,
          drag: 0.98,
          spin: 0,
        });
      }
      if (Math.random() < dt * 9 * rainFactor) {
        this.spawnMist(x - 18 * scale, y - 4 * scale, scale, 1);
      }
    }
    void visual;
  }

  private drawRacer(
    ctx: CanvasRenderingContext2D,
    racer: RacerSnapshot,
    vehicle: VehicleSetup,
    ghost: boolean,
    dt: number,
    scale: number,
  ): void {
    const pos = this.racerPos.get(racer.id);
    if (!pos) return;
    const W = this.width;
    const { x, y } = pos;
    if (x < -220 * scale || x > W + 200 * scale) return;
    if (ghost && (racer.finished || racer.distance >= this.setup.raceDistance)) {
      // still render the ghost parked/posed at the line if nearby
    }
    const spinKey = racer.id;
    const extra = (this.spinExtra.get(spinKey) ?? 0) + (racer.wheelspinAmount > 0.05 ? dt * (16 + racer.wheelspinAmount * 34) : 0);
    this.spinExtra.set(spinKey, extra);
    const radius = vehicle.bike.wheelRadiusM;
    const rotation = racer.distance / radius + extra;

    // speed trail for ghost
    if (ghost) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(x - 130 * scale, y - 50 * scale, x + 20 * scale, y - 40 * scale);
      g.addColorStop(0, 'rgba(6,182,212,0)');
      g.addColorStop(0.7, 'rgba(6,182,212,0.22)');
      g.addColorStop(1, 'rgba(34,211,238,0.35)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 140 * scale, y - 50 * scale);
      ctx.lineTo(x + 10 * scale, y - 100 * scale);
      ctx.lineTo(x + 25 * scale, y - 42 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawBike(ctx, x, y, scale, {
      frame: vehicle.bike.frame,
      visual: ghost
        ? { ...vehicle.visual, bodyColor: '#0e7490', accentColor: '#67e8f9' }
        : vehicle.visual,
      swingarmLengthFactor: vehicle.build?.swingarmLengthFactor ?? 1,
      wheelRotation: rotation,
      tuck: racer.tucking && !ghost,
      wheelieAngle: racer.wheelieAngle,
      ghost,
      nosActive: racer.nitroActive && !ghost,
      throttle: ghost ? 0.3 : racer.finished ? 0 : 0.8,
      time: this.time,
      heat: racer.heat,
      isRival: !racer.isPlayer && !ghost,
    });

    // DNF driver bail-out indicator / broken plume handled via particles
    if (ghost) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#22d3ee';
      ctx.font = `700 ${Math.max(9, Math.round(10 * scale))}px "Segoe UI", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 8;
      ctx.fillText('GHOST', x + 62 * scale, y + 22 * scale);
      ctx.restore();
    }
  }

  private drawGapIndicator(
    ctx: CanvasRenderingContext2D,
    W: number,
    y: number,
    scale: number,
    player: RacerSnapshot,
    other: RacerSnapshot,
    color: string,
    label: string,
  ): void {
    const pos = this.racerPos.get(other.id);
    if (!pos) return;
    const gapM = other.distance - player.distance;
    const offRight = pos.x > W - 26;
    const offLeft = pos.x < -40;
    if (!offRight && !offLeft) return;
    const pad = 10;
    const cx = offRight ? W - 46 : 38;
    const cy = clamp(y - 46 * scale, 96, this.height - 180);
    ctx.save();
    ctx.globalAlpha = 0.95;
    // arrow
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    if (offRight) {
      ctx.moveTo(cx + 24, cy);
      ctx.lineTo(cx + 6, cy - 12);
      ctx.lineTo(cx + 6, cy + 12);
    } else {
      ctx.moveTo(cx - 24, cy);
      ctx.lineTo(cx - 6, cy - 12);
      ctx.lineTo(cx - 6, cy + 12);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = `700 ${Math.max(9, Math.round(10 * scale))}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(label, cx, cy - 24);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`${gapM >= 0 ? '+' : ''}${gapM.toFixed(1)}m`, cx, cy + 26);
    ctx.restore();
    void pad;
  }

  // ── Particles ──────────────────────────────────────────────────────────────

  private updateParticles(dt: number, scale: number): void {
    void scale;
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      const dragFactor = Math.pow(p.drag, dt * 60);
      p.vx *= dragFactor;
      p.vy *= dragFactor;
      if (p.kind === 'spray' && p.y > this.height - 20) {
        p.life = 0;
      }
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, front: boolean): void {
    ctx.save();
    for (const p of this.particles) {
      const isFront = p.kind === 'flame' || p.kind === 'spark';
      if (isFront !== front) continue;
      const t = clamp01(p.life / p.maxLife);
      if (p.kind === 'smoke' || p.kind === 'mist') {
        const grow = 1 + (1 - t) * 1.7;
        const alpha = (p.kind === 'mist' ? 0.14 : 0.3) * t;
        ctx.fillStyle = `${p.color}${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * grow, 0, TAU);
        ctx.fill();
      } else if (p.kind === 'flame') {
        ctx.globalCompositeOperation = 'lighter';
        const alpha = clamp01(t * 1.6);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        const stretch = 1.2 + (1 - t) * 1.6;
        ctx.ellipse(p.x, p.y, p.size * stretch, p.size * 0.72, Math.PI + Math.atan2(p.vy, p.vx), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'spark') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp01(t * 1.4);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'spray') {
        ctx.fillStyle = `${p.color}${(0.55 * t).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // ── Speed lines & weather ──────────────────────────────────────────────────

  private drawSpeedLines(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    horizonY: number,
    speedKmh: number,
    dt: number,
    scale: number,
  ): void {
    if (speedKmh < 125) return;
    const intensity = clamp01((speedKmh - 125) / 90);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const line of this.speedLines) {
      line.x -= (line.speed * (0.9 + intensity * 1.6) * W * 0.55 * dt) / Math.max(1, W / 1000) * 0.55;
      if (line.x < -0.2) {
        line.x = 1.15 + Math.random() * 0.2;
        line.y = 0.1 + Math.random() * 0.74;
      }
      const yAbs = horizonY * 0.3 + line.y * (H - horizonY * 0.3);
      const xAbs = line.x * W;
      const len = line.len * scale * (0.7 + intensity * 0.8);
      const g = ctx.createLinearGradient(xAbs, yAbs, xAbs + len, yAbs);
      const alpha = line.alpha * intensity * (yAbs > horizonY ? 0.75 : 0.5);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(224,242,254,${alpha.toFixed(3)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.2 + line.speed * 0.6;
      ctx.beginPath();
      ctx.moveTo(xAbs, yAbs);
      ctx.lineTo(xAbs + len, yAbs);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawWeather(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    horizonY: number,
    roadTop: number,
    groundY: number,
    scale: number,
    dt: number,
    snapshot: RaceSnapshot,
  ): void {
    const weather = this.setup.weather;
    // Fog / low visibility
    if (weather !== 'dry') {
      const fogAlpha = weather === 'rain' ? 0.24 : 0.16;
      const fog = ctx.createLinearGradient(0, horizonY - 50, 0, groundY + 30);
      fog.addColorStop(0, 'rgba(148,163,184,0)');
      fog.addColorStop(0.42, `rgba(148,163,184,${fogAlpha})`);
      fog.addColorStop(1, 'rgba(148,163,184,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, horizonY - 50, W, groundY - horizonY + 80);
      // drifting low mist
      ctx.save();
      for (let i = 0; i < 3; i += 1) {
        const mx = ((i * 0.37 + this.time * 0.012) % 1.3) * W - W * 0.1;
        const my = horizonY + (groundY - horizonY) * (0.5 + i * 0.14);
        const g = ctx.createRadialGradient(mx, my, 2, mx, my, W * 0.24);
        g.addColorStop(0, `rgba(203,213,225,${weather === 'rain' ? 0.09 : 0.07})`);
        g.addColorStop(1, 'rgba(203,213,225,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(mx, my, W * 0.26, Math.max(12, 26 * scale), 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    if (weather === 'rain') {
      // Slanted rain streaks
      ctx.save();
      ctx.lineCap = 'round';
      for (const drop of this.rain) {
        drop.y += drop.speed * dt * 1.9;
        drop.x -= drop.speed * dt * 0.38;
        if (drop.y > 1.05) {
          drop.y = -0.05;
          drop.x = Math.random() * 1.15;
        }
        if (drop.x < -0.05) drop.x += 1.15;
        const x = drop.x * W;
        const y = drop.y * H;
        const len = drop.len * scale;
        ctx.strokeStyle = `rgba(186,230,253,${drop.alpha})`;
        ctx.lineWidth = Math.max(1, 1.25 * scale);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.22, y + len);
        ctx.stroke();
      }
      ctx.restore();

      // road splashes / bubbles
      ctx.save();
      const rng = mulberry32(Math.floor(this.time * 12) + 7);
      for (let i = 0; i < 16; i += 1) {
        const sx = rng() * W;
        const sy = roadTop + 10 + rng() * (H - roadTop - 20);
        const r = (2 + rng() * 5) * scale;
        const phase = (this.time * 5 + rng()) % 1;
        ctx.strokeStyle = `rgba(191,219,254,${(1 - phase) * 0.32})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(sx, sy, r * (0.6 + phase), r * (0.24 + phase * 0.3), 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      // lightning-less cool blue grade
      ctx.fillStyle = 'rgba(30,58,138,0.06)';
      ctx.fillRect(0, 0, W, H);
    } else if (weather === 'damp') {
      // floating mist motes
      ctx.save();
      const rng = mulberry32(311);
      for (let i = 0; i < 20; i += 1) {
        const bx = (rng() * 1.3 + this.time * 0.018 * (0.5 + rng())) % 1.2;
        const by = horizonY + rng() * (groundY - horizonY + 80);
        ctx.fillStyle = `rgba(224,242,254,${0.08 + 0.08 * Math.sin(this.time * 1.2 + i)})`;
        ctx.beginPath();
        ctx.arc(bx * W, by, (1 + rng() * 2.2) * scale, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    void snapshot;
  }

  // ── Christmas tree ─────────────────────────────────────────────────────────

  private drawStartTree(
    ctx: CanvasRenderingContext2D,
    W: number,
    snapshot: RaceSnapshot,
    scale: number,
  ): void {
    const treeW = 54 * Math.max(0.82, scale);
    const lampGap = 27 * Math.max(0.82, scale);
    const treeH = lampGap * 4 + 26;
    const x = W / 2 - treeW / 2;
    const y = Math.max(62, this.height * 0.13);
    const fade = snapshot.phase === 'countdown' ? 1 : clamp01(1 - (snapshot.raceTimeMs - 300) / 800);

    ctx.save();
    ctx.globalAlpha = fade;

    // hanging wires
    ctx.strokeStyle = 'rgba(82,82,91,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + treeW * 0.2, 0);
    ctx.lineTo(x + treeW * 0.2, y);
    ctx.moveTo(x + treeW * 0.8, 0);
    ctx.lineTo(x + treeW * 0.8, y);
    ctx.stroke();

    // board
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(9,9,12,0.92)';
    roundedRect(ctx, x, y, treeW, treeH, 9);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // bulbs
    const lampX = x + treeW / 2;
    for (let i = 0; i < 3; i += 1) {
      const cy = y + 22 + i * lampGap;
      const on = snapshot.greenLight ? true : snapshot.lightsOn > i;
      const r = 9.5 * Math.max(0.82, scale);
      if (on) {
        ctx.save();
        const glow = ctx.createRadialGradient(lampX, cy, 1, lampX, cy, r * 3.3);
        glow.addColorStop(0, 'rgba(250,204,21,0.7)');
        glow.addColorStop(0.45, 'rgba(234,179,8,0.25)');
        glow.addColorStop(1, 'rgba(234,179,8,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lampX, cy, r * 3.3, 0, TAU);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(lampX, cy, r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(lampX - r * 0.3, cy - r * 0.3, r * 0.3, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = '#3a2d10';
        ctx.beginPath();
        ctx.arc(lampX, cy, r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,113,108,0.5)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    // green bulb
    const gy = y + 22 + 3 * lampGap + 4;
    const gr = 9.5 * Math.max(0.82, scale);
    if (snapshot.greenLight) {
      ctx.save();
      const glow = ctx.createRadialGradient(lampX, gy, 1, lampX, gy, gr * 4);
      glow.addColorStop(0, 'rgba(74,222,128,0.85)');
      glow.addColorStop(0.4, 'rgba(34,197,94,0.32)');
      glow.addColorStop(1, 'rgba(34,197,94,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lampX, gy, gr * 4, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(lampX, gy, gr, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(lampX - gr * 0.3, gy - gr * 0.3, gr * 0.3, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = '#0f2f1c';
      ctx.beginPath();
      ctx.arc(lampX, gy, gr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,113,108,0.5)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Exposed layout helper for tests/debug. */
export function rendererLayoutHint(W: number, H: number): { scale: number; groundY: number; horizonY: number } {
  const scale = clamp(Math.min(W / 900, H / 560), 0.52, 1.12);
  const groundY = H - clamp(H * 0.2, 128, 190);
  const horizonY = groundY - clamp(H * 0.27, 110, 225);
  return { scale, groundY, horizonY };
}

export { drawBike };
