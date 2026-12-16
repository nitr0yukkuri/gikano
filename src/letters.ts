import type { BaseCharacterId } from './roster'

type Message = {
  hint: string
  text: string
}
type Invitation = Message & {
  replies: { choice: string; answer: string }[]
}

export const afterSchool: Record<BaseCharacterId, Message> = {
  rust: {
    hint: '少しだけ、時間を借りてもいい？',
    text: '返すつもりだったの。借りた本も、あなたの時間も。でも、読み終わったらまた会う理由がなくなるでしょう？　……次は、一緒に選んでくれない？',
  },
  c: {
    hint: '……図書室で、待ってる。',
    text: '窓際の席、ひとつ空けてある。隣で本を読んでくれるだけでいい。……たまに、同じページを覗き込んでくれたら、もっといい。',
  },
  javascript: {
    hint: 'ねえ、放課後ちょっと空いてる？',
    text: 'きみが笑うと星が降るページ、作ったんだ！　まだ笑顔の判定がうまくいかなくてさ。何回か、あたしの前で笑ってみてくれる？',
  },
}

export const summerFestival: Record<BaseCharacterId, Invitation> = {
  rust: {
    hint: 'はぐれない約束、して。',
    text: '人が多いから、手をつないでおくのが安全よ。……花火が終わって、道が空いたら、どうする？',
    replies: [
      { choice: '帰り道もこのままで', answer: '……そう。じゃあ、少し遠回りしましょうか。' },
      { choice: '今度はこっちから手を貸すよ', answer: '借りた手、今夜は返せそうにないわよ。' },
    ],
  },
  c: {
    hint: '花火の音が消えたら。',
    text: '花火の音に紛れて、一度だけ言ってみた。……聞こえた？',
    replies: [
      { choice: 'もう一度、聞かせて', answer: '……好き。今度は、ちゃんと聞こえたね。' },
      { choice: '同じ気持ちだよ', answer: 'そう。……うちわ、少し貸して。顔が熱い。' },
    ],
  },
  javascript: {
    hint: '最後のひとくち、いる？',
    text: 'わたあめ、もうこれだけになっちゃった。最後のひとくち、どうしよっか？',
    replies: [
      { choice: '半分こしよう', answer: 'さんせーい！　あっ、きみのほっぺにもついてるよ。' },
      { choice: 'もう一つ買いに行こう', answer: 'やった！　これで屋台をもう一周、きみと歩けるね！' },
    ],
  },
}
