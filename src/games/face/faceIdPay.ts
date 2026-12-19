import { sfx } from '../../audio/sfx';
import type { FaceState } from '../../vision/faceEngine';
import { FxSystem } from '../particles';
import { CANDY } from '../theme';
import type { GameController, GameHud, GameOverSummary, SensorFrame } from '../types';
import {
  drawActionCue,
  drawFaceIdMask,
  drawFaceIdRing,
  drawScanPrompt,
  drawSuccessActions,
  drawTopItemCard,
  FACE_ID_GREEN,
  hitRect,
  LIVENESS_ACTIONS,
  SHOP_ITEMS,
  type LivenessAction,
  type LivenessKind,
  type Rect,
  type ShopItem,
} from './faceIdPayArt';

type Phase = 'align' | 'scan' | 'success';

const TURN_POOL: LivenessKind[] = ['turn-left', 'turn-right'];
const EXPR_POOL: LivenessKind[] = ['blink', 'nod', 'mouth', 'smile'];

function buildSteps(): LivenessAction[] {
  // Always include both left/right or one turn + blink/expression so it feels like real Face ID
  const kinds: LivenessKind[] = [];
  const shuffledTurns = [...TURN_POOL].sort(() => Math.random() - 0.5);
  const shuffledExpr = [...EXPR_POOL].sort(() => Math.random() - 0.5);

  // 3 or 4 kid-friendly actions: e.g. blink + turn-left + turn-right (+ smile/mouth/nod)
  kinds.push(shuffledExpr[0]);
  kinds.push(shuffledTurns[0]);
  kinds.push(shuffledTurns[1]);
  if (Math.random() < 0.6) kinds.push(shuffledExpr[1]);

  return kinds.map((k) => LIVENESS_ACTIONS[k]);
}

function speakZh(text: string) {
  if (sfx.muted || typeof window === 'undefined' || typeof window.speechSynthesis === 'undefined') return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = 1.05;
    u.pitch = 1.12;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore speech synthesis failures on restricted webviews
  }
}

