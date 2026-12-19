import * as THREE from 'three'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import type { MotionName } from './gestures'
import type { CharacterId } from '../characters'

type Angles = [number, number, number]
type Pose = Partial<Record<VRMHumanBoneName, Angles>>

// Local XYZ degrees on the normalized VRM rig, fitted to the four stage cutouts.
const portraits: Record<CharacterId, Pose> = {
  rust: {
    head: [4, -6, -5],
    leftUpperArm: [-48, -59, -92], leftLowerArm: [-103, 45, -116], leftHand: [100, 3, -44],
    // Carry 90° of palm roll in the forearm so the wrist does not unwind
    // through a half-turn when leaving the folded pose.
    rightUpperArm: [-34, 58, 84], rightLowerArm: [-90.131, -38.887, 69.98], rightHand: [40, 0, 20],
    leftUpperLeg: [0, 9, 5], leftFoot: [0, 0, -5],
    rightUpperLeg: [-4, -12, -11], rightFoot: [0, 0, 11],
  },
  javascript: {
    head: [-4, 2, 9], spine: [0, 0, 2],
    rightUpperArm: [4, 58, -46], rightLowerArm: [15, 2, -64], rightHand: [-42, 46, 5],
    leftUpperArm: [7, -69, -5], leftLowerArm: [-86, 1, -2], leftHand: [-52, -5, 39],
    leftUpperLeg: [0, 0, 14], leftFoot: [0, 0, -14],
    rightUpperLeg: [0, 0, -13], rightFoot: [0, 0, 13],
  },
  c: {
    chest: [0, 11, 0], head: [5, -5, -6],
    leftUpperArm: [-19, -24, -77], leftLowerArm: [97, -27, 96], leftHand: [86, -34, 59],
    rightUpperArm: [-2, 3, 80], rightLowerArm: [3, 4, -3],
    leftUpperLeg: [0, 3, 3], rightUpperLeg: [0, -3, -4],
  },
  assembly: {
    head: [0, -4, 12], spine: [0, 0, -2],
    // Share the roll between arm segments so the palm takes the short path in both directions.
    rightUpperArm: [-44.929, 14.345, 70.23], rightLowerArm: [-87.861, -36.053, 97.808], rightHand: [67, 40, -62],
    leftUpperArm: [-13, -16, -79], leftLowerArm: [4, -2, 11], leftHand: [-14, 21, 12],
    leftUpperLeg: [3, 0, -9], rightUpperLeg: [-8, 0, 7], rightLowerLeg: [10, 0, 6], rightFoot: [0, -7, 0],
  },
}

// Some clips key every bone even when only the head moves. Keep the
// portrait stance on those tracks so a nod never unfolds the arms.
export function heldArms(name: MotionName) {
  switch (name) {
    case 'Idle': case 'Listen': case 'Nod': case 'Aizuchi': return 'both'
    case 'Wave': case 'TalkShort': case 'Emphasize': case 'Explain': return 'left'
    default: return 'none'
  }
}

// Exported gestures start and end with both arms down. Go directly
// between the portrait and the gesture instead of passing through that pose.
export function armTransition(duration: number) {
  return THREE.MathUtils.clamp(duration * .21, .5, .75)
}

function easeArm(track: THREE.KeyframeTrack, rest: THREE.Quaternion, duration: number) {
  const { times, values } = track
  const span = armTransition(duration)
  const first = times.findIndex(time => time >= span)
  let last = times.length - 1
  while (last > first && times[last] > duration - span) last--
  if (first <= 0 || last <= first) return
  const start = new THREE.Quaternion().fromArray(values, first * 4)
  const end = new THREE.Quaternion().fromArray(values, last * 4)
  const sample = new THREE.Quaternion()
  for (let i = 0; i < first; i++) {
    const t = THREE.MathUtils.smoothstep(times[i], 0, times[first])
    sample.slerpQuaternions(rest, start, t).toArray(values, i * 4)
  }
  for (let i = last + 1; i < times.length; i++) {
    const t = THREE.MathUtils.smoothstep(times[i], times[last], duration)
    sample.slerpQuaternions(end, rest, t).toArray(values, i * 4)
  }
}

export function poseMotion(id: CharacterId, humanoid: VRM['humanoid'], clip: THREE.AnimationClip, name: MotionName) {
  const held = heldArms(name)
  const pose: Pose = { leftShoulder: [0, 0, 0], rightShoulder: [0, 0, 0], ...portraits[id] }
  const deg = THREE.MathUtils.degToRad
  for (const bone of Object.keys(pose) as VRMHumanBoneName[]) {
    const node = humanoid.getNormalizedBoneNode(bone)
    const track = node && clip.tracks.find(t => t.name === node.name + '.quaternion')
    if (!track) continue
    const [x, y, z] = pose[bone]!
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(x), deg(y), deg(z)))
    const arm = bone.endsWith('Shoulder') || bone.endsWith('Arm') || bone.endsWith('Hand')
    const keepArm = held === 'both' || (held === 'left' && bone.startsWith('left'))
    if (arm && !keepArm) {
      easeArm(track, rotation, clip.duration)
      continue
    }
    // Keep the stance while preserving the clip's breathing, nods and knee bends.
    const sample = new THREE.Quaternion()
    for (let i = 0; i < track.values.length; i += 4) {
      if (arm) rotation.toArray(track.values, i)
      else sample.fromArray(track.values, i).premultiply(rotation).toArray(track.values, i)
    }
  }
}

