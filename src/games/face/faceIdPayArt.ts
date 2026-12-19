import { EMOJI_FONT, font, INK } from '../theme';

export interface ShopItem {
  emoji: string;
  name: string;
  price: number;
}

export const SHOP_ITEMS: ShopItem[] = [
  { emoji: '🍦', name: '草莓冰淇淋', price: 8 },
  { emoji: '🦖', name: '霸王龙玩具', price: 28 },
  { emoji: '🍰', name: '奶油小蛋糕', price: 15 },
  { emoji: '🚀', name: '太空小飞船', price: 36 },
  { emoji: '🧸', name: '抱抱泰迪熊', price: 25 },
  { emoji: '🍩', name: '甜甜圈礼盒', price: 12 },
  { emoji: '🦄', name: '彩虹独角兽', price: 32 },
  { emoji: '🚂', name: '蒸汽小火车', price: 30 },
  { emoji: '🍓', name: '巨无霸草莓', price: 6 },
  { emoji: '🤖', name: '变形机器人', price: 38 },
  { emoji: '🎨', name: '魔法水彩笔', price: 18 },
  { emoji: '🎈', name: '星星大气球', price: 5 },
];

export type LivenessKind = 'turn-left' | 'turn-right' | 'blink' | 'nod' | 'mouth' | 'smile';

export interface LivenessAction {
  kind: LivenessKind;
  label: string;
  icon: string;
  speech: string;
  /** Center angle (radians, 0 = right, PI = left, -PI/2 = top, PI/2 = bottom) for Face ID ring guide */
  guideAngle: number | null;
}

