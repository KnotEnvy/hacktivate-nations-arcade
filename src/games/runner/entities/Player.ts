// ===== src/games/runner/entities/Player.ts =====
import { Vector2, Rectangle } from '@/games/shared/utils/Vector2';
import { weight } from '../systems/weight';

interface Afterimage {
  x: number;
  y: number;
  alpha: number;
  pose: 'run' | 'air' | 'slide';
  lean: number;
}

interface ScarfNode {
  x: number;
  y: number;
}

/**
 * The sprite is drawn larger than the 32px body that collides, standing on
 * the same ground line: the big helmet is above the body and never hits. A
 * slide is widened but not heightened, so its head stays under a hanging
 * barrier.
 */
const DRAW_SCALE = 1.6;
const SLIDE_STRETCH = 1.3;
const OUTLINE = '#F4F7FF';

/** Seconds the last tumble takes, and how far back it throws the runner. */
export const KNOCKED_DOWN_AFTER = 0.62;
const TUMBLE = KNOCKED_DOWN_AFTER;
const THROWN = 46;
/** Seconds the landing takes to settle after it. */
const SETTLE = 0.24;

/**
 * The runner.
 *
 * Feel notes, because they are the part that is easy to lose:
 *  - Gravity and the jump hold are scaled by dt, so the jump arc is identical
 *    on a 60Hz and a 144Hz display. The constants are tuned so 60Hz matches
 *    what the game shipped with.
 *  - COYOTE TIME lets a jump register for a moment after running off an edge.
 *  - JUMP BUFFERING lets a jump pressed just before landing fire on touchdown.
 *    Between them, the "I definitely pressed jump" deaths go away.
 */
export class Player {
  position: Vector2;
  velocity: Vector2;
  size: Vector2;

  private isGrounded = true;
  private isJumping = false;
  private isSliding = false;
  private slideDuration = 0;
  /** A tapped slide still lasts this long, so the move is never a no-op. */
  private slideMinDuration = 0.28;
  private groundY: number;
  private worldWidth: number;

  private jumpsRemaining = 1;
  private maxJumps = 1;
  private lastJumpPressed = false;
  private lastSlidePressed = false;

  private jumpPower = -11;
  private jumpHoldBoost = -0.6;
  private maxJumpHoldTime = 0.25;
  private jumpHoldTime = 0;

  private gravity = 0.8;
  /** Falling is heavier than rising: the classic snappy-jump trick. */
  private fallGravityScale = 1.35;
  private moveSpeed = 5;

  // Forgiveness windows.
  private coyoteTime = 0;
  private readonly coyoteWindow = 0.11;
  private jumpBuffer = 0;
  private readonly jumpBufferWindow = 0.13;

  // Animation
  /** True while the pose is being stroked as the outline under the paint. */
  private outlining = false;
  private runTime = 0;
  private squashStretch = 1;
  /** Full rotation played on a double jump. */
  private flipAngle = 0;
  private flipping = false;
  private lean = 0;

  /** Rim-light colour, set from the current stage palette. */
  private accent = '#FFFFFF';

  /** Seconds of knockback left after a hit; control is damped while it runs. */
  private hurtTimer = 0;

  private scarf: ScarfNode[] = [];
  private afterimages: Afterimage[] = [];
  private afterimageTimer = 0;
  private afterimageInterval = 0.03;

  /** Where the runner was, and how high, when the last hit landed. */
  private downFrom: { x: number; lift: number } | null = null;

  constructor(x: number, y: number, groundY: number, worldWidth: number) {
    this.position = new Vector2(x, y);
    this.velocity = new Vector2(0, 0);
    this.size = new Vector2(32, 32);
    this.groundY = groundY;
    this.worldWidth = worldWidth;
    for (let i = 0; i < 5; i++) this.scarf.push({ x, y });
  }

  /** Tint the rim light to the stage so the runner sits in its light. */
  setAccent(color: string): void {
    this.accent = color;
  }

