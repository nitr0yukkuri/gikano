export type CharacterId = 'rust' | 'javascript' | 'c'

export type DemoChoice = { text: string; reply: string }

export type Character = {
  id: CharacterId
  name: string
  category: string
  description: string
  introduction: string
  topics: string[]
  quote: string
  greeting: string
  demoReply: string
  demoChoices: DemoChoice[]
  image: string
  accent: string
}

export const characters: Character[] = [
  {
    id: 'rust', name: 'Rust', category: 'SYSTEMS LANGUAGE',
    description: '厳格で警戒心が強い、実は優しい女の子。',
    introduction: '慎重で少し素直になれないけれど、大切なものはちゃんと守りたい。安全で速いコードのことなら、つい熱くなってしまう。',
    topics: ['所有権と借用', 'メモリ安全性', '高速なプログラム'],
    quote: 'あなたの所有権、私に移してくれる？',
    greeting: '……来たのね。べつに、待ってたわけじゃないけど。',
    demoReply: 'ごめんね。今はまだ、自由にお返事する準備中なの。',
    demoChoices: [
      { text: '会えてうれしい', reply: '……そう。私も、少しだけ。' },
      { text: '少し話せる？', reply: 'ええ。あなたの時間、少しだけ借りるわね。' },
      { text: 'その服、似合ってるね', reply: '……ありがとう。ちゃんと見てくれてたのね。' },
    ],
    image: '/characters/rust.png', accent: '#a6505b',
  },
  {
    id: 'javascript', name: 'JavaScript', category: 'WEB LANGUAGE',
    description: '自由奔放で気分屋、社交的な女の子。',
    introduction: '好奇心旺盛で、思い立ったらすぐ行動。Webの画面を動かしたり、新しいアイデアを形にしたりするのが好き。',
    topics: ['Webの操作', '非同期処理', 'インタラクション'],
    quote: '好きと大好きって、==なら同じでしょ？',
    greeting: 'やっほー！ 今日は何して遊ぶ？',
    demoReply: 'ごめんね！ 自由なお返事はもうちょっと待ってね。',
    demoChoices: [
      { text: '会えてうれしい！', reply: 'えへへ、わたしもうれしい！' },
      { text: '何して遊ぼうか？', reply: '一緒なら何でも楽しそう！' },
      { text: '今日も元気だね', reply: 'もちろん！ きみも元気にしちゃうよ。' },
    ],
    image: '/characters/javascript.png', accent: '#b28a36',
  },
  {
    id: 'c', name: 'C', category: 'SYSTEMS LANGUAGE',
    description: '寡黙で厳しく、無駄を嫌う実力者。',
    introduction: '口数は少ないけれど、基礎を大切にする頼れる先輩。仕組みをひとつずつ理解したい人には、とことん付き合ってくれる。',
    topics: ['ポインタ', 'メモリ管理', '低レイヤー'],
    quote: '私が教えたこと、勝手に解放しないで。',
    greeting: '……来たのね。少し話していく？',
    demoReply: 'ごめんなさい。会話の準備は、まだ途中なの。',
    demoChoices: [
      { text: 'うん、話したい', reply: '……分かった。少しだけね。' },
      { text: '今日もよろしく', reply: 'ええ。こちらこそ。' },
      { text: '隣に座ってもいい？', reply: '……好きにして。' },
    ],
    image: '/characters/c.png', accent: '#455a78',
  },
]
