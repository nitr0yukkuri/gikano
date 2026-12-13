import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
const { characters } = await vite.ssrLoadModule('/src/characters.ts')
const { chooseVariant, motionNames, extraMotionNames } = await vite.ssrLoadModule('/src/avatar/gestures.ts')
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
