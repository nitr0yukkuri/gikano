# 技女 紹介動画

`gikano-intro-live.mp4` は、アプリの実画面を組み込んだ24秒の紹介動画です。`gikano-live-demo.mp4` は、キャラ選択・3D会話画面・クイズを操作した42秒の録画です。録画中の音声読み上げはオフにし、合成した音楽を付けています。AI会話の送信は行っていません。

元の `gikano-intro.mp4` は、リポジトリ内のロゴ・背景・立ち絵を使った32秒の演出動画です。

元の動画の再生成には Python 3、Pillow、NumPy、FFmpeg が必要です。

```sh
./promo/build.sh
```

実画面の録画には、Chrome と Playwright Core も必要です。開発サーバーを起動した状態で実行します。

```sh
npm install --no-save playwright-core
npm run dev
./promo/build-live.sh http://127.0.0.1:5173/
```

必要なら `PYTHON_BIN`、`NODE_BIN`、`CHROME_BIN`、`FFMPEG_BIN` で実行ファイルを指定できます。Playwright の録画用 FFmpeg は別途 `node node_modules/playwright-core/cli.js install ffmpeg` で用意します。`render.py` のテキストは動画向けの演出で、元の動画の会話画面は実際のアプリ画面を録画したものではありません。