function stopSpeech() {
  if (typeof window === 'undefined' || typeof window.speechSynthesis === 'undefined') return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export class FaceIdPayGame implements GameController {
  readonly id = 'face-id-pay';
  readonly name = 'Face ID 刷脸支付';
  readonly sensor = 'face' as const;

  private fx = new FxSystem();
  private phase: Phase = 'align';
  private itemIdx = 0;
  private steps: LivenessAction[] = [];
  private stepIdx = 0;
  private holdSec = 0;
  private alignSec = 0;
  private blinkArmed = true;
  private elapsed = 0;
  private displayProgress = 0;
  private successAnim = 0;

  private paidCount = 0;
  private totalSpent = 0;
  private boughtEmojis: string[] = [];

  private switchRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private nextRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private doneRect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(private onFinish: (summary: GameOverSummary) => void) {
    this.reset();
  }

  private get currentItem(): ShopItem {
    return SHOP_ITEMS[this.itemIdx % SHOP_ITEMS.length];
  }

  private get currentAction(): LivenessAction | null {
    return this.steps[this.stepIdx] ?? null;
  }

  reset() {
    this.fx.clear();
    this.paidCount = 0;
    this.totalSpent = 0;
    this.boughtEmojis = [];
    this.itemIdx = Math.floor(Math.random() * SHOP_ITEMS.length);
    this.startOrder(true);
  }

  dispose() {
    stopSpeech();
  }

  private startOrder(speakIntro: boolean) {
    this.phase = 'align';
    this.steps = buildSteps();
    this.stepIdx = 0;
    this.holdSec = 0;
    this.alignSec = 0;
    this.blinkArmed = true;
    this.displayProgress = 0;
    this.successAnim = 0;
    if (speakIntro) {
      speakZh(`准备刷脸买${this.currentItem.name}，把小脸放进圆圈里`);
    }
  }

  private enterScan() {
    this.phase = 'scan';
    this.holdSec = 0;
    this.blinkArmed = true;
    const act = this.currentAction;
    if (act) speakZh(act.speech);
  }

  private checkAction(face: FaceState, kind: LivenessKind): { matched: boolean; requiredSec: number } {
    switch (kind) {
      case 'turn-left':
        return { matched: face.yaw < -0.24, requiredSec: 0.22 };
      case 'turn-right':
        return { matched: face.yaw > 0.24, requiredSec: 0.22 };
      case 'blink': {
        const closed = face.blinkL > 0.42 || face.blinkR > 0.42;
        if (!closed) this.blinkArmed = true;
        return { matched: this.blinkArmed && closed, requiredSec: 0.04 };
      }
      case 'nod':
        return { matched: face.pitch > 0.3, requiredSec: 0.18 };
      case 'mouth':
        return { matched: face.jawOpen > 0.3, requiredSec: 0.22 };
      case 'smile':
        return { matched: face.smile > 0.42, requiredSec: 0.24 };
    }
  }

  update(dt: number, w: number, h: number, frame: SensorFrame) {
    this.elapsed += dt;
    this.fx.update(dt);

    const cx = w / 2;
    const cy = h * 0.46;

    if (this.phase === 'success') {
      this.successAnim = Math.min(1, this.successAnim + dt * 1.6);
      this.displayProgress += (1 - this.displayProgress) * Math.min(1, dt * 10);
      return;
    }

    const face = frame.face;
    if (!face.present) {
      this.holdSec = Math.max(0, this.holdSec - dt * 1.5);
      return;
    }

    if (this.phase === 'align') {
      this.alignSec += dt;
      if (this.alignSec >= 0.35) {
        this.enterScan();
      }
      return;
    }

    // Scanning current liveness step
    const act = this.currentAction;
    if (!act) return;

    const { matched, requiredSec } = this.checkAction(face, act.kind);
    if (matched) {
      this.holdSec += dt;
    } else {
      this.holdSec = Math.max(0, this.holdSec - dt * 2.2);
    }

    const stepFrac = Math.min(1, this.holdSec / requiredSec);
    const targetProgress = (this.stepIdx + stepFrac * 0.92) / Math.max(1, this.steps.length);
    this.displayProgress += (targetProgress - this.displayProgress) * Math.min(1, dt * 12);

    if (this.holdSec >= requiredSec) {
      this.stepIdx++;
      this.holdSec = 0;
      this.blinkArmed = false;

      if (this.stepIdx >= this.steps.length) {
        this.completePayment(cx, cy);
      } else {
        sfx.faceIdStep(this.stepIdx - 1);
        this.fx.popText(cx, cy - 110, '✓ 真棒！', FACE_ID_GREEN, 24);
        const nextAct = this.currentAction;
        if (nextAct) speakZh(nextAct.speech);
      }
    }
  }

  private completePayment(cx: number, cy: number) {
    this.phase = 'success';
    this.successAnim = 0;
    this.paidCount++;
    this.totalSpent += this.currentItem.price;
    this.boughtEmojis.push(this.currentItem.emoji);
    sfx.paySuccess();
    speakZh(`滴，支付成功！买到${this.currentItem.name}`);
    this.fx.burst(cx, cy, FACE_ID_GREEN, 22, 260);
    this.fx.burst(cx, cy, CANDY.sun, 14, 220);
  }

  onTap(x: number, y: number) {
    if (this.phase !== 'success' && hitRect(x, y, this.switchRect)) {
      sfx.click();
      this.itemIdx = (this.itemIdx + 1) % SHOP_ITEMS.length;
      this.startOrder(true);
      return;
    }

    if (this.phase === 'success') {
      if (hitRect(x, y, this.nextRect)) {
        sfx.tap();
        const prev = this.itemIdx;
        this.itemIdx = (prev + 1 + Math.floor(Math.random() * (SHOP_ITEMS.length - 1))) % SHOP_ITEMS.length;
        this.startOrder(true);
      } else if (hitRect(x, y, this.doneRect)) {
        sfx.finish();
        stopSpeech();
        const bag = this.boughtEmojis.slice(-6).join(' ') || this.currentItem.emoji;
        this.onFinish({
          gameId: this.id,
          gameName: this.name,
          score: this.paidCount,
          scoreDisplay: `${this.paidCount} 件`,
          unit: '件',
          stats: [
            { label: '成功刷脸', value: `${this.paidCount} 笔` },
            { label: '虚拟消费', value: `¥${this.totalSpent}` },
            { label: '战利品', value: bag },
          ],
        });
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, frame: SensorFrame) {
    const cx = w / 2;
    const cy = h * 0.46;
    const radius = Math.min(w * 0.34, h * 0.22, 148);
    const isSuccess = this.phase === 'success';

    drawFaceIdMask(ctx, w, h, cx, cy, radius, frame.face.present, isSuccess);

    const act = this.currentAction;
    const required = act?.kind === 'blink' ? 0.04 : 0.22;
    const stepHold = this.phase === 'scan' ? Math.min(1, this.holdSec / required) : 0;

    drawFaceIdRing(ctx, {
      cx,
      cy,
      radius,
      progress: this.displayProgress,
      guideAngle: this.phase === 'scan' && act ? act.guideAngle : null,
      stepHold,
      t: this.elapsed,
      success: isSuccess,
      successAnim: this.successAnim,
    });

    if (this.phase === 'scan' && act) {
      drawActionCue(ctx, cx, cy, radius, act, this.elapsed);
    }

    this.switchRect = drawTopItemCard(ctx, w, this.currentItem, !isSuccess);

    if (isSuccess) {
      const { nextBtn, doneBtn } = drawSuccessActions(ctx, w, h, this.currentItem);
      this.nextRect = nextBtn;
      this.doneRect = doneBtn;
    } else if (this.phase === 'align') {
      drawScanPrompt(
        ctx,
        w,
        h,
        '把小脸放进圆圈里 😊',
        'Face ID 正在识别你的小脸…',
        0,
        this.steps.length,
      );
    } else if (act) {
      drawScanPrompt(
        ctx,
        w,
        h,
        `${act.icon} ${act.label}`,
        `Face ID 活体验证 · 第 ${this.stepIdx + 1}/${this.steps.length} 步`,
        this.stepIdx,
        this.steps.length,
      );
    }

    this.fx.draw(ctx);
  }

  getHud(): GameHud {
    return {
      score: this.paidCount,
      scoreText: `🛒 ${this.paidCount} 件`,
      timeLeft: 99,
      timerText: `💰 ¥${this.totalSpent}`,
      urgent: false,
      combo: this.paidCount,
    };
  }
}