  update(
    dt: number,
    inputPressed: boolean,
    hasDoubleJump: boolean = false,
    leftPressed: boolean = false,
    rightPressed: boolean = false,
    downPressed: boolean = false
  ): void {
    this.maxJumps = hasDoubleJump ? 2 : 1;

    // Horizontal movement (disabled while sliding, damped while hurt).
    if (this.hurtTimer > 0) {
      this.hurtTimer = Math.max(0, this.hurtTimer - dt);
      // Ease the knockback out rather than snapping control back.
      this.velocity.x *= Math.max(0, 1 - dt * 6);
    } else if (!this.isSliding) {
      this.velocity.x = 0;
      if (leftPressed) this.velocity.x -= this.moveSpeed;
      if (rightPressed) this.velocity.x += this.moveSpeed;
    }

    // Slide start (only when grounded and not already sliding)
    if (downPressed && !this.lastSlidePressed && this.isGrounded && !this.isSliding) {
      this.startSlide();
    }

    if (this.isSliding) {
      this.slideDuration += dt;
      // A slide lasts as long as the button is held.
      //
      // It used to stop dead at 0.55s whatever the player was doing, and
      // because starting one needs a fresh press, holding DOWN through a run
      // of barriers stood the runner straight up into the second one. Sliding
      // is not a free dodge — a blocker still stops it and a pit still opens
      // under it — so there is no reason to cap it.
      if (!downPressed && this.slideDuration >= this.slideMinDuration) {
        this.endSlide();
      }
    }

    this.lastSlidePressed = downPressed;

    // Buffer the press, then spend it the moment a jump is legal.
    if (inputPressed && !this.lastJumpPressed) {
      this.jumpBuffer = this.jumpBufferWindow;
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.coyoteTime = Math.max(0, this.coyoteTime - dt);

    const groundJumpAvailable = this.isGrounded || this.coyoteTime > 0;
    const canJump =
      !this.isSliding && (groundJumpAvailable || this.jumpsRemaining > 0);

    if (this.jumpBuffer > 0 && canJump) {
      // A coyote jump spends the ground jump rather than an air jump.
      if (!this.isGrounded && this.coyoteTime > 0) {
        this.jumpsRemaining = this.maxJumps;
      }
      this.jump();
      this.jumpBuffer = 0;
      this.coyoteTime = 0;
    }

    // Variable jump height while the button is held.
    if (this.isJumping && inputPressed && this.jumpHoldTime < this.maxJumpHoldTime) {
      this.velocity.y += this.jumpHoldBoost * dt * 60;
      this.jumpHoldTime += dt;
    } else if (!inputPressed) {
      this.isJumping = false;
    }

    this.lastJumpPressed = inputPressed;

    // Gravity, dt-scaled, heavier on the way down.
    const g = this.velocity.y > 0 ? this.gravity * this.fallGravityScale : this.gravity;
    this.velocity.y += g * dt * 60;

    this.position = this.position.add(this.velocity.multiply(dt * 60));
    this.position.x = Math.max(0, Math.min(this.worldWidth - this.size.x, this.position.x));

    // Ground collision
    if (this.position.y >= this.groundY - this.size.y) {
      const wasAirborne = !this.isGrounded;
      this.position.y = this.groundY - this.size.y;
      this.velocity.y = 0;
      this.isGrounded = true;
      this.isJumping = false;
      this.jumpsRemaining = this.maxJumps;
      this.jumpHoldTime = 0;
      this.coyoteTime = this.coyoteWindow;
      this.flipping = false;
      this.flipAngle = 0;

      if (wasAirborne) this.squashStretch = 1.4;
    } else {
      if (this.isGrounded) this.coyoteTime = this.coyoteWindow;
      this.isGrounded = false;
    }

    this.updateAnimations(dt);
    this.updateScarf(dt);
  }

  private updateAnimations(dt: number): void {
    this.runTime += dt * (this.isGrounded ? 11 : 6);

    // Squash and stretch recovery.
    if (this.squashStretch < 1) {
      this.squashStretch = Math.min(1, this.squashStretch + dt * 3.2);
    } else if (this.squashStretch > 1) {
      this.squashStretch = Math.max(1, this.squashStretch - dt * 3.2);
    }

    // The double-jump flip, once round and done.
    if (this.flipping) {
      this.flipAngle += dt * 13;
      if (this.flipAngle >= Math.PI * 2) {
        this.flipAngle = 0;
        this.flipping = false;
      }
    }

    // Lean into the motion: forward while running, back while rising.
    const targetLean = this.isSliding
      ? 0.34
      : this.isGrounded
        ? 0.1
        : Math.max(-0.28, Math.min(0.3, this.velocity.y * 0.025));
    this.lean += (targetLean - this.lean) * Math.min(1, dt * 12);
  }

  /** The scarf chases the body with a lag per node — cheap, reads as cloth. */
  private updateScarf(dt: number): void {
    const shoulder = this.shoulder();
    const anchorX = shoulder.x;
    const anchorY = shoulder.y;
    const follow = Math.min(1, dt * 22);

    let px = anchorX;
    let py = anchorY;
    for (let i = 0; i < this.scarf.length; i++) {
      const node = this.scarf[i];
      // Each node trails the one ahead, pushed back by the run and lifted by
      // upward motion, so the scarf streams behind and flicks on a jump.
      const targetX = px - (i === 0 ? 6 : 8) - (this.isSliding ? 2 : 0);
      // Gravity on the tail plus a travelling wave: the old version pinned
      // every node at shoulder height, which read as a stiff red blade.
      const droop = this.isSliding ? 0.6 : 1.6 + i * 0.5;
      const targetY =
        py + droop + this.velocity.y * 0.2 + Math.sin(this.runTime * 0.9 + i * 0.9) * 2.2;
      node.x += (targetX - node.x) * follow;
      node.y += (targetY - node.y) * follow;
      px = node.x;
      py = node.y;
    }
  }

  updateAfterimages(dt: number, hasSpeedBoost: boolean): void {
    if (hasSpeedBoost) {
      this.afterimageTimer += dt;
      if (this.afterimageTimer >= this.afterimageInterval) {
        this.afterimageTimer = 0;
        this.afterimages.unshift({
          x: this.position.x,
          y: this.position.y,
          alpha: 0.55,
          pose: this.isSliding ? 'slide' : this.isGrounded ? 'run' : 'air',
          lean: this.lean,
        });
        if (this.afterimages.length > 6) this.afterimages.pop();
      }
    } else {
      this.afterimages = [];
      this.afterimageTimer = 0;
    }

    this.afterimages = this.afterimages.filter(img => {
      img.alpha -= dt * 2.2;
      return img.alpha > 0;
    });
  }

  jump(): void {
    if (this.jumpsRemaining <= 0) return;

    const wasAirborne = !this.isGrounded;
    this.velocity.y = wasAirborne ? this.jumpPower * 0.88 : this.jumpPower;
    this.jumpsRemaining--;
    this.isJumping = true;
    this.jumpHoldTime = 0;
    this.squashStretch = 0.62;
    this.isGrounded = false;

    // The second jump gets a flip, so it looks as good as it feels.
    if (wasAirborne) {
      this.flipping = true;
      this.flipAngle = 0;
    }
  }

  /**
   * External forces from the stage features.
   *
   * All three work in px PER FRAME at 60Hz, the same units the rest of this
   * class uses, and are applied on top of whatever the player is already
   * doing rather than replacing it.
   */

  /** A sideways shove, e.g. a desert gust. Fought with the movement keys. */
  pushBy(amount: number): void {
    this.position.x += amount;
    this.position.x = Math.max(
      0,
      Math.min(this.worldWidth - this.size.x, this.position.x)
    );
  }

  /** A sustained upward pull, e.g. an updraft column. Caps the rise so the
   *  player floats up the column instead of being fired through the roof. */
  lift(amount: number): void {
    this.velocity.y = Math.max(-7.5, this.velocity.y + amount);
    // Riding a column refreshes the air jump, so the high route can be
    // extended rather than being a dead end.
    this.jumpsRemaining = this.maxJumps;
    this.isJumping = false;
  }

  /** A one-shot launch, e.g. a bounce pad. Stronger than any jump. */
  launch(power: number): void {
    this.velocity.y = power;
    this.isGrounded = false;
    this.isJumping = false;
    this.jumpHoldTime = 0;
    this.jumpsRemaining = this.maxJumps;
    this.squashStretch = 0.55;
    this.flipping = true;
    this.flipAngle = 0;
  }

  /**
   * Take a hit: a short knockback the player rides out.
   *
   * velocity here is px per frame at 60Hz, not px per second — the old call
   * site set -200 and teleported the runner into the left wall in one step.
   */
  hurt(): void {
    this.hurtTimer = 0.3;
    this.velocity.x = -3.2;
    this.velocity.y = -6;
    this.isSliding = false;
    this.squashStretch = 1.35;
  }

  /**
   * The last hit. From here the runner is drawn by `renderKnockedOut`; nothing
   * of the run reads this.
   */
  knockOut(): void {
    this.downFrom = {
      x: this.position.x + this.size.x / 2,
      lift: Math.max(0, this.groundY - (this.position.y + this.size.y)),
    };
  }

  /** World x of the middle of the runner once he is down. */
  knockedDownAt(): number {
    const from = this.downFrom?.x ?? this.position.x + this.size.x / 2;
    return Math.max(40, from - THROWN);
  }

  startSlide(): void {
    this.isSliding = true;
    this.slideDuration = 0;
    this.squashStretch = 1.3;
  }

  endSlide(): void {
    this.isSliding = false;
    this.slideDuration = 0;
  }

  render(ctx: CanvasRenderingContext2D): void {
    this.renderAfterimages(ctx);
    this.renderShadow(ctx);
    this.renderScarf(ctx);

    const bob = this.isGrounded && !this.isSliding ? Math.abs(Math.sin(this.runTime)) * -2.2 : 0;

    ctx.save();
    const turn = this.flipping
      ? this.flipAngle
      : this.lean * (this.isSliding ? 0.25 : 0.55);
    this.place(ctx, this.position.x, this.position.y + bob, this.isSliding, turn, this.squashStretch);

    // Outline first, paint over it: only the silhouette's edge is left showing.
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = weight.tall ? 4.4 : 2.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.outlining = true;
    this.drawPose(ctx);
    this.outlining = false;
    this.drawPose(ctx);

    ctx.restore();
  }

  /**
   * The run is over: one backward tumble, then flat on his back, seeing
   * stars. `t` is the seconds since the hit. With `still` there is no tumble
   * and nothing turns: the runner is simply down.
   */
  renderKnockedOut(ctx: CanvasRenderingContext2D, t: number, still: boolean): void {
    const from = this.downFrom ?? { x: this.position.x + this.size.x / 2, lift: 0 };
    const u = still ? 1 : Math.max(0, Math.min(1, t / TUMBLE));
    const ease = 1 - (1 - u) * (1 - u);
    const v = still ? 1 : Math.max(0, Math.min(1, (t - TUMBLE) / SETTLE));
    const hop = u >= 1 ? Math.sin(v * Math.PI) * 7 * (1 - v) : 0;

    // Lying down, the back of the helmet rests on the road.
    const rest = 8.6 * DRAW_SCALE;
    const stand = 18 * DRAW_SCALE + from.lift;
    const height = stand + (rest - stand) * u + Math.sin(u * Math.PI) * 40 + hop;
    const x = Math.max(40, from.x - THROWN * ease - v * 5);
    // Once right over backwards, and on to his back: head away from the road
    // ahead, face to the sky.
    const angle = -(Math.PI * 2.5) * ease;

    // Shadow: long, because he is.
    const fade = Math.max(0.35, 1 - (height - rest) / 170);
    ctx.save();
    ctx.globalAlpha = (weight.tall ? 0.42 : 0.3) * fade;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(x, this.groundY - 1, 19 + 13 * u, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x, this.groundY - height);
    ctx.rotate(angle);
    ctx.scale(DRAW_SCALE, DRAW_SCALE);
    ctx.translate(-17, -18);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = weight.tall ? 4.4 : 2.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.outlining = true;
    this.drawDownPose(ctx, u, angle);
    this.outlining = false;
    this.drawDownPose(ctx, u, angle);
    ctx.restore();

    if (u < 1) return;

    // Three stars going round over the helmet.
    const hx = x - 9.6 * DRAW_SCALE;
    const hy = this.groundY - rest - 28;
    const spin = still ? 0.6 : t * 3.2;
    const show = still ? 1 : v;
    ctx.save();
    ctx.globalAlpha = show;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = spin + (i * Math.PI * 2) / 3;
      const sx = hx + Math.cos(a) * 21;
      const sy = hy + Math.sin(a) * 6;
      const r = 6.4 + Math.sin(a) * 1.4;
      ctx.moveTo(sx, sy - r);
      ctx.quadraticCurveTo(sx, sy, sx + r, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + r);
      ctx.quadraticCurveTo(sx, sy, sx - r, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - r);
    }
    ctx.strokeStyle = '#1B1426';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#FFF6D2';
    ctx.fill();
    ctx.restore();
  }

