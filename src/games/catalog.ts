import type { CategoryId, GameController, GameId, GameOverSummary, SensorMode } from './types';

export type GameCtor = new (onFinish: (summary: GameOverSummary) => void) => GameController;

export interface CategoryMeta {
  id: CategoryId;
  title: string;
  icon: string;
  desc: string;
  badge?: string;
  theme: string;
  modelNote: string;
}

export interface GameMeta {
  id: GameId;
  category: CategoryId;
  title: string;
  icon: string;
  desc: string;
  /** Concise one-line gameplay tip shown at the start of each round */
  tip: string;
  /** Short step-by-step bullets shown in the ❓ help card and direct-play ready card */
  howTo: string[];
  /** CSS theme class shared by lobby card and ready card */
  theme: string;
  sensor: SensorMode;
  sensorTag: string;
  tags: string[];
  load: () => Promise<GameCtor>;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'face',
    title: '人脸识别专区',
    icon: '🪪',
    desc: 'Face ID 刷脸支付、萌宠变脸、大嘴吞星、别眨眼和转头打地鼠，完全解放双手～',
    badge: '✨ 含新玩法',
    theme: 'faceid',
    modelNote: '😜 仅需脸部识别模型',
  },
  {
    id: 'hand',
    title: '单手隔空玩',
    icon: '✋',
    desc: '逗小猫、闪电结印、空气弹弓、切水果、画符烟花等 13 款单手体感小游戏！',
    theme: 'kitty',
    modelNote: '✋ 仅需小手识别模型',
  },
  {
    id: 'dual',
    title: '双手亲子同屏',
    icon: '🙌',
    desc: '彩虹泡泡乐团、左右手快闪，手机立在桌上就能双手齐上或亲子一起玩～',
    theme: 'bubble',
    modelNote: '🙌 仅需双手识别模型',
  },
  {
    id: 'pose',
    title: '全身体感挑战',
    icon: '💪',
    desc: '手机立在地上或身前，AI 识别全身动作帮你精准计数！',
    theme: 'push',
    modelNote: '💪 仅需身体识别模型',
  },
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<
  CategoryId,
  CategoryMeta
>;

export function isCategoryId(id: string): id is CategoryId {
  return Object.prototype.hasOwnProperty.call(CATEGORY_MAP, id);
}

