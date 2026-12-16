# 出会いガチャ画像案の生成条件

生成方法: 組み込み imagegen

参照画像:

1. `gacha-desktop.png` — 現行UIと情報構造
2. `../public/characters/javascript-cutout.png` — JavaScriptの既存デザイン
3. `../public/characters/c-cutout.png` — Cの既存デザイン
4. `../public/logo-sidebar-transparent.png` — 既存ロゴ

プロンプト:

> Use case: ui-mockup\
> Asset type: a single high-fidelity widescreen desktop web app UI concept image for the existing Japanese product 技女 GIKANO.\
> Primary request: Radically redesign Image 1 (the current gacha page screenshot) to feel exciting, magical, and full of anticipation while remaining a believable, usable web interface. This is an exploration image, not an edit that must preserve the old layout exactly.\
> Input images: Image 1 is the existing screen and information architecture to redesign. Image 2 is the exact existing JavaScript heroine; Image 3 is the exact existing C heroine; Image 4 is the exact existing GIKANO logo. Keep their identities and costumes recognizable; do not invent other heroines.\
> Composition: 16:9 desktop app screenshot. Keep a slim branded left navigation rail. Make the large gacha hero the visual center: an illuminated summoning portal formed from circuit traces and a heart, concentric rings and floating translucent character cards, vivid anticipation of revealing one of the two supplied heroines. Add dramatic depth, motion cues and restrained spark particles, but keep all controls readable and realistically implementable with web UI. Under the hero show a compact collection row: Rust acquired, JavaScript and C unrevealed, Assembly secret.\
> Visual style: premium anime game UI with crisp modern product design, cinematic plum-indigo background, GIKANO burgundy and rose-pink accents, warm gold highlights, glass-like panels and glowing circuit details. More energetic and surprising than Image 1, without looking like a casino or a generic mobile game.\
> Hierarchy: clear title, ticket balance, giant high-contrast primary draw button, visible current odds adjacent to button, short progression cue. No pricing or paid currency.\
> Required Japanese text, verbatim and prominent: "出会いガチャ", "出会いチケット 1枚", "1回引く", "JavaScript 50%  /  C 50%", "集めたキャラ". Small labels may be omitted; avoid garbled extra text.\
> Constraints: use the provided existing logo and character designs as visual references. No new characters, no misleading payment UI, no watermark. Design one coherent screenshot, not a mood board or collage.
