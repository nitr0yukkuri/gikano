import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
const { characters } = await vite.ssrLoadModule('/src/characters.ts')
const { chooseVariant, motionNames, extraMotionNames, gestureOffset, planReply, silentMouthLevel } = await vite.ssrLoadModule('/src/avatar/gestures.ts')
after(() => vite.close())

const publicFile = (path) => new URL(`../public${path}`, import.meta.url)

/** Reads the JSON chunk of a .vrm / .vrma (glTF binary) file. */
function gltfJson(path) {
  const bytes = readFileSync(publicFile(path))
  const length = bytes.readUInt32LE(12)
  return JSON.parse(bytes.subarray(20, 20 + length).toString('utf8'))
}

test('every 3D character has her model, the shared motions and her own motions', () => {
  const withAvatar = characters.filter((character) => character.avatar)
  for (const id of ['rust', 'javascript', 'c', 'assembly']) assert.ok(withAvatar.some((character) => character.id === id), `${id} is shown in 3D`)
  for (const { id, avatar } of withAvatar) {
    assert.ok(existsSync(publicFile(avatar.model)), `${id}: ${avatar.model}`)
    const vrm = gltfJson(avatar.model)
    const human = vrm.extensions.VRMC_vrm.humanoid.humanBones
    for (const bone of ['hips', 'spine', 'chest', 'neck', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg']) assert.ok(human[bone], `${id}: ${bone}`)
    for (const name of [...motionNames, ...(avatar.extraMotions ?? [])]) {
      const path = `${avatar.motionsBase}${name}.vrma`
      assert.ok(existsSync(publicFile(path)), `${id}: ${path}`)
      const clip = gltfJson(path)
      assert.ok(clip.extensions.VRMC_vrm_animation, `${id}: ${name} is a VRM animation`)
      // Every clip must turn every humanoid bone, or a layer added on top (talking, petting) piles up.
      const bones = Object.entries(clip.extensions.VRMC_vrm_animation.humanoid.humanBones)
      const rotated = new Set(clip.animations[0].channels.filter((channel) => channel.target.path === 'rotation').map((channel) => channel.target.node))
      for (const [bone, { node }] of bones) assert.ok(rotated.has(node), `${id}: ${name} does not animate ${bone}`)
    }
    for (const [base, options] of Object.entries(avatar.variants ?? {})) {
      assert.ok(motionNames.includes(base), `${id}: ${base}`)
      for (const option of options) assert.ok(motionNames.includes(option) || avatar.extraMotions?.includes(option), `${id}: ${option}`)
    }
  }
})

test('JavaScript has her own motions and plays them for her reactions', () => {
  const avatar = characters.find((character) => character.id === 'javascript').avatar
  assert.deepEqual([...avatar.extraMotions].sort(), ['Hop', 'Peace', 'Point', 'Spin'])
  for (const name of avatar.extraMotions) assert.ok(extraMotionNames.includes(name))
  const all = () => true
  assert.equal(chooseVariant('Happy', avatar.variants, all, () => 0), 'Peace')
  assert.equal(chooseVariant('Happy', avatar.variants, all, () => 0.5), 'Spin')
  assert.equal(chooseVariant('Surprised', avatar.variants, all, () => 0), 'Hop')
  assert.equal(chooseVariant('Emphasize', avatar.variants, all, () => 0), 'Point')
  // Motions without a variant, and variants that have not loaded yet, fall back to the shared one.
  assert.equal(chooseVariant('Nod', avatar.variants, all, () => 0), 'Nod')
  assert.equal(chooseVariant('Happy', avatar.variants, (name) => name === 'Happy', () => 0), 'Happy')
  assert.equal(chooseVariant('Surprised', avatar.variants, () => false, () => 0), 'Surprised')
  // Rust keeps her own set.
  assert.equal(chooseVariant('Happy', characters.find((character) => character.id === 'rust').avatar.variants, all, () => 0), 'Happy')
})

test('short acknowledgements nod and longer spoken gestures follow the phrase being revealed', () => {
  const reply = text => planReply({ text, gesture: 'talk', affinityDelta: 0 }).main
  assert.equal(reply('うん。'), 'Nod')
  assert.equal(reply('いいね。'), null)
  const line = 'そうだね、……つまり、一番大事なのは一緒に楽しみながら試してみることだよ。'
  assert.equal(reply(line), 'TalkShort')
  assert.equal(gestureOffset(line, 'TalkShort'), line.indexOf('つまり'))
  for (const pause of ['、', '。', '…', ' ', '\n', '']) assert.equal(silentMouthLevel(pause, 1), 0)
  assert.ok(silentMouthLevel('う', 1) > 0)
})

test('the JavaScript blink expression drives a default-open face morph', () => {
  const model = gltfJson('/models/javascript/javascript.vrm')
  const [bind] = model.extensions.VRMC_vrm.expressions.preset.blink.morphTargetBinds
  const mesh = model.meshes[model.nodes[bind.node].mesh]
  assert.equal(bind.weight, 1)
  assert.equal(mesh.weights[bind.index], 0)
  const prim = mesh.primitives.find(prim => prim.targets?.[bind.index]?.POSITION !== undefined)
  assert.equal(model.accessors[prim.targets[bind.index].POSITION].count, model.accessors[prim.attributes.POSITION].count)
})

test('C has her own quiet motions and uses them for thinking, making a point, sulking and being praised', () => {
  const avatar = characters.find((character) => character.id === 'c').avatar
  assert.deepEqual([...avatar.extraMotions].sort(), ['ArmsCrossed', 'HandOnHip', 'LookAway', 'Sigh'])
  const all = () => true
  assert.equal(chooseVariant('Think', avatar.variants, all, () => 0), 'ArmsCrossed')
  assert.equal(chooseVariant('Emphasize', avatar.variants, all, () => 0), 'HandOnHip')
  assert.equal(chooseVariant('Pout', avatar.variants, all, () => 0), 'Sigh')
  assert.equal(chooseVariant('Shy', avatar.variants, all, () => 0), 'LookAway')
  // She never borrows JavaScript's motions.
  for (const options of Object.values(avatar.variants)) for (const name of options) assert.ok(!['Peace', 'Hop', 'Spin', 'Point'].includes(name))
})

test('Assembly has her own curious motions', () => {
  const avatar = characters.find((character) => character.id === 'assembly').avatar
  assert.deepEqual([...avatar.extraMotions].sort(), ['FreezeReboot', 'HandOnChest', 'Observe', 'PeekIn'])
  const all = () => true
  assert.equal(chooseVariant('Surprised', avatar.variants, all, () => 0), 'FreezeReboot')
  assert.equal(chooseVariant('Ask', avatar.variants, all, () => 0), 'PeekIn')
  assert.equal(chooseVariant('Happy', avatar.variants, all, () => 0), 'HandOnChest')
  assert.equal(chooseVariant('Think', avatar.variants, all, () => 0), 'Observe')
})

test('portrait idles pose each character independently and retain the breathing and head animation', async () => {
  const { poseMotion } = await vite.ssrLoadModule('/src/avatar/portrait.ts')
  const { AnimationClip, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } = await import('three')
  const poses = new Set()
  for (const { id, avatar } of characters) {
    const bones = gltfJson(avatar.model).extensions.VRMC_vrm.humanoid.humanBones
    const humanoid = { getNormalizedBoneNode: name => bones[name] && { name } }
    const rest = [0, 0, 0, 1]
    const move = [0, Math.sin(0.05), 0, Math.cos(0.05)]
    const tracks = Object.keys(bones).map(name => new QuaternionKeyframeTrack(name + '.quaternion', [0, 1], [...rest, ...move]))
    const hips = new VectorKeyframeTrack('hips.position', [0, 1], [0, 0, 0, 0, 0.01, 0])
    const clip = new AnimationClip('Idle', 1, [...tracks, hips])
    const angle = (bone, frame) => new Quaternion().fromArray(tracks.find(t => t.name === bone + '.quaternion').values, frame * 4).normalize()
    poseMotion(id, humanoid, clip, 'Idle')
    assert.ok(Math.abs(angle('head', 0).angleTo(angle('head', 1)) - 0.1) < 1e-5, id)
    assert.ok(hips.values[4] > 0, id)
    const hand = id === 'rust' || id === 'c' ? 'leftHand' : 'rightHand'
    assert.ok(angle(hand, 0).angleTo(angle(hand, 1)) < 1e-5, id)
    assert.ok(angle(hand, 0).angleTo(new Quaternion()) > 0.1, id)
    poses.add(angle('head', 0).toArray().join(','))
  }
  assert.equal(poses.size, 4)
})

test('face data fits the loaded VRM face primitive and includes each baked channel', () => {
  for (const { id, avatar } of characters) {
    const model = gltfJson(avatar.model)
    const prim = model.meshes[0].primitives.find(p => model.materials[p.material].name === avatar.mouth.material)
    const data = readFileSync(publicFile('/models/' + id + '/face.bin'))
    const count = model.accessors[prim.attributes.POSITION].count
    assert.equal(data.readUInt32LE(), count)
    assert.equal(data.length % 8, 4)
    const channels = new Set()
    for (let i = 4; i < data.length; i += 8) {
      assert.ok(data.readUInt32LE(i) < count)
      for (let j = 0; j < 4; j++) if (data[i + j + 4]) channels.add(j)
    }
    assert.deepEqual(channels, new Set(id === 'javascript' ? [1, 2, 3] : [0, 1, 2, 3]))
  }
})

test('special expressions override the gesture and fall back to voice or gesture for older replies', async () => {
  const { replyMood, expression } = await vite.ssrLoadModule('/src/avatar/face.ts')
  const plan = planReply({ text: 'えっへん。', gesture: 'happy', emotion: 'shy', affinityDelta: 0 })
  assert.equal(replyMood(plan, 'proud'), 'proud')
  assert.equal(replyMood(plan, 'unknown'), 'shy')
  assert.equal(replyMood({ ...plan, emotion: 'normal' }), 'happy')
  assert.equal(expression('javascript', 35, 'sad', 1, 0).wink, 0)
  assert.equal(expression('assembly', 35, 'jealous', 0, 0).glow, 1)
  assert.ok(expression('c', 35, 'angry', 0, 0).brow < 0)
})

test('affinity softens the resting face without masking a sad reply', async () => {
  const { expression } = await vite.ssrLoadModule('/src/avatar/face.ts')
  const levels = [19, 20, 40, 60, 80, 100].map(n => expression('rust', n, 'normal', 0, 0).smile)
  assert.ok(levels.every((value, i) => !i || value > levels[i - 1]))
  assert.equal(expression('javascript', 99, 'normal', 1, 0).heart, 0)
  assert.equal(expression('javascript', 100, 'normal', 1, 0).heart, 1)
  assert.equal(expression('javascript', 100, 'sad', 1, 0).heart, 0)
  assert.equal(expression('rust', 100, 'sad', 0, 0).tear, 1)
})

test('kana vowel shapes distinguish rounded and wide sounds, with an audio fallback', async () => {
  const { vowelWidth } = await vite.ssrLoadModule('/src/avatar/face.ts')
  assert.equal(vowelWidth('ク'), vowelWidth('く'))
  assert.ok(vowelWidth('う') < vowelWidth('お'))
  assert.ok(vowelWidth('い') > vowelWidth('え'))
  for (const text of ['', '漢', 'A']) assert.equal(vowelWidth(text), 1)
})

test('nodding keeps the portrait hand and waving moves directly out and back', async () => {
  const { poseMotion } = await vite.ssrLoadModule('/src/avatar/portrait.ts')
  const { AnimationClip, Quaternion, QuaternionKeyframeTrack } = await import('three')
  const humanoid = { getNormalizedBoneNode: name => ({ name }) }
  const times = [0, .25, .5, 1, 1.5, 1.75, 2]
  function hand(name) {
    const track = new QuaternionKeyframeTrack('rightHand.quaternion', times, times.flatMap(() => [0, 0, 0, 1]))
    poseMotion('javascript', humanoid, new AnimationClip(name, 2, [track]), name)
    return times.map((_, i) => new Quaternion().fromArray(track.values, i * 4).normalize())
  }
  const [rest] = hand('Idle')
  assert.ok(hand('Nod').every(q => q.angleTo(rest) < 1e-5))
  const wave = hand('Wave')
  assert.ok(wave[0].angleTo(rest) < 1e-5 && wave.at(-1).angleTo(rest) < 1e-5)
  assert.ok(wave[3].angleTo(new Quaternion()) < 1e-5)
  assert.ok(wave[1].angleTo(rest) > 0 && wave[1].angleTo(rest) < wave[3].angleTo(rest))
})

test('interrupted gestures limit wrist speed and settle at different refresh rates', async () => {
  const { BodyMotion } = await vite.ssrLoadModule('/src/avatar/body-motion.ts')
  const { Object3D, Quaternion, Vector3 } = await import('three')
  for (const fps of [30, 60, 120]) {
    const hips = new Object3D()
    const hand = new Object3D()
    const body = new BodyMotion({
      getNormalizedBoneNode: name => name === 'hips' ? hips : hand,
      normalizedHumanBones: { hips: { node: hips }, rightHand: { node: hand } },
    })
    body.capture()
    body.apply(1 / fps)
    const target = new Quaternion()
    for (let frame = 0; frame < 2 * fps; frame++) {
      const previous = hand.quaternion.clone()
      body.restore()
      target.setFromAxisAngle(new Vector3(0, 1, 0), frame < fps / 3 ? 2 : -.6)
      hand.quaternion.copy(target)
      body.capture()
      body.apply(1 / fps)
      assert.ok(previous.angleTo(hand.quaternion) <= 300 * Math.PI / 180 / fps + 1e-6)
    }
    assert.ok(hand.quaternion.angleTo(target) < 1e-5)
  }
})

test('default affinity has a changing smile and attentive listening without overriding explicit emotions', async () => {
  const { expression } = await vite.ssrLoadModule('/src/avatar/face.ts')
  for (const { id } of characters) {
    const face = (activity, time, mood = 'normal') => expression(id, 35, mood, id === 'javascript' ? 1 : 0, 0, activity, time)
    const smiles = Array.from({ length: 12 }, (_, t) => face('idle', t).smile)
    assert.ok(Math.min(...smiles) > .25, id)
    assert.ok(Math.max(...smiles) - Math.min(...smiles) > .08, id)
    assert.ok(face('listening').brow > face('idle').brow)
    assert.equal(face('listening').wink, 0)
    assert.ok(face('thinking').up > 0)
    assert.deepEqual(face('idle', 0, 'sad'), face('listening', 4, 'sad'))
    assert.ok(expression(id, 19, 'normal', 0, 0, 'listening', 1).smile < 0)
  }
})

test('Rust and Assembly move their right hands out and back without rolling the palm over', async () => {
  const { poseMotion } = await vite.ssrLoadModule('/src/avatar/portrait.ts')
  const { AnimationClip, Euler, Quaternion, QuaternionKeyframeTrack } = await import('three')
  const humanoid = { getNormalizedBoneNode: name => ({ name }) }
  const bones = ['rightUpperArm', 'rightLowerArm', 'rightHand']
  const times = Array.from({ length: 91 }, (_, i) => i / 30)
  // Representative local rotations at the start of each gesture, in degrees.
  const explain = [[-21, 13, 66], [2, 55, -5], [-4, 14, -4]]
  const wave = [[0, 25, 0], [2, 3, -95], [0, 0, -4]]
  for (const [id, name, angles] of [
    ['rust', 'Explain', explain],
    ['rust', 'Wave', wave],
    ['assembly', 'Explain', explain],
    ['assembly', 'Wave', wave],
    ['assembly', 'Think', [[-35, 15, 97], [-102, 78, 117], [-6, 37, 15]]],
  ]) {
    const tracks = bones.map((bone, i) => {
      const target = new Quaternion().setFromEuler(new Euler(...angles[i].map(d => d * Math.PI / 180)))
      return new QuaternionKeyframeTrack(bone + '.quaternion', times, times.flatMap(() => target.toArray()))
    })
    poseMotion(id, humanoid, new AnimationClip(name, 3, tracks), name)
    const palms = times.map((_, i) => tracks.reduce((q, t) =>
      q.multiply(new Quaternion().fromArray(t.values, i * 4)), new Quaternion()).normalize())
    const travel = palms.slice(1).reduce((sum, q, i) => sum + q.angleTo(palms[i]), 0)
    const direct = palms[0].angleTo(palms[45])
    const label = id + ' ' + name
    assert.ok(direct > (name === 'Think' ? Math.PI / 3 : Math.PI / 2), label)
    assert.ok(travel < 2 * direct + Math.PI / 6, label)
    assert.ok(palms[0].angleTo(palms.at(-1)) < 1e-5, label)
  }
})