  /** The knocked-out pose, in the same box: limbs flung, then fallen slack. */
  private drawDownPose(ctx: CanvasRenderingContext2D, u: number, turn: number): void {
    const to = (flung: number, slack: number) => flung + (slack - flung) * u;

    // The scarf keeps to the world while the body turns under it: streaming
    // behind, flicked up by the throw, then lying on the road past the helmet.
    ctx.save();
    ctx.translate(10.4, 14.5);
    ctx.rotate(0.15 * (1 - u) + Math.sin(u * Math.PI) * 0.5 - turn);
    ctx.beginPath();
    ctx.moveTo(0, -1.7);
    ctx.lineTo(-12, -1.9);
    ctx.lineTo(-19, -1.1);
    ctx.lineTo(-25, -1.9);
    ctx.lineTo(-21.5, 0);
    ctx.lineTo(-25, 1.6);
    ctx.lineTo(-19, 1.7);
    ctx.lineTo(-12, 1.3);
    ctx.lineTo(0, 1.7);
    ctx.closePath();
    this.ink(ctx, '#E8443C');
    ctx.restore();

    this.limb(ctx, 15, 25, to(0.9, 0.16), to(1.5, 0.05), 5.6, 5.4, this.suitDark, this.bootEnd(true));
    this.limb(ctx, 14, 16.5, to(2.4, 0.7), to(2.9, 0.25), 4.6, 4.4, this.suitDark, this.fistEnd(true));

    this.drawTorso(ctx);
    this.drawHead(ctx, 0);
    if (!this.outlining) {
      // Out cold: a cross where the visor's glint was.
      ctx.fillStyle = this.visor;
      ctx.fillRect(21.6, 9.9, 4.2, 2.4);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(20.4, 9.8);
      ctx.lineTo(23.4, 12.8);
      ctx.moveTo(23.4, 9.8);
      ctx.lineTo(20.4, 12.8);
      ctx.stroke();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = weight.tall ? 4.4 : 2.8;
    }

    this.limb(ctx, 17.5, 25, to(-1.5, -0.42), to(-0.3, 0.12), 5.6, 5.8, this.suit, this.bootEnd(false));
    this.limb(ctx, 17.5, 16.5, to(-2.3, -1.0), to(-2.8, -0.35), 4.6, 4.8, this.suitLight, this.fistEnd(false));
  }

