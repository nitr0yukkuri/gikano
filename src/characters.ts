import type profiles from '../shared/character-profiles.json'
import names from '../shared/character-names.json'
import type { ExtraMotionName, MotionVariants } from './avatar/gestures'

export type CharacterId = keyof typeof profiles

/** A 3D character (VRM) shown in place of the stage image, and its voice. */
export interface AvatarConfig {
  model: string
  motionsBase: string
  /** Her own motions on top of the shared set, in motionsBase. */
  extraMotions?: ExtraMotionName[]
  /** Which motions she plays in place of the shared ones (chosen at random). */
  variants?: MotionVariants
  /** Face material and Blender "Generated" coordinates of the mouth (see rc_mouth.py). */
  mouth?: {
    material: string
    boundsMin: [number, number, number]
    boundsSize: [number, number, number]
    center: [number, number, number]
    radiusX: number
    maxOpen: number
    depthWindow: number
    upper: number
  }
  /**
   * Fabric materials (port of the Blender FAB_* nodes): non-metal parts get at
   * least this roughness and weaker reflections, so clothes do not look glossy.
   */
  fabric?: { materials: string[]; minRoughness: number; reflection: number }
  /**
   * Clear coat (a glossy top layer) per material, matching the current Blender file.
   * The exported VRM may carry older, glossier values; materials not listed use `default`.
   */
  clearcoat?: { default: number; materials?: Record<string, number> }
  voice: boolean
}

export interface Character {
  id: CharacterId
  name: string
  description: string
  introduction: string
  topics: string[]
  quote: string
  greeting: string
  openingChoices: string[]
  stage?: { image: string; background: string }
  avatar?: AvatarConfig
  image: string
  accent: string
}