/** The exports assign some fingers to dangling straps and some thighs to skirt bones.
 * Correct only the affected regions in bind space before the first GPU upload. */
export function repairPortraitSkin(id: CharacterId, root: THREE.Object3D) {
  if (id === 'rust') return
  root.traverse(object => {
    const mesh = object as THREE.SkinnedMesh
    if (!mesh.isSkinnedMesh) return
    const { position, skinIndex } = mesh.geometry.attributes
    const names = mesh.skeleton.bones.map(b => b.name)
    const pair = (part: string) => ['Right', 'Left'].map(side => names.indexOf('mixamorig' + side + part))
    const hands = pair('Hand'), arms = pair('ForeArm'), legs = pair('UpLeg')
    for (let i = 0; i < position.count; i++) {
      const side = position.getX(i) < 0 ? 0 : 1
      const x = Math.abs(position.getX(i)), y = position.getY(i)
      if (id === 'assembly') {
        if (x < 0.27 || y < 0.8 || y > 0.95 || (x <= 0.38 && y <= 0.844)) continue
        const target = x > 0.385 ? hands[side] : arms[side]
        if (target < 0) continue
        for (let j = 0; j < 4; j++) {
          const name = names[skinIndex.getComponent(i, j)]
          if (name.startsWith('Strap') || name.endsWith('Hand')) skinIndex.setComponent(i, j, target)
        }
      } else if (legs[side] >= 0 && x <= 0.16 && y >= 0.49 && y <= 0.704 && Math.abs(position.getZ(i)) <= 0.091) {
        for (let j = 0; j < 4; j++) {
          if (names[skinIndex.getComponent(i, j)].startsWith('Skirt')) skinIndex.setComponent(i, j, legs[side])
        }
      }
    }
  })
}

export function createBook() {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#272839'
  ctx.fillRect(0, 0, 384, 512)
  ctx.strokeStyle = ctx.fillStyle = '#eee2c6'
  ctx.lineWidth = 3
  ctx.strokeRect(26, 22, 336, 468)
  ctx.textAlign = 'center'
  ctx.font = 'bold 172px Georgia, serif'
  ctx.fillText('C', 192, 205)
  ctx.font = '22px Georgia, serif'
  ctx.fillText('PROGRAMMING', 192, 259)
  ctx.fillRect(120, 287, 144, 2)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const book = new THREE.Group()
  const cover = new THREE.MeshStandardMaterial({ color: 0x272839 })
  const pages = new THREE.MeshStandardMaterial({ color: 0xe2d9c7 })
  book.add(new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.2, 0.026), [pages, cover, pages, pages, new THREE.MeshStandardMaterial({ map }), cover]))
  book.position.set(0.061, 0.021, 0.17)
  book.rotation.set(-0.13, -0.16, -0.14)
  return book
}

// JavaScript has one symmetric Blink morph and no finger joints. Apply the
// missing half of the blink on her right only, and curl the two short fingers
// before skinning. All coordinates here refer to javascript.vrm's bind pose.
export const peaceTransform = `
#ifdef USE_MORPHTARGETS
  if (position.x < 0.0 && position.y > 1.3) {
    transformed += getMorph(gl_VertexID, 0, 0).xyz * max(0.0, min(uHandPose, uWink) - morphTargetInfluences[0]);
  }
#endif
if (position.x < -0.44 && position.y < 0.89) {
  float tip = clamp((0.89 - position.y) / 0.032, 0.0, 1.0);
  if (position.z < 0.042) {
    vec2 pivot = vec2(-0.462, 0.89);
    float angle = 2.05 * min(1.0, tip * 1.5) * uHandPose;
    float c = cos(angle), s = sin(angle);
    transformed.xy = pivot + mat2(c, s, -s, c) * (position.xy - pivot);
    transformed.z += 0.009 * tip * uHandPose;
  } else {
    transformed.z += (position.z > 0.057 ? 0.011 : -0.009) * tip * uHandPose;
  }
}
`

// Curl Rust's left fingers under her chin around the line of knuckles.
export const chinTransform = `
if (position.x > 0.47) {
  vec2 pivot = vec2(0.47, 1.189);
  float angle = -1.45 * min(1.0, (position.x - pivot.x) / 0.055) * uHandPose;
  float c = cos(angle), s = sin(angle);
  transformed.xy = pivot + mat2(c, s, -s, c) * (position.xy - pivot);
}
`