  /** Map the 32x36 pose box onto the world, standing on its boots. */
  private place(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    sliding: boolean,
    turn: number,
    squash: number
  ): void {
    ctx.translate(x + this.size.x / 2, y + this.size.y);
    // Lean and flip about the middle of the body, not the feet.
    const middle = sliding ? 10 : 26;
    ctx.translate(0, -middle);
    ctx.rotate(turn);
    ctx.translate(0, middle);
    if (sliding) ctx.scale(SLIDE_STRETCH, 1);
    else ctx.scale(DRAW_SCALE * squash, DRAW_SCALE * (2 - squash));
    ctx.translate(-this.size.x / 2, sliding ? -30 : -36);
  }

  private drawPose(ctx: CanvasRenderingContext2D): void {
    if (this.isSliding) this.drawSlidePose(ctx);
    else if (this.isGrounded) this.drawRunPose(ctx);
    else this.drawAirPose(ctx);
  }

  /** Where the scarf is tied, in world space. */
  private shoulder(): { x: number; y: number } {
    return this.isSliding
      ? { x: this.position.x + 12, y: this.position.y + 19 }
      : { x: this.position.x + 11, y: this.position.y - 2 };
  }

  // --------------------------------------------------------------- poses ---
  //
  // All poses are drawn in a 32x36 box, feet on y = 36. The runner is built
  // like the one on the cabinet: a big round helmet with two teal bands and a
  // dark visor, a white chest plate, short quick legs. Shared palette, so the
  // silhouette stays the same colour block however it is posed.