export const GAMES: GameMeta[] = [
  // ---- 人脸识别专区 (face) ----
  {
    id: 'face-id-pay',
    category: 'face',
    title: 'Face ID 刷脸支付',
    icon: '🪪',
    desc: '像大人买东西一样刷脸付钱！照着 Face ID 绿环眨眨眼、左晃晃、右晃晃，滴一声买走冰淇淋和恐龙玩具～',
    tip: '把小脸放进圆圈里，跟着语音和箭头眨眨眼、转转头完成刷脸支付',
    howTo: [
      '🪪 把小脸对准中央圆形 Face ID 取景框，绿环会自动点亮',
      '👀 跟着语音和屏幕提示做动作：向左转头、向右转头、眨眨眼、点点头、张张嘴或笑一笑',
      '🛒 绿色对勾亮起即「支付成功」，可点顶部「换一个」挑宝贝，随时「结账」看战利品',
    ],
    theme: 'faceid',
    sensor: 'face',
    sensorTag: '🪪 Face ID',
    tags: ['🔊 语音引导', '🛒 无限畅玩'],
    load: () => import('./face/faceIdPay').then((m) => m.FaceIdPayGame),
  },
  {
    id: 'animal-face',
    category: 'face',
    title: '萌宠变脸秀',
    icon: '🎭',
    desc: '学小狮子张大嘴、小河豚鼓腮、小狗歪头！脸上实时戴萌宠贴纸还能留念拍照～',
    tip: '跟着上方卡片做张嘴、鼓腮、微笑或歪头表情，变身萌宠拍照',
    howTo: [
      '😊 把脸对准前置镜头，看上方卡片的动作提示',
      '🦁 做出对应表情并保持一小会儿，脸上会戴上萌宠贴纸',
      '📸 变身成功自动拍纪念照，卡住可点「换一只」',
    ],
    theme: 'animal',
    sensor: 'face',
    sensorTag: '😜 纯脸部',
    tags: ['⏱ 45 秒', '📸 变身纪念照'],
    load: () => import('./face/animalFace').then((m) => m.AnimalFaceGame),
  },
  {
    id: 'mouth-munch',
    category: 'face',
    title: '大嘴吞星',
    icon: '😮',
    desc: '歪头移动、张大嘴吸星星水果、眨眼放双眼激光碎冰块、鼓腮开护盾！',
    tip: '歪头移动，张大嘴吸星星水果，眨眼射激光，鼓腮开护盾',
    howTo: [
      '🙂 左右歪头控制下方小河豚左右移动',
      '😮 张大嘴开启漩涡吸 ⭐ 水果（小心别吸到 💣）',
      '👁️ 双眼眨眼射激光碎 🧊👾，🐡 鼓腮开护盾弹开炸弹',
    ],
    theme: 'munch',
    sensor: 'face',
    sensorTag: '😜 纯脸部',
    tags: ['⏱ 50 秒', '👁️ 眨眼激光'],
    load: () => import('./face/mouthMunch').then((m) => m.MouthMunchGame),
  },
  {
    id: 'no-blink',
    category: 'face',
    title: '别眨眼 / 憋笑',
    icon: '👁️',
    desc: '飞虫袭眼 + 冷笑话轰炸！局内一键切换双模式，破功瞬间自动抓拍留念！',
    tip: '顶部可切换「别眨眼 / 憋笑」，顶住干扰坚持越久越好',
    howTo: [
      '👀 把脸对准镜头，倒计时结束后立刻开始挑战',
      '🔀 点击顶部标签可随时切换「别眨眼」或「憋笑」模式',
      '📸 顶住飞虫和冷笑话，一旦破功会自动抓拍留念',
    ],
    theme: 'noblink',
    sensor: 'face',
    sensorTag: '😜 纯脸部',
    tags: ['📸 破功抓拍', '😂 憋笑挑战'],
    load: () => import('./face/noBlink').then((m) => m.NoBlinkGame),
  },
  {
    id: 'mole-nod',
    category: 'face',
    title: '转头打地鼠',
    icon: '🐹',
    desc: '左右转头选一列地鼠，点头敲下去。打中冒星星。',
    tip: '左右转头选左/中/右一列地鼠，干脆低头点一下 ⬇ 敲下去',
    howTo: [
      '🙂 把脸正对摄像头，左右转头移动瞄准圈到地鼠所在列',
      '⬇️ 瞄准后干脆地低头点一下，即可敲打地鼠',
      '🐹 抬头复位后可继续下一次转头点头连击',
    ],
    theme: 'mole',
    sensor: 'face',
    sensorTag: '😜 纯脸部',
    tags: ['⏱ 45 秒', '🙂 转头点头'],
    load: () => import('./face/moleNod').then((m) => m.MoleNodGame),
  },

  // ---- 单手隔空玩 (hand) ----
  {
    id: 'kitty-chase',
    category: 'hand',
    title: '小花猫逗猫乐',
    icon: '🐱',
    desc: '挥手变出羽毛逗猫棒，逗三花小花猫抓鱼扑蝴蝶！摸摸猫头还能双倍得分～',
    tip: '挥手带小花猫抓鱼扑蝴蝶，抬手跳水洼，张手摸猫头双倍得分',
    howTo: [
      '☝️ 挥动手指变出逗猫棒，小花猫会跟着跑',
      '⬆️ 抬高手腕让小花猫跳起，扑蝴蝶并躲开水洼 💦',
      '🖐️ 张开手掌停在猫头上「摸摸头」，触发 2 倍得分',
    ],
    theme: 'kitty',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 50 秒', '🐱 摸头双倍'],
    load: () => import('./hand/kittyChase').then((m) => m.KittyChaseGame),
  },
  {
    id: 'gesture-rush',
    category: 'hand',
    title: '闪电结印',
    icon: '✌️',
    desc: '看图比手势，越快分越高！连对 5 次狂热翻倍，还有手指算术题～',
    tip: '照着中间卡片比出相同手势，连对 5 次进入双倍狂热',
    howTo: [
      '✋ 举起一只手，照着屏幕中间卡片比出对应手势',
      '🧮 遇到算术题时，比出答案对应的手指数',
      '🔥 越快分越高，连对 5 次开启 ×2 狂热翻倍',
    ],
    theme: 'rush',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '✊☝️✌️🖐️👍👌'],
    load: () => import('./hand/gestureRush').then((m) => m.GestureRushGame),
  },
  {
    id: 'air-slingshot',
    category: 'hand',
    title: '空气弹弓',
    icon: '🤏',
    desc: '捏住拇指和食指往回拉，松手发射！打靶子和 ⭐，别碰 💣',
    tip: '拇指和食指捏合往回拉瞄准，松手发射打靶子，避开 💣',
    howTo: [
      '🤏 拇指与食指捏合，拉住底部弹弓并往回拖',
      '🎯 沿着虚线抛物线瞄准，松开手指立刻发射',
      '⭐ 打中靶子和金星加分，别打到 💣 炸弹',
    ],
    theme: 'sling',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 60 秒', '🤏 捏合拉弓'],
    load: () => import('./hand/airSlingshot').then((m) => m.AirSlingshotGame),
  },
  {
    id: 'finger-rune',
    category: 'hand',
    title: '一指画符',
    icon: '☝️',
    desc: '食指当魔法棒！隔空画出 — | ○ ∧ ∨ 符咒，闪电连锁秒杀同符号妖怪～',
    tip: '食指隔空画妖怪头上的符号，画完停一下或握拳释放闪电',
    howTo: [
      '☝️ 伸出食指当魔法棒，画出妖怪头顶的符号（— | ○ ∧ ∨）',
      '⚡ 画完停顿 0.2 秒或握拳 ✊ 自动施法',
      '💥 同一符号的全屏妖怪会被闪电一网打尽',
    ],
    theme: 'rune',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 50 秒', '⚡ 连锁施法'],
    load: () => import('./hand/fingerRune').then((m) => m.FingerRuneGame),
  },
  {
    id: 'fruit-slash',
    category: 'hand',
    title: '果汁快刀',
    icon: '🍉',
    desc: '食指划开飞来的水果，果汁跟着刀路溅开。连切加分，别切到炸弹。',
    tip: '快速挥动食指划开飞来的水果，连切加分，别切 💣 炸弹',
    howTo: [
      '☝️ 伸出食指当水果刀，在屏幕上快速划过飞来的水果',
      '🍉 连续切中水果可累积连切加分',
      '💣 千万别划到炸弹，否则会扣分并断连击',
    ],
    theme: 'slash',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '🔪 划切'],
    load: () => import('./hand/fruitSlash').then((m) => m.FruitSlashGame),
  },
  {
    id: 'palm-pong',
    category: 'hand',
    title: '掌心弹球',
    icon: '🏓',
    desc: '掌心是弹板，把落下的球弹回去砸砖。球会压扁、弹起、碎开。',
    tip: '伸出手掌用绿圈接住下落小球，弹回去砸碎顶部砖块',
    howTo: [
      '🖐️ 把手掌放到镜头前，掌心的绿圈就是你的弹板',
      '🏓 移动手掌接住下落的小球并向上弹起',
      '🧱 让小球撞碎顶部的彩色砖块拿高分',
    ],
    theme: 'pong',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '🏓 掌心弹'],
    load: () => import('./hand/palmPong').then((m) => m.PalmPongGame),
  },
  {
    id: 'air-fishing',
    category: 'hand',
    title: '隔空钓鱼',
    icon: '🎣',
    desc: '捏住鱼开始拔河，一直捏着拉进桶里。中途松手，鱼就跑了。',
    tip: '拇指+食指靠近小鱼捏住不松手，一直捏着拉进下方水桶',
    howTo: [
      '🤏 靠近游动的小鱼，捏合拇指和食指让鱼上钩',
      '🎣 保持捏合不要松手，小鱼就会自动拉向下方水桶 🪣',
      '⚠️ 中途松开手指，小鱼会立刻跑掉',
    ],
    theme: 'fish',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '🤏 捏住拉线'],
    load: () => import('./hand/airFishing').then((m) => m.AirFishingGame),
  },
  {
    id: 'jelly-pinch',
    category: 'hand',
    title: '捏捏果冻',
    icon: '🍮',
    desc: '轻轻捏住果冻，拖进同色桶。捏太用力会挤爆。',
    tip: '轻轻捏住中间果冻拖进下方同色桶松手，别捏太紧会挤爆',
    howTo: [
      '🤏 拇指与食指轻轻捏合抓住中间果冻',
      '🍓 拖到下方对应的草莓或蓝莓同色桶里再松手得分',
      '⚠️ 别把两根手指捏得太死，太用力会把果冻挤爆',
    ],
    theme: 'jelly',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '🤏 力道'],
    load: () => import('./hand/jellyPinch').then((m) => m.JellyPinchGame),
  },
  {
    id: 'finger-firework',
    category: 'hand',
    title: '指尖烟花',
    icon: '🎇',
    desc: '食指在空中画一条线，停住就炸成烟花，点亮天上的灯笼。',
    tip: '用食指画一条穿过 🏮 灯笼的线，指尖停住 0.2 秒炸成烟花',
    howTo: [
      '☝️ 伸出食指在空中画线，让轨迹穿过天上的 🏮 灯笼',
      '⏸️ 画完后指尖原地停住约 0.2 秒，轨迹会炸成烟花',
      '✨ 被轨迹穿过的灯笼会全部点亮得分',
    ],
    theme: 'spark',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '✨ 画线引爆'],
    load: () => import('./hand/fingerFirework').then((m) => m.FingerFireworkGame),
  },
  {
    id: 'finger-drum',
    category: 'hand',
    title: '食指敲鼓',
    icon: '🥁',
    desc: '食指快速点向鼓面，敲中就发光出声。连敲越响。',
    tip: '把食指举到鼓面上方，快速向下点敲鼓面就能发光出声',
    howTo: [
      '☝️ 把食指放到下方三面鼓的上方位置',
      '👇 像真的打鼓一样，食指快速向下点敲鼓面',
      '🥁 敲中发光响起音符，连敲越顺手分越高',
    ],
    theme: 'drum',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '👇 下点'],
    load: () => import('./hand/fingerDrum').then((m) => m.FingerDrumGame),
  },
  {
    id: 'wipe-glass',
    category: 'hand',
    title: '擦玻璃',
    icon: '🧽',
    desc: '镜头前蒙着一层雾，食指抹过的地方才会露出来。',
    tip: '伸出食指在屏幕上涂抹擦开雾气，整面擦亮有额外加分',
    howTo: [
      '☝️ 伸出食指对着镜头前有雾的区域来回涂抹',
      '🧽 抹过的地方会露出清晰的摄像头画面与隐藏贴纸',
      '✨ 把整面玻璃全部擦亮可拿 +40 额外大奖',
    ],
    theme: 'wipe',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '🧽 涂抹'],
    load: () => import('./hand/wipeGlass').then((m) => m.WipeGlassGame),
  },
  {
    id: 'palm-torch',
    category: 'hand',
    title: '掌心手电',
    icon: '🔦',
    desc: '张开手掌照亮黑屋子，光停在小动物身上一会儿，就能把它找出来。',
    tip: '张开五指打开掌心手电，照住暗处小动物停一下就找到啦',
    howTo: [
      '🖐️ 五指张开面对镜头，掌心会亮起温暖的手电光',
      '🔦 移动手掌照亮藏在暗处的小动物',
      '🌟 光束在小动物身上停留一小会儿就能找出来得分',
    ],
    theme: 'torch',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '🖐️ 掌心光'],
    load: () => import('./hand/palmTorch').then((m) => m.PalmTorchGame),
  },
  {
    id: 'coin-magnet',
    category: 'hand',
    title: '金币磁铁',
    icon: '🪙',
    desc: '张开手掌把金币吸过来，握拳倒进罐子。',
    tip: '张开五指靠近金币吸住，移到下方 🏺 罐子旁握拳 ✊ 倒入',
    howTo: [
      '🖐️ 张开五指靠近金币，手掌像磁铁一样把金币吸住',
      '👉 带着吸住的金币移到屏幕下方 🏺 罐子附近',
      '✊ 在罐子旁握紧拳头，把金币全部倒进罐子得分',
    ],
    theme: 'coin',
    sensor: 'hand1',
    sensorTag: '✋ 单手',
    tags: ['⏱ 45 秒', '✊ 张手握拳'],
    load: () => import('./hand/coinMagnet').then((m) => m.CoinMagnetGame),
  },

  // ---- 双手亲子同屏 (dual) ----
  {
    id: 'bubble-pop',
    category: 'dual',
    title: '彩虹泡泡乐团',
    icon: '🫧',
    desc: '伸手戳爆彩虹泡泡弹音乐，双手齐拍黄金大泡泡！单手双手或亲子同屏都能玩～',
    tip: '伸手戳爆彩虹泡泡奏乐，双手齐拍黄金大泡泡，挥手扇走乌云',
    howTo: [
      '🫧 单手、双手或亲子同屏，伸手戳破飘起的彩虹泡泡',
      '🙌 遇到黄金大泡泡 👑，用双手一起拍爆得高分',
      '💨 遇到小乌云 ⛈️，张手快速挥动把它扇飞',
    ],
    theme: 'bubble',
    sensor: 'hand2',
    sensorTag: '🙌 双手 / 亲子',
    tags: ['⏱ 50 秒', '🎵 音乐泡泡'],
    load: () => import('./dual/bubblePop').then((m) => m.BubblePopGame),
  },
  {
    id: 'dual-hand',
    category: 'dual',
    title: '左右手快闪',
    icon: '🙌',
    desc: '手机靠在桌上，同时举起左右手比出不同手势，还有突发「左右互换」！',
    tip: '手机立在桌上，左手右手同时比出左右两侧对应手势',
    howTo: [
      '📱 把手机靠在桌上，双手同时举到镜头前左右两侧',
      '🙌 左手比左侧卡片手势，右手比右侧卡片手势',
      '🔀 注意突发「左右互换」，两手都对立刻得分',
    ],
    theme: 'dual',
    sensor: 'hand2',
    sensorTag: '🙌 双手支架',
    tags: ['⏱ 45 秒', '🔀 左右互换'],
    load: () => import('./dual/dualHand').then((m) => m.DualHandGame),
  },

  // ---- 全身体感挑战 (pose) ----
  {
    id: 'push-up',
    category: 'pose',
    title: '俯卧撑计数',
    icon: '💪',
    desc: '手机立在身前或身体侧面。手臂伸直，下去再撑起来，才算一次。',
    tip: '手臂先伸直停一下，下去再撑起来才算一次，半程不算',
    howTo: [
      '📱 把手机立在身前或身体侧面，让肩膀和双手都进画面',
      '💪 手臂先伸直停稳，然后下去，手撑住再撑起来',
      '✅ 只有完整撑起才计一次，半程会提示但不加分',
    ],
    theme: 'push',
    sensor: 'pose',
    sensorTag: '💪 全身',
    tags: ['⏱ 45 秒', '✅ 完整才算'],
    load: () => import('./pose/pushup').then((m) => m.PushupGame),
  },
];

export const GAME_MAP = Object.fromEntries(GAMES.map((g) => [g.id, g])) as Record<GameId, GameMeta>;

export function gamesByCategory(category: CategoryId): GameMeta[] {
  return GAMES.filter((g) => g.category === category);
}

export function isGameId(id: string): id is GameId {
  return Object.prototype.hasOwnProperty.call(GAME_MAP, id);
}