export const LIVENESS_ACTIONS: Record<LivenessKind, LivenessAction> = {
  'turn-left': {
    kind: 'turn-left',
    label: '向左转转头',
    icon: '👈',
    speech: '请向左转转头',
    guideAngle: Math.PI,
  },
  'turn-right': {
    kind: 'turn-right',
    label: '向右转转头',
    icon: '👉',
    speech: '请向右转转头',
    guideAngle: 0,
  },
  blink: {
    kind: 'blink',
    label: '眨眨眼睛',
    icon: '👀',
    speech: '请眨眨眼睛',
    guideAngle: -Math.PI / 2,
  },
  nod: {
    kind: 'nod',
    label: '点点头',
    icon: '👇',
    speech: '请点点头',
    guideAngle: Math.PI / 2,
  },
  mouth: {
    kind: 'mouth',
    label: '张张大嘴巴',
    icon: '😮',
    speech: '请张开嘴巴',
    guideAngle: Math.PI / 2,
  },
  smile: {
    kind: 'smile',
    label: '开心笑一笑',
    icon: '😄',
    speech: '请笑一笑',
    guideAngle: null,
  },
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function hitRect(x: number, y: number, r: Rect): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export const FACE_ID_GREEN = '#34C759';
export const FACE_ID_MINT = '#5EF28A';

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Dark translucent focusing backdrop with a crisp circular camera window in the center. */
export function drawFaceIdMask(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  facePresent: boolean,
  success: boolean,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.arc(cx, cy, radius, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(10, 14, 24, 0.78)';
  ctx.fill('evenodd');

  // Subtle rim around the circular cutout
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = success
    ? 'rgba(52, 199, 89, 0.85)'
    : facePresent
      ? 'rgba(255, 255, 255, 0.42)'
      : 'rgba(255, 255, 255, 0.18)';
  ctx.stroke();

  // Soft scanning sweep inside circle while scanning
  if (facePresent && !success) {
    const grad = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius);
    grad.addColorStop(0, 'rgba(52, 199, 89, 0)');
    grad.addColorStop(1, 'rgba(52, 199, 89, 0.14)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export interface RingRenderOpts {
  cx: number;
  cy: number;
  radius: number;
  /** 0..1 overall completion across all steps */
  progress: number;
  /** Current action guide angle (or null for whole-ring pulse) */
  guideAngle: number | null;
  /** 0..1 hold progress on current action */
  stepHold: number;
  /** Seconds elapsed for animation */
  t: number;
  /** True during payment success animation */
  success: boolean;
  /** 0..1 animation progress for success checkmark */
  successAnim: number;
}

const TICK_COUNT = 60;

function angleDiff(a: number, b: number): number {
  let d = ((a - b + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/** Authentic iPhone Face ID 60-tick radial ring that lights up green as actions complete. */
export function drawFaceIdRing(ctx: CanvasRenderingContext2D, opts: RingRenderOpts) {
  const { cx, cy, radius, progress, guideAngle, stepHold, t, success, successAnim } = opts;
  const filledCount = success ? TICK_COUNT : Math.round(progress * TICK_COUNT);
  const innerR = radius + 8;

  ctx.save();
  ctx.lineCap = 'round';

  for (let i = 0; i < TICK_COUNT; i++) {
    // Start from top (-PI/2) clockwise
    const angle = -Math.PI / 2 + (i / TICK_COUNT) * Math.PI * 2;
    const isFilled = i < filledCount;
    const isGuide =
      !success &&
      !isFilled &&
      (guideAngle === null ? true : angleDiff(angle, guideAngle) < 0.72);

    const pulse = isGuide ? 0.5 + 0.5 * Math.sin(t * 7 - i * 0.25) : 0;
    const successBoost = success ? Math.sin(Math.min(1, successAnim * 1.4) * Math.PI) * 5 : 0;

    const len = isFilled
      ? 18 + successBoost
      : isGuide
        ? 12 + pulse * 4 + stepHold * 5
        : 11;

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x1 = cx + cos * innerR;
    const y1 = cy + sin * innerR;
    const x2 = cx + cos * (innerR + len);
    const y2 = cy + sin * (innerR + len);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = isFilled ? 3.6 : isGuide ? 3 : 2.5;

    if (isFilled) {
      ctx.strokeStyle = success ? FACE_ID_MINT : FACE_ID_GREEN;
      ctx.shadowColor = 'rgba(52, 199, 89, 0.55)';
      ctx.shadowBlur = success ? 12 : 6;
    } else if (isGuide) {
      ctx.strokeStyle = `rgba(94, 242, 138, ${0.32 + pulse * 0.45 + stepHold * 0.23})`;
      ctx.shadowBlur = 0;
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.shadowBlur = 0;
    }
    ctx.stroke();
  }

  // Animated green checkmark overlay in the center when payment succeeds
  if (success) {
    ctx.shadowBlur = 0;
    const scale = Math.min(1, successAnim * 2.4);
    const ease = 1 - Math.pow(1 - scale, 3);
    const badgeR = Math.min(54, radius * 0.42) * ease;

    ctx.beginPath();
    ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(52, 199, 89, 0.92)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    const checkP = Math.max(0, Math.min(1, (successAnim - 0.15) * 2.6));
    if (checkP > 0) {
      const p1x = cx - badgeR * 0.42;
      const p1y = cy + badgeR * 0.02;
      const p2x = cx - badgeR * 0.08;
      const p2y = cy + badgeR * 0.36;
      const p3x = cx + badgeR * 0.46;
      const p3y = cy - badgeR * 0.3;

      ctx.beginPath();
      ctx.moveTo(p1x, p1y);
      if (checkP <= 0.45) {
        const k = checkP / 0.45;
        ctx.lineTo(p1x + (p2x - p1x) * k, p1y + (p2y - p1y) * k);
      } else {
        const k = (checkP - 0.45) / 0.55;
        ctx.lineTo(p2x, p2y);
        ctx.lineTo(p2x + (p3x - p2x) * k, p2y + (p3y - p2y) * k);
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(5, badgeR * 0.16);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Big animated directional / expression hint floating next to the Face ID ring. */
export function drawActionCue(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  action: LivenessAction,
  t: number,
) {
  ctx.save();
  const bob = Math.sin(t * 7) * 7;
  let x = cx;
  let y = cy - radius - 42;
  if (action.kind === 'turn-left') {
    x = cx - radius - 42 + bob;
    y = cy;
  } else if (action.kind === 'turn-right') {
    x = cx + radius + 42 - bob;
    y = cy;
  } else if (action.kind === 'nod' || action.kind === 'mouth') {
    x = cx;
    y = cy + radius + 44 + Math.abs(bob) * 0.5;
  } else {
    y = cy - radius - 42 - Math.abs(bob) * 0.5;
  }

  ctx.font = `40px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(action.icon, x, y);
  ctx.restore();
}

/** Top item card showing what toy/snack the child is buying + "换一个" button. */
export function drawTopItemCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  item: ShopItem,
  canSwitch: boolean,
): Rect {
  const cardW = Math.min(340, w - 28);
  const cardH = 62;
  const x = (w - cardW) / 2;
  const y = 72;

  ctx.save();
  roundedRect(ctx, x, y, cardW, cardH, 20);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.font = `34px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.emoji, x + 34, y + cardH / 2 + 2);

  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = font(900, 18);
  ctx.fillText(item.name, x + 64, y + 23);

  ctx.fillStyle = '#129c72';
  ctx.font = font(800, 15);
  ctx.fillText(`¥ ${item.price}.00`, x + 64, y + 45);

  const btnW = 84;
  const btnH = 38;
  const btnRect: Rect = {
    x: x + cardW - btnW - 12,
    y: y + (cardH - btnH) / 2,
    w: btnW,
    h: btnH,
  };

  if (canSwitch) {
    roundedRect(ctx, btnRect.x, btnRect.y, btnRect.w, btnRect.h, 14);
    ctx.fillStyle = '#fff3d6';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.font = font(900, 14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔀 换一个', btnRect.x + btnRect.w / 2, btnRect.y + btnRect.h / 2 + 1);
  }
  ctx.restore();
  return btnRect;
}

/** Bottom prompt pill during scanning (action label + step dots). */
export function drawScanPrompt(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  headline: string,
  sub: string,
  stepIndex: number,
  totalSteps: number,
) {
  const pillW = Math.min(340, w - 32);
  const pillH = 88;
  const x = (w - pillW) / 2;
  const y = h - pillH - 28;

  ctx.save();
  roundedRect(ctx, x, y, pillW, pillH, 24);
  ctx.fillStyle = 'rgba(20, 26, 40, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(94, 242, 138, 0.55)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = font(900, 24);
  ctx.fillText(headline, w / 2, y + 30);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = font(700, 13);
  ctx.fillText(sub, w / 2, y + 54);

  // Step dots
  const gap = 16;
  const startX = w / 2 - ((totalSteps - 1) * gap) / 2;
  for (let i = 0; i < totalSteps; i++) {
    ctx.beginPath();
    ctx.arc(startX + i * gap, y + 74, i === stepIndex ? 5 : 4, 0, Math.PI * 2);
    ctx.fillStyle =
      i < stepIndex
        ? FACE_ID_GREEN
        : i === stepIndex
          ? '#ffffff'
          : 'rgba(255, 255, 255, 0.25)';
    ctx.fill();
  }
  ctx.restore();
}

/** Bottom payment success card with "再买一个" and "结账看战利品" buttons. */
export function drawSuccessActions(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  item: ShopItem,
): { nextBtn: Rect; doneBtn: Rect } {
  const cardW = Math.min(350, w - 28);
  const cardH = 128;
  const x = (w - cardW) / 2;
  const y = h - cardH - 24;

  ctx.save();
  roundedRect(ctx, x, y, cardW, cardH, 26);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#129c72';
  ctx.font = font(900, 22);
  ctx.fillText(`✅ 支付成功！已买到 ${item.emoji}`, w / 2, y + 30);

  const btnGap = 10;
  const pad = 14;
  const btnH = 52;
  const btnY = y + cardH - btnH - 14;
  const nextW = (cardW - pad * 2 - btnGap) * 0.56;
  const doneW = (cardW - pad * 2 - btnGap) * 0.44;

  const nextBtn: Rect = { x: x + pad, y: btnY, w: nextW, h: btnH };
  const doneBtn: Rect = { x: x + pad + nextW + btnGap, y: btnY, w: doneW, h: btnH };

  // Next item button (Apple green)
  roundedRect(ctx, nextBtn.x, nextBtn.y, nextBtn.w, nextBtn.h, 18);
  ctx.fillStyle = FACE_ID_GREEN;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = font(900, 18);
  ctx.fillText('🛒 再买一个', nextBtn.x + nextBtn.w / 2, nextBtn.y + nextBtn.h / 2 + 1);

  // Checkout summary button
  roundedRect(ctx, doneBtn.x, doneBtn.y, doneBtn.w, doneBtn.h, 18);
  ctx.fillStyle = '#fff3d6';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = font(900, 16);
  ctx.fillText('🏆 去结账', doneBtn.x + doneBtn.w / 2, doneBtn.y + doneBtn.h / 2 + 1);

  ctx.restore();
  return { nextBtn, doneBtn };
}