  // A DARK body with BRIGHT trim, deliberately.
  //
  // The first pass dressed the runner in green, which vanished against the
  // meadow and the forest floor. A dark slate silhouette holds up against the
  // four bright stages, and the cyan trim plus the white chest panel hold up
  // against the dark one. The red scarf is the single warm note, and it is
  // never a colour any stage uses for its ground.
  private readonly suit = '#2B3A5C';
  private readonly suitDark = '#19233A';
  private readonly suitLight = '#3F5485';
  private readonly trim = '#3BE0D0';
  private readonly panel = '#F1F4FA';
  private readonly skin = '#F8C99B';
  private readonly skinShade = '#DFA273';
  private readonly visor = '#0B1626';
  private readonly boot = '#141C2E';

  /** Fills the current path, or strokes it while the outline is being laid. */
  private ink(ctx: CanvasRenderingContext2D, color: string): void {
    if (this.outlining) {
      ctx.stroke();
      return;
    }
    ctx.fillStyle = color;
    ctx.fill();
  }

  /** A limb of two joints from (x, y): each part a capsule, ending in `end`. */
  private limb(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    upper: number,
    lower: number,
    length: number,
    width: number,
    color: string,
    end: (ctx: CanvasRenderingContext2D) => void
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(upper);
    this.capsule(ctx, -width / 2, -width / 2, width, length + width / 2, color);
    ctx.translate(0, length - 0.5);
    ctx.rotate(lower - upper);
    this.capsule(ctx, -width / 2, -width / 2, width, length + width / 2, color);
    ctx.translate(0, length);
    end(ctx);
    ctx.restore();
  }