const characterDefinitions: { [K in CharacterId]: Omit<Character, 'name'> & { id: K } } = {
  rust: {
    id: 'rust',
    description: '厳格で警戒心が強い、実は優しい女の子。',
    introduction: '慎重で少し素直になれないけれど、大切なものはちゃんと守りたい。安全で速いコードのことなら、つい熱くなってしまう。',
    topics: ['所有権と借用', 'メモリ安全性', '高速なプログラム'],
    quote: 'あなたの所有権、私に移してくれる？',
    greeting: '……来たのね。よかったら、あなたの時間を少し借りてもいい？',
    openingChoices: [
      '今日は一緒にコードを書こう',
      'あなたの時間を借りてもいい？',
      '所有権って、恋愛に例えると？',
    ],
    image: '/characters/rust.png', accent: '#a6505b',
    stage: { image: '/characters/rust-cutout.png', background: '/scene/rust.webp' },
    avatar: {
      model: '/models/rust/rust.vrm',
      motionsBase: '/models/rust/motions/',
      mouth: {
        material: 'Material_tripo_part_4',
        boundsMin: [-0.5329408645629883, -0.2976531386375427, 0],
        boundsSize: [1.0658165216445923, 0.5952808260917664, 1.5499999523162842],
        center: [0.4994, 0.3740, 0.8519],
        radiusX: 0.0080,
        maxOpen: 0.0068,
        depthWindow: 0.035,
        upper: 0.30,
      },
      fabric: {
        materials: ['0', '4', '5', '8', '9', '10', '11', '12', '13', '14', '15'].map((part) => `Material_tripo_part_${part}`),
        minRoughness: 0.78,
        reflection: 0.45,
      },
      clearcoat: { default: 0, materials: { Material_tripo_part_4: 0.15, Material_tripo_part_3: 0.08, Material_tripo_part_7: 0.08 } },
      voice: true,
    },
  },
  javascript: {
    id: 'javascript',
    description: '自由奔放で気分屋、社交的な女の子。',
    introduction: '好奇心旺盛で、思い立ったらすぐ行動。Webの画面を動かしたり、新しいアイデアを形にしたりするのが好き。',
    topics: ['Webの操作', '非同期処理', 'インタラクション'],
    quote: '好きと大好きって、==なら同じでしょ？',
    greeting: 'やっほー！ 今日は何して遊ぶ？',

    openingChoices: [
      'JavaScriptで何ができるの？',
      'イベントってなに？',
      '今日も元気だね',
    ],
    image: '/characters/javascript.png', accent: '#b28a36',
    stage: { image: '/characters/javascript-cutout.png', background: '/scene/javascript.webp' },
    avatar: {
      model: '/models/javascript/javascript.vrm',
      motionsBase: '/models/javascript/motions/',
      // Restless and cheerful: a peace sign or a spin when happy, a hop when surprised, pointing when making a point.
      extraMotions: ['Peace', 'Hop', 'Spin', 'Point'],
      variants: {
        Happy: ['Peace', 'Spin', 'Happy'],
        Shy: ['Peace', 'Shy'],
        Surprised: ['Hop', 'Surprised'],
        Emphasize: ['Point', 'Emphasize'],
        Explain: ['Point', 'Explain'],
        Ask: ['Point', 'Ask'],
      },
      // Mouth line found in Blender: x -0.0005, depth -0.100, height 1.3305 (bounds ±0.4955 × ±0.202 × 1.55).
      mouth: {
        material: 'Material_js_body',
        boundsMin: [-0.49551862478256226, -0.20199942588806152, 0],
        boundsSize: [0.9910372495651245, 0.40399885177612305, 1.5499999523162842],
        center: [0.4995, 0.2525, 0.8584],
        radiusX: 0.0080,
        maxOpen: 0.0068,
        depthWindow: 0.05,
        upper: 0.30,
      },
      fabric: { materials: ['Material_js_body'], minRoughness: 0.55, reflection: 0.6 },
      // Voice: AivisHub "大日椛_T2モデル" through Aivis Cloud API (shared/voice-config.json).
      voice: true,
    },
  },
  c: {
    id: 'c',
    description: '寡黙で厳しく、無駄を嫌う実力者。',
    introduction: '口数は少ないけれど、基礎を大切にする頼れる先輩。仕組みをひとつずつ理解したい人には、とことん付き合ってくれる。',
    topics: ['ポインタ', 'メモリ管理', '低レイヤー'],
    quote: '私が教えたこと、勝手に解放しないで。',
    greeting: '……来たのね。少し話していく？',

    openingChoices: [
      'ポインタってなに？',
      'C言語の好きなところは？',
      '隣に座ってもいい？',
    ],
    image: '/characters/c.png', accent: '#455a78',
    stage: { image: '/characters/c-cutout.png', background: '/scene/c.webp' },
    avatar: {
      model: '/models/c/c.vrm',
      motionsBase: '/models/c/motions/',
      // Quiet and strict, but caring: arms crossed while thinking it over, a hand on the hip to make a point,
      // a small sigh instead of sulking, and looking away when praised.
      extraMotions: ['ArmsCrossed', 'Sigh', 'HandOnHip', 'LookAway'],
      variants: {
        Think: ['ArmsCrossed', 'Think'],
        Emphasize: ['HandOnHip', 'ArmsCrossed', 'Emphasize'],
        Explain: ['HandOnHip', 'Explain'],
        Pout: ['Sigh', 'Pout'],
        Sad: ['Sigh', 'Sad'],
        Shy: ['LookAway', 'Shy'],
        Happy: ['LookAway', 'Happy'],
      },
      // Mouth line found in Blender: x 0.000, depth -0.0846, height 1.3484 (bounds ±0.4669 × ±0.1587 × 1.55).
      mouth: {
        material: 'Material_c_body',
        boundsMin: [-0.466877281665802, -0.15874691307544708, 0],
        boundsSize: [0.933754563331604, 0.31749382615089417, 1.5500000715255737],
        center: [0.5, 0.2335, 0.8699],
        radiusX: 0.0080,
        maxOpen: 0.0062,
        depthWindow: 0.05,
        upper: 0.30,
      },
      fabric: { materials: ['Material_c_body'], minRoughness: 0.6, reflection: 0.55 },
      // Voice: AivisHub "鰻川叶恵_T3モデル" through Aivis Cloud API (shared/voice-config.json).
      voice: true,
    },
  },
  assembly: {
    id: 'assembly',
    description: '感情をまだ知らない、神秘的な隠しヒロイン。',
    introduction: '世界の仕組みを深く知る、無機質で不思議な少女。あなたとの会話を通して、まだ理解できない感情を探している。',
    topics: ['命令とレジスタ', 'メモリアドレス', 'コンピュータの仕組み'],
    quote: 'あなたの心は、どのアドレスに存在するの？',
    greeting: '……あなたの心は、どのアドレスに存在するの？',

    openingChoices: [
      'アセンブリってどんな言語？',
      'アドレスって何？',
      '君のことを知りたい',
    ],
    image: '/characters/assembly.png', accent: '#839d3c',
    stage: { image: '/characters/assembly-cutout.png', background: '/scene/assembly.webp' },
    avatar: {
      model: '/models/assembly/assembly.vrm',
      motionsBase: '/models/assembly/motions/',
      // Quiet and curious, still learning what feelings are: a hand on her chest to check a new feeling,
      // peeking into the person's face, freezing and rebooting when surprised, and watching closely.
      extraMotions: ['HandOnChest', 'PeekIn', 'FreezeReboot', 'Observe'],
      variants: {
        Happy: ['HandOnChest', 'Happy'],
        Shy: ['HandOnChest', 'Shy'],
        Ask: ['PeekIn', 'Ask'],
        Surprised: ['FreezeReboot', 'Surprised'],
        Think: ['Observe', 'Think'],
        Explain: ['Observe', 'Explain'],
      },
      // Mouth line found in Blender: x -0.001, depth -0.1185, height 1.3432 (bounds ±0.4941 × ±0.1902 × 1.55).
      mouth: {
        material: 'Material_assembly_body',
        boundsMin: [-0.49410703778266907, -0.1901562511920929, 0],
        boundsSize: [0.9882140755653381, 0.3803125023841858, 1.5500000715255737],
        center: [0.499, 0.1884, 0.8666],
        radiusX: 0.0080,
        maxOpen: 0.0062,
        depthWindow: 0.05,
        upper: 0.30,
      },
      fabric: { materials: ['Material_assembly_body'], minRoughness: 0.55, reflection: 0.6 },
      // Voice: AivisHub "リダ / Lida（感情表現モデル）" through Aivis Cloud API (shared/voice-config.json).
      voice: true,
    },
  },
}

export const characters: Character[] = Object.values(characterDefinitions).map((character) => ({ ...character, name: names[character.id] }))
