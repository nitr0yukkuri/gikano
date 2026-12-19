import * as THREE from 'three'
import type { VRMHumanoid } from '@pixiv/three-vrm'

// Let the chest lead the hands slightly. Both stages use seconds so the same
// motion works at different refresh rates.
function response(bone: string) {
  if (bone.endsWith('Hand')) return 14
  if (bone.endsWith('LowerArm')) return 17
  if (bone.endsWith('UpperArm')) return 20
  if (bone === 'head') return 19
  return 26
}

export class BodyMotion {
  private readonly joints
  private readonly hips
  private readonly position = new THREE.Vector3()
  private readonly follow = new THREE.Vector3()
  private readonly rendered = new THREE.Vector3()
  private initialized = false

  constructor(humanoid: VRMHumanoid) {
    this.hips = humanoid.getNormalizedBoneNode('hips')!
    this.joints = Object.entries(humanoid.normalizedHumanBones).map(([bone, { node }]) => ({
      node,
      rate: response(bone),
      // A fast full-body spin needs more range than an elbow or a wrist.
      speed: THREE.MathUtils.degToRad(bone === 'hips' ? 600 : 300),
      sample: node.quaternion.clone(),
      follow: node.quaternion.clone(),
      rendered: node.quaternion.clone(),
    }))
  }

  // Three skips writing constant samples. Restore the unmodified clip before
  // sampling so speech, breathing and petting never accumulate on the rig.
  restore() {
    if (!this.initialized) return
    for (const joint of this.joints) joint.node.quaternion.copy(joint.sample)
    this.hips.position.copy(this.position)
  }

  capture() {
    for (const joint of this.joints) joint.sample.copy(joint.node.quaternion)
    this.position.copy(this.hips.position)
  }

  apply(delta: number) {
    for (const joint of this.joints) {
      const target = joint.node.quaternion
      if (!this.initialized) {
        joint.follow.copy(target)
        joint.rendered.copy(target)
        continue
      }
      const alpha = 1 - Math.exp(-joint.rate * delta)
      const angle = joint.follow.angleTo(target)
      if (angle > 0) joint.follow.slerp(target, Math.min(alpha, joint.speed * delta / angle))
      joint.rendered.slerp(joint.follow, alpha)
      target.copy(joint.rendered)
    }
    if (!this.initialized) {
      this.follow.copy(this.position)
      this.rendered.copy(this.position)
      this.initialized = true
    }
    const alpha = 1 - Math.exp(-26 * delta)
    this.follow.lerp(this.position, alpha)
    this.rendered.lerp(this.follow, alpha)
    this.hips.position.copy(this.rendered)
  }
}