  private capsule(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string
  ): void {
    this.roundRect(ctx, x, y, w, h, Math.min(w, h) / 2, color);
  }

  /** A boot, toe forward, with the teal sole on the near leg. */
  private bootEnd(back: boolean): (ctx: CanvasRenderingContext2D) => void {
    return ctx => {
      this.roundRect(ctx, -3.2, -2.6, 9.4, 5.6, 2.4, this.boot);
      if (!back && !this.outlining) {
        ctx.fillStyle = this.trim;
        ctx.fillRect(-2.6, 1.6, 8.2, 1.4);
      }
    };
  }

  private fistEnd(back: boolean): (ctx: CanvasRenderingContext2D) => void {
    return ctx => {
      ctx.beginPath();
      ctx.arc(0, 1, 2.9, 0, Math.PI * 2);
      this.ink(ctx, back ? this.skinShade : this.skin);
    };
  }

  private drawRunPose(ctx: CanvasRenderingContext2D): void {
    const phase = this.runTime;
    // The far side runs half a stride out of step with the near side.
    const leg = (at: number): [number, number] => {
      const thigh = -1.0 * Math.sin(at);
      return [thigh, thigh + 0.3 + 1.25 * Math.max(0, Math.cos(at))];
    };
    const arm = (at: number): [number, number] => {
      const upper = 0.95 * Math.sin(at);
      return [upper, upper - 1.35];
    };

    const [farThigh, farShin] = leg(phase + Math.PI);
    const [farUpper, farFore] = arm(phase);
    this.limb(ctx, 15, 25, farThigh, farShin, 5.6, 5.4, this.suitDark, this.bootEnd(true));
    this.limb(ctx, 14, 16.5, farUpper, farFore, 4.6, 4.4, this.suitDark, this.fistEnd(true));

    this.drawTorso(ctx);
    this.drawHead(ctx, 0);

    const [thigh, shin] = leg(phase);
    const [upper, fore] = arm(phase + Math.PI);
    this.limb(ctx, 17.5, 25, thigh, shin, 5.6, 5.8, this.suit, this.bootEnd(false));
    this.limb(ctx, 17.5, 16.5, upper, fore, 4.6, 4.8, this.suitLight, this.fistEnd(false));
  }

  private drawAirPose(ctx: CanvasRenderingContext2D): void {
    const rising = this.velocity.y < 0;
    // Knees up and a fist in the air going up; legs reaching for the ground
    // coming down. Which way the jump is going reads at a glance.
    if (rising) {
      this.limb(ctx, 15, 25, 0.5, 1.5, 5.6, 5.4, this.suitDark, this.bootEnd(true));
      this.limb(ctx, 14, 16.5, 1.0, -0.2, 4.6, 4.4, this.suitDark, this.fistEnd(true));
      this.drawTorso(ctx);
      this.drawHead(ctx, -1);
      this.limb(ctx, 17.5, 25, -1.3, 0.5, 5.6, 5.8, this.suit, this.bootEnd(false));
      this.limb(ctx, 17.5, 16.5, -2.3, -2.9, 4.6, 4.8, this.suitLight, this.fistEnd(false));
      return;
    }
    this.limb(ctx, 15, 25, 0.75, 1.05, 5.6, 5.4, this.suitDark, this.bootEnd(true));
    this.limb(ctx, 14, 16.5, 2.1, 2.5, 4.6, 4.4, this.suitDark, this.fistEnd(true));
    this.drawTorso(ctx);
    this.drawHead(ctx, 1);
    this.limb(ctx, 17.5, 25, -0.55, -0.2, 5.6, 5.8, this.suit, this.bootEnd(false));
    this.limb(ctx, 17.5, 16.5, -2.0, -2.5, 4.6, 4.8, this.suitLight, this.fistEnd(false));
  }

