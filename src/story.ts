import type { CharacterId } from './characters'

export type Story = number[]
type Episode = {
  title: string
  place: string
  required: number
  reward: number
  intro: string
  line: string
  quiz?: { code: string; question: string; options: string[]; correct: number; hint: string; solved: string }
  choices: [string, string]
  answers: [string, string]
  promise: string
  reminder?: string
}

export const episodes: Episode[] = [
  {
    title: '所有権のはじまり', place: '夕暮れの教室', required: 0, reward: 5,
    intro: '机の下に、赤い押し花のしおりが落ちていた。拾い上げた瞬間、背後で椅子が鳴った。',
    line: 'それ、私の……いえ、あなたに渡すつもりだったの。図書室で、いつもページの角を折ってるでしょう。',
    choices: ['ありがとう。今日から使うよ', '……ずっと見てたの？'],
    answers: ['じゃあ、もうあなたのものね。裏は……まだ見ないで。', 'たまたまよ。毎週水曜日に窓際の席が見えるだけ。……今の、忘れて。'],
    promise: '次の放課後、パソコン室に来て。しおりの裏に入れる言葉、一緒に考えたいの。',
    reminder: '来てくれたのね。しおり、持ってる？　パソコン室で続きを考えましょう。',
  },
  {
    title: 'あなたの時間を借りたい', place: '雨のパソコン室', required: 40, reward: 10,
    intro: '雨の音に混じって、キーボードの音が止まる。画面には短いプログラムと、ひとつのエラー。',
    line: 'しおりに印刷する文字を二人分用意したかったの。元の文字も残したいのに、最後の行で怒られちゃった。',
    quiz: {
      code: 'let s1 = String::from("また明日");\nlet s2 = s1;\nprintln!("{s1}");',
      question: '2行目をどう直すと、独立した文字列が2つできる？',
      options: ['let mut s2 = s1;', 'let s2 = s1.clone();', 'let s2 = &s1;'], correct: 1,
      hint: '代入だけだと所有権が移るの。参照だと同じ文字列を借りるだけ。今回は中身を複製してみて。',
      solved: 'そう、clone で別々の文字列にできたわ。……「また明日」って打つだけで、こんなに緊張するものなのね。',
    },
    choices: ['明日も会えるの、楽しみだよ', 'しおり、もう一枚作ろうか'],
    answers: ['よかった。私だけが明日のことを考えてるのかと思った。', 'おそろいにするの？　……じゃあ、同じ花を探さなくちゃ。'],
    promise: '温室に、同じ色の花が咲いてるの。次はそこで待ってる。',
    reminder: '温室の鍵、借りてきたわ。あの赤い花、一緒に見に行かない？',
  },
  {
    title: '可変な気持ち', place: '校舎裏の温室', required: 50, reward: 10,
    intro: '朝の温室。赤いリボンを結んだ鉢に、小さなつぼみがふたつ並んでいる。',
    line: '咲いてた花は昨日のうちに散っちゃった。予定を変えるのは苦手なのに……あなたとなら、それも少し楽しい。',
    quiz: {
      code: 'let day = "今日";\nday = "花が咲いた日";',
      question: 'この予定をあとから変更できるようにするには？',
      options: ['let mut day = "今日";', 'let day = "今日".clone();'], correct: 0,
      hint: 'Rust の変数は初めは再代入できないの。名前の前に mut を付けてみて。',
      solved: 'これで予定を変えられるわね。……私も、あなたと出会ってから少しずつ変わってる。',
    },
    choices: ['花が咲くまで一緒に通おう', '今日はリボンをしおりにしよう'],
    answers: ['毎朝？　……じゃあ、早起きの理由ができたわ。', 'その発想はなかったわ。ほら、端を持って。半分ずつにしましょう。'],
    promise: '今度の休み、駅前の古書店に行かない？　新しいしおりを挟む本、選びたいの。',
    reminder: '今日はちょっと、おしゃれしていくね。……古書店に行く約束、覚えてる？',
  },
  {
    title: 'ライフタイム', place: '駅前の古書店', required: 60, reward: 10,
    intro: '棚の向こうから、いつもと違う柔らかな色の袖がのぞく。Rustが開いた本には、赤いしおりが挟まっていた。',
    line: '借りた本は、返す日が決まってるでしょう。私があなたから借りてる時間にも、いつか期限が来るのかしら。',
    choices: ['一冊ずつ交換して、また会おう', '今日はデートって呼んでもいい？'],
    answers: ['返すたびに、次の本を渡すのね。……一生読み終わらないくらい選んじゃうかも。', '……うん。実は、この服を選ぶときから、そう思ってた。'],
    promise: '次は駅の踏切で。あなたにだけ、渡したいものがあるの。',
    reminder: '渡したいもの、ちゃんと持ってきたわ。駅の踏切で待ってるね。',
  },
  {
    title: 'もう手放したくない', place: '帰り道の踏切', required: 70, reward: 10,
    intro: '警報が鳴り、電車が通り過ぎる。向こう側にいたRustが、封筒を両手で握ったまま立っている。',
    line: 'さっき、誰かと楽しそうに話してたでしょう。声をかけられなくて、電車を二本も見送っちゃった。……ちょっとだけ、妬いたの。',
    choices: ['待っててくれてありがとう', '今度は一緒に帰ろうって誘って'],
    answers: ['言ったら、困らせると思ってた。ちゃんと聞いてくれるのね。', 'じゃあ、今言うわ。……一緒に帰りたい。今日は、少しだけ遠回りして。'],
    promise: 'この手紙、桜並木で開いて。……私も、そこで待ってるから。',
    reminder: 'あの手紙、まだ開けてない？　……桜並木まで、一緒に歩きたいの。',
  },
  {
    title: '私の所有権、受け取って', place: '夜桜の並木道', required: 80, reward: 20,
    intro: '封筒の中には、あの日と同じ赤いしおり。裏には「また明日」の四文字と、小さな追伸があった。',
    line: '「また明日」って、ずっとあなたに言いたかった。時間を借りる口実は、もういらない。……好きです。私と、付き合ってくれますか？',
    choices: ['好きだよ。これからも一緒にいよう', '大切な友達でいたい'],
    answers: ['……よかった。何度も練習したのに、次の言葉、全部忘れちゃった。手、つないでもいい？', 'ちゃんと答えてくれて、ありがとう。……少しだけ泣いたら、また隣で本を読ませてね。'],
    promise: '',
  },
]

