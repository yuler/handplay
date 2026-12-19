import type { FaceState } from '../vision/faceEngine';
import type { HandState } from '../vision/gestures';
import type { PoseState } from '../vision/poseEngine';

export type GameId =
  | 'face-id-pay'
  | 'gesture-rush'
  | 'air-slingshot'
  | 'finger-rune'
  | 'kitty-chase'
  | 'mouth-munch'
  | 'no-blink'
  | 'animal-face'
  | 'dual-hand'
  | 'bubble-pop'
  | 'fruit-slash'
  | 'palm-pong'
  | 'air-fishing'
  | 'jelly-pinch'
  | 'finger-firework'
  | 'finger-drum'
  | 'wipe-glass'
  | 'palm-torch'
  | 'coin-magnet'
  | 'mole-nod'
  | 'push-up';

export type SensorMode = 'none' | 'hand1' | 'hand2' | 'face' | 'pose';

export type CategoryId = 'face' | 'hand' | 'dual' | 'pose';

export interface SensorFrame {
  hand: HandState;
  hands: HandState[];
  face: FaceState;
  pose: PoseState;
  video: HTMLVideoElement;
}

export interface GameHud {
  score: number;
  scoreText?: string;
  timeLeft: number;
  timerText?: string;
  urgent?: boolean;
  combo: number;
}

export interface GameOverSummary {
  gameId: GameId;
  gameName: string;
  score: number;
  scoreDisplay?: string;
  unit: string;
  snapshotUrl?: string;
  snapshotFilename?: string;
  snapshotLabel?: string;
  stats: Array<{ label: string; value: string }>;
}

export interface GameController {
  readonly id: GameId;
  readonly name: string;
  readonly sensor: SensorMode;
  reset(): void;
  update(dt: number, w: number, h: number, frame: SensorFrame): void;
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, frame: SensorFrame): void;
  getHud(): GameHud;
  onTap?(x: number, y: number, w: number, h: number): void;
  dispose?(): void;
}