  private drawSlidePose(ctx: CanvasRenderingContext2D): void {
    // Low and long, feet first: back on the ground, one hand planted behind.
    // Nothing here stands above y = 14, so the head stays under a barrier.
    this.roundRect(ctx, 0, 24, 8, 5, 2.5, this.suitDark);
    ctx.beginPath();
    ctx.arc(1, 28.5, 2.8, 0, Math.PI * 2);
    this.ink(ctx, this.skinShade);

    // Far leg, bent up; near leg, straight out.
    this.limb(ctx, 22, 25, -1.0, -0.3, 5.2, 5.2, this.suitDark, this.bootEnd(true));
    this.roundRect(ctx, 6, 18, 19, 11, 5.5, this.suit);
    if (!this.outlining) {
      ctx.fillStyle = this.panel;
      this.roundRect(ctx, 13, 19.5, 8.5, 4.6, 2, this.panel);
      ctx.fillStyle = this.trim;
      ctx.fillRect(8.5, 25.4, 15.5, 1.8);
      this.rimLight(ctx, 6, 18, 19, 11);
    }
    this.limb(ctx, 23, 26.5, -1.5, -1.45, 5.4, 5.8, this.suit, this.bootEnd(false));

    // Head, tipped back along the slide.
    ctx.save();
    ctx.translate(9.5, 19.5);
    ctx.rotate(-0.5);
    ctx.translate(-17, -9);
    this.drawHead(ctx, 0);
    ctx.restore();
  }

  private drawTorso(ctx: CanvasRenderingContext2D): void {
    this.roundRect(ctx, 10, 14.5, 13, 12.5, 5, this.suit);
    if (this.outlining) return;

    // A white chest plate and one teal belt: the two marks that keep the
    // runner legible against a dark night skyline.
    this.roundRect(ctx, 14.2, 16.4, 8, 5.6, 2.2, this.panel);
    ctx.fillStyle = this.trim;
    ctx.fillRect(10, 22.6, 13, 1.9);
    ctx.fillStyle = this.suitDark;
    this.roundRect(ctx, 10, 24.5, 13, 2.5, 1.2, this.suitDark);
    this.rimLight(ctx, 10, 14.5, 13, 12.5);
  }

  /** The head: most of what says who this is, so it is most of the figure. */
  private drawHead(ctx: CanvasRenderingContext2D, tilt: number): void {
    const cx = 17;
    const cy = 8.4 + tilt * 0.5;

    // Helmet: a round shell.
    ctx.beginPath();
    ctx.arc(cx, cy, 8.6, 0, Math.PI * 2);
    this.ink(ctx, this.suit);
    if (this.outlining) return;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 8.6, 0, Math.PI * 2);
    ctx.clip();

    // Face, below the brim.
    ctx.fillStyle = this.skin;
    ctx.fillRect(cx - 4, cy + 0.6, 14, 9);
    ctx.fillStyle = this.skinShade;
    ctx.fillRect(cx - 4, cy + 6.6, 14, 3);
    // Two teal bands over the crown.
    ctx.fillStyle = this.trim;
    ctx.fillRect(cx - 9, cy - 5.6, 18, 1.9);
    ctx.fillRect(cx - 9, cy - 1.6, 18, 1.9);
    // The shell's shadowed back.
    ctx.fillStyle = this.suitDark;
    ctx.fillRect(cx - 9, cy + 0.3, 5.4, 9);
    // A light across the top.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.ellipse(cx - 1.5, cy - 7.2, 5, 1.6, -0.1, 0, Math.PI * 2);
    ctx.fill();
    // The stage's light along the front of the shell, as on the body.
    ctx.globalAlpha = weight.tall ? 0.9 : 0.5;
    ctx.strokeStyle = this.accent;
    ctx.lineWidth = weight.tall ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.arc(cx, cy, 7.9, -1.25, -0.08);
    ctx.stroke();
    ctx.restore();