export function readStory(raw: string | null | undefined): { story: Story; storyDay?: string } {
  try {
    const data = JSON.parse(raw ?? 'null')
    const choices: unknown = data?.rustStory
    if (Array.isArray(choices) && choices.length <= episodes.length && choices.every(n => n === 0 || n === 1)) {
      const day = data.rustStoryDay
      return { story: choices, storyDay: typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined }
    }
  } catch { /* Old or unavailable save. */ }
  return { story: [] }
}

export function ending(story: Story) {
  if (story.length !== episodes.length) return null
  return story.at(-1) === 0 ? '恋人' : '親友'
}

export function relationship(id: CharacterId, value: number, story: Story) {
  if (id === 'rust' && ending(story)) return ending(story)!
  if (value < 20) return '知り合い'
  if (value < 40) return '友達'
  if (value < 60) return '気になる人'
  if (value < 80) return '特別な存在'
  return '両片思い'
}

export function storyLine(index: number, story: Story) {
  const callback = [
    '',
    story[0] === 1 ? '……今日は、見てたって言われても否定しないわ。' : '',
    story[1] === 1 ? 'おそろいにするって約束、覚えてる？' : '',
    story[2] === 0 ? '温室に通った甲斐があったわね。やっと二輪とも咲いた。' : 'リボンのしおり、今日も持ってきたわ。',
    story[3] === 1 ? 'この前のデート、嬉しかった。だからかな。' : '交換した本、もう読み終わったの。だけど……',
    story[4] === 1 ? '今日は私から、誘えたわ。' : '今度はあなたが待っててくれたのね。',
  ]
  return callback[index] + episodes[index].line
}

export function completeEpisode(progress: { affinities: Record<CharacterId, number>; story: Story; storyDay?: string }, index: number, choice: number, day: string) {
  const episode = episodes[index]
  if (!episode || index !== progress.story.length || (choice !== 0 && choice !== 1) || progress.affinities.rust < episode.required) return progress
  return {
    affinities: { ...progress.affinities, rust: Math.min(100, progress.affinities.rust + episode.reward) },
    story: [...progress.story, choice],
    storyDay: day,
  }
}
