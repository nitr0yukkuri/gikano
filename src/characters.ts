import type profiles from '../shared/character-profiles.json'
import names from '../shared/character-names.json'

export type CharacterId = keyof typeof profiles

export interface Character {
  id: CharacterId
  name: string
  category: string
  description: string
  introduction: string
  topics: string[]
  quote: string
  greeting: string
  openingChoices: string[]
  stage?: { image: string; background: string }
  image: string
  accent: string
}

const characterDefinitions: { [K in CharacterId]: Omit<Character, 'name'> & { id: K } } = {
  rust: {
    id: 'rust', category: 'SYSTEMS LANGUAGE',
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
    stage: { image: '/characters/rust-cutout.png', background: '/scene/study.png' },
  },
  javascript: {
    id: 'javascript', category: 'WEB LANGUAGE',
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
  },
  c: {
    id: 'c', category: 'SYSTEMS LANGUAGE',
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
  },
  assembly: {
    id: 'assembly', category: 'LOW-LEVEL LANGUAGE',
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
  },
}

export const characters: Character[] = Object.values(characterDefinitions).map((character) => ({ ...character, name: names[character.id] }))