    // Visor: the one dark shape, so the face always reads.
    ctx.fillStyle = this.visor;
    this.roundRect(ctx, cx - 0.6, cy + 0.6, 10.2, 4.6, 2.2, this.visor);
    ctx.fillStyle = this.trim;
    ctx.fillRect(cx + 5.2, cy + 1.7, 3, 1.1);
    // A set mouth.
    ctx.fillStyle = '#8E5A3C';
    ctx.fillRect(cx + 3.6, cy + 6.4, 3, 0.9);
  }

  /** A thin lit edge in the stage's accent, so the runner sits in the scene. */
  private rimLight(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    if (this.outlining) return;
    ctx.save();
    ctx.globalAlpha = weight.tall ? 0.9 : 0.5;
    ctx.strokeStyle = this.accent;
    ctx.lineWidth = weight.tall ? 2.1 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x + w - 0.4, y + 4);
    ctx.lineTo(x + w - 0.4, y + h - 4);
    ctx.stroke();
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
    this.ink(ctx, color);
  }

  // ------------------------------------------------------------ trimmings --

  /** Contact shadow: the cheapest possible read on how high the jump is. */
  private renderShadow(ctx: CanvasRenderingContext2D): void {
    const height = this.groundY - (this.position.y + this.size.y);
    const fade = Math.max(0, 1 - height / 170);
    if (fade <= 0.02) return;

    ctx.save();
    const heavy = weight.tall ? 1.18 : 1;
    ctx.globalAlpha = (weight.tall ? 0.44 : 0.3) * fade;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(
      this.position.x + this.size.x / 2,
      this.groundY - 2,
      18 * heavy * (0.55 + fade * 0.45),
      5 * heavy * (0.55 + fade * 0.45),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }

  /** The scarf: a ribbon that tapers to a forked tail, edged like the body. */
  private renderScarf(ctx: CanvasRenderingContext2D): void {
    const start = this.shoulder();
    const spine = [start, ...this.scarf];
    const widths = [7.5, 7.5, 6.8, 5.8, 4.6, 3.2];
    const upper: { x: number; y: number }[] = [];
    const lower: { x: number; y: number }[] = [];
    for (let i = 0; i < spine.length; i++) {
      const before = spine[Math.max(0, i - 1)];
      const after = spine[Math.min(spine.length - 1, i + 1)];
      const dx = after.x - before.x;
      const dy = after.y - before.y;
      const len = Math.hypot(dx, dy) || 1;
      const half = widths[i] / 2;
      upper.push({ x: spine[i].x - (dy / len) * half, y: spine[i].y + (dx / len) * half });
      lower.push({ x: spine[i].x + (dy / len) * half, y: spine[i].y - (dx / len) * half });
    }
    const tip = spine[spine.length - 1];
    const prev = spine[spine.length - 2];
    const notch = { x: tip.x + (prev.x - tip.x) * 0.55, y: tip.y + (prev.y - tip.y) * 0.55 };

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(upper[0].x, upper[0].y);
    for (const point of upper.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.lineTo(notch.x, notch.y);
    for (const point of lower.reverse()) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = weight.tall ? 4.2 : 2.6;
    ctx.stroke();
    ctx.fillStyle = '#E8443C';
    ctx.fill();
    // A darker fold down the middle of the ribbon.
    ctx.strokeStyle = '#B92F2A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(spine[1].x, spine[1].y);
    for (const point of spine.slice(2, 5)) ctx.lineTo(point.x, point.y);
    ctx.stroke();
    // The knot at the neck.
    ctx.fillStyle = '#E8443C';
    ctx.beginPath();
    ctx.arc(start.x + 1.5, start.y, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderAfterimages(ctx: CanvasRenderingContext2D): void {
    if (this.afterimages.length === 0) return;

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const img = this.afterimages[i];
      ctx.save();
      ctx.globalAlpha = img.alpha * 0.45;
      this.place(ctx, img.x, img.y, img.pose === 'slide', img.lean * 0.55, 1);
      // A flat silhouette rather than a full redraw: six ghosts of the whole
      // character every frame is not worth the cost.
      const ghost = 'rgba(249, 115, 22, 0.85)';
      if (img.pose === 'slide') this.roundRect(ctx, 6, 16, 22, 13, 6, ghost);
      else {
        this.roundRect(ctx, 10, 14, 13, 18, 6, ghost);
        ctx.beginPath();
        ctx.arc(17, 8.4, 8.6, 0, Math.PI * 2);
        ctx.fillStyle = ghost;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  getBounds(): Rectangle {
    // Sliding ducks the hitbox into the bottom half of the box.
    if (this.isSliding) {
      return new Rectangle(
        this.position.x + 2,
        this.position.y + this.size.y / 2,
        this.size.x - 4,
        this.size.y / 2
      );
    }
    // A hair narrower than the sprite: near-misses should feel like misses.
    return new Rectangle(
      this.position.x + 3,
      this.position.y + 2,
      this.size.x - 6,
      this.size.y - 2
    );
  }

  getIsGrounded(): boolean {
    return this.isGrounded;
  }

  getJumpsRemaining(): number {
    return this.jumpsRemaining;
  }

  getIsSliding(): boolean {
    return this.isSliding;
  }
}
