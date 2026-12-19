import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMExpression } from '@pixiv/three-vrm'
import { VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy, createVRMAnimationClip, type VRMAnimation } from '@pixiv/three-vrm-animation'
import affinityPolicy from '../../shared/affinity-policy.json'
import { expression, vowelWidth, type Mood } from './face'
import { attachFace, eyes, faceEffects, faceVertex, moveFace } from './face-render'
import { BodyMotion } from './body-motion'
import { armTransition, chinTransform, createBook, peaceTransform, heldArms, poseMotion, repairPortraitSkin } from './portrait'
import type { AvatarConfig, CharacterId } from '../characters'
import { chooseVariant, motionNames, type MotionName } from './gestures'

export type AvatarStageOptions = {
  characterId: CharacterId
  config: AvatarConfig
  reduceMotion: boolean
  /** True while the character is speaking (voice playing or line revealing). */
  isTalking: () => boolean
  /** 0..1 mouth opening for this frame. */
  grapheme?: () => string
  mouthLevel: (time: number) => number
}

const EXPRESSION_HOLD = 2.5

/** Bones the talking and petting layers turn on top of the motion. */
const LAYERED_BONES = ['head', 'neck', 'upperChest'] as const
const deg = THREE.MathUtils.degToRad
const sine = (time: number, period: number, phase = 0) => Math.sin((Math.PI * 2 * time) / period + phase)

/**
 * The 3D character on the chat stage: a VRM model, its .vrma motions, a
 * talking layer driven by the voice, and the mouth painted on the face.
 */
export class AvatarStage {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(22, 1, 0.1, 20)
  private timer = new THREE.Timer()
  private environment: THREE.Texture | null = null
  private vrm: VRM | null = null
  private mixer: THREE.AnimationMixer | null = null
  private actions = new Map<MotionName, THREE.AnimationAction>()
  private current: THREE.AnimationAction | null = null
  private oneShot = false
  private queue: MotionName[] = []
  private afterTalk: MotionName | null = null
  private wasTalking = false
  private talkWeight = 0
  private thinking = false
  private listening = false
  private speaking = { value: 0 }
  private mouth = { value: 0 }
  private book: THREE.Group | null = null
  private handPose = { value: 0 }
  private wink = { value: 1 }
  private smile = { value: 0 }
  private blush = { value: 0 }
  private affinity = affinityPolicy.initial
  private eyes = new THREE.Vector4()
  private mouthShape = new THREE.Vector4(0, 0, 0, 1)
  private effects = new THREE.Vector4()
  private drop = { value: 0 }
  private blinkLevel = 0
  private petWink = { value: 0 }
  private petWinkTime = 0
  private emotion: Mood = 'normal'
  private emotionTime = 0
  private blink: VRMExpression | null = null
  private blinkClock = 0
  private nextBlink = 2.5 + Math.random() * 2
  private yaw = 0
  private yawTarget = 0
  private fullBody = false
  private lastTurnAt = -Infinity
  private petLevel = 0
  private petCount = 0
  private lastPetAt = -Infinity
  private lastReactionAt = -Infinity
  private reactionIndex = 0
  private headWorld = new THREE.Vector3()
  private body: BodyMotion | null = null
  private finished = false
  private bookAmount = 1
  private elapsed = 0
  private disposed = false
  private observer: ResizeObserver | null = null
  private readonly onVisibility = () => { if (!document.hidden) this.timer.reset() }

  constructor(private canvas: HTMLCanvasElement, private options: AvatarStageOptions) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NeutralToneMapping
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.scene.environment = this.environment
    this.scene.environmentIntensity = 0.75
    const key = new THREE.DirectionalLight(0xfff4ec, 1.5)
    key.position.set(-1.2, 2.2, 2.4)
    const rim = new THREE.DirectionalLight(0xffe2e6, 0.8)
    rim.position.set(1.4, 1.8, -1.6)
    this.scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0xd9c8c0, 0.5))
    this.timer.connect(document)
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  async load() {
    const loader = new GLTFLoader()
    loader.register((parser) => new VRMLoaderPlugin(parser))
    loader.register((parser) => new VRMAnimationLoaderPlugin(parser))
    const { model, mouth } = this.options.config
    const [gltf, keys] = await Promise.all([
      loader.loadAsync(model),
      fetch(model.replace(/[^/]+$/, 'face.bin')).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null),
    ])
    const vrm = gltf.userData.vrm as VRM | undefined
    if (!vrm) throw new Error('VRM model not found')
    if (this.disposed) { VRMUtils.deepDispose(gltf.scene); return }
    if (keys && mouth) attachFace(gltf.scene, mouth.material, keys)
    VRMUtils.removeUnnecessaryVertices(gltf.scene)
    VRMUtils.combineSkeletons(gltf.scene)
    vrm.scene.traverse((object) => { object.frustumCulled = false })
    if (vrm.lookAt) {
      // Lets .vrma clips drive the look direction without a console warning.
      const proxy = new VRMLookAtQuaternionProxy(vrm.lookAt)
      proxy.name = 'lookAtQuaternionProxy'
      vrm.scene.add(proxy)
    }
    this.vrm = vrm
    const blink = vrm.expressionManager?.getExpression('blink')
    this.blink = blink?.binds.length ? blink : null
    this.scene.add(vrm.scene)
    repairPortraitSkin(this.options.characterId, vrm.scene)
    if (this.options.characterId === 'c') {
      this.book = createBook()
      vrm.humanoid.getNormalizedBoneNode('upperChest')?.add(this.book)
    }
    this.patchMaterials()
    this.mixer = new THREE.AnimationMixer(vrm.scene)
    this.body = new BodyMotion(vrm.humanoid)
    this.mixer.addEventListener('finished', event => {
      if (event.action === this.current) this.finished = true
    })

    const loadMotion = async (name: MotionName) => {
      const motion = await loader.loadAsync(`${this.options.config.motionsBase}${name}.vrma`)
      const animation = (motion.userData.vrmAnimations as VRMAnimation[] | undefined)?.[0]
      if (!animation || this.disposed || !this.vrm || !this.mixer) return
      const clip = createVRMAnimationClip(animation, this.vrm)
      poseMotion(this.options.characterId, this.vrm.humanoid, clip, name)
      clip.name = name
      this.actions.set(name, this.mixer.clipAction(clip))
    }
    await loadMotion('Idle')
    if (this.disposed) return
    this.startMotion('Idle', true)
    this.handPose.value = 1
    this.observeSize()
    this.renderer.setAnimationLoop(() => this.update())
    // The rest of the motions arrive in the background; until then the character idles.
    void Promise.allSettled([...motionNames.filter((name) => name !== 'Idle'), ...(this.options.config.extraMotions ?? [])].map(loadMotion))
  }

  setAffinity(value: number) { this.affinity = value }

  express(emotion: Mood) {
    if (emotion === 'sad') this.drop.value = 0
    this.emotion = emotion
    this.emotionTime = emotion === 'normal' ? 0 : EXPRESSION_HOLD
  }

  setReduceMotion(value: boolean) { this.options.reduceMotion = value }
  setFullBody(value: boolean) {
    if (this.fullBody === value) return
    this.fullBody = value
    if (!value) this.yawTarget = 0
    this.resize()
  }
  setThinking(value: boolean) {
    if (this.thinking && !value && this.blinkClock > 1.2) this.nextBlink = Math.min(this.nextBlink, this.blinkClock)
    if (value) this.express('normal')
    this.thinking = value
    if (!this.oneShot) this.startMotion(this.baseMotion(), true)
  }
  setListening(value: boolean) { this.listening = value; if (!this.oneShot) this.startMotion(this.baseMotion(), true) }

  /** Play gestures in order, then return to the base loop. */
  play(names: MotionName[], afterTalk: MotionName | null = null) {
    this.afterTalk = afterTalk
    const available = this.options.reduceMotion ? [] : names.map((name) => this.styled(name)).filter((name) => this.actions.has(name))
    this.queue = available.slice(1)
    if (available[0]) this.playOnce(available[0])
    else if (!this.oneShot) this.startMotion(this.baseMotion(), true)
  }

  /** Turn the body around (radians); it turns back to the front after a while or when talking. */
  rotateBy(radians: number) {
    this.yawTarget = THREE.MathUtils.clamp(this.yawTarget + radians, -Math.PI, Math.PI)
    this.lastTurnAt = performance.now()
  }

  /**
   * Petting at a point on the canvas (CSS pixels). Returns whether it was on the head.
   * Rubbing the head for a moment makes her react with a gesture.
   */
  pet(x: number, y: number) {
    const now = performance.now()
    const head = this.headOnScreen()
    const onHead = head ? Math.hypot(x - head.x, y - head.y) < head.radius : false
    this.petLevel = Math.min(1, this.petLevel + (onHead ? 0.35 : 0.15))
    this.petCount = now - this.lastPetAt < 1500 ? this.petCount + (onHead ? 1 : 0.5) : (onHead ? 1 : 0.5)
    this.lastPetAt = now
    if (this.petCount >= 6 && now - this.lastReactionAt > 5000 && !this.oneShot && !this.options.isTalking() && !this.options.reduceMotion) {
      const reaction = this.styled((['Shy', 'Happy'] as const)[this.reactionIndex % 2])
      if (this.affinity >= 80 && !this.blink) this.petWinkTime = 0.65
      this.reactionIndex += 1
      this.lastReactionAt = now
      this.petCount = 0
      if (this.actions.has(reaction)) this.playOnce(reaction)
    }
    return onHead
  }

  private headOnScreen() {
    const node = this.vrm?.humanoid.getNormalizedBoneNode('head')
    if (!node) return null
    node.getWorldPosition(this.headWorld)
    this.headWorld.y += 0.08
    const center = this.headWorld.clone().project(this.camera)
    const edge = this.headWorld.clone().add(new THREE.Vector3(0.16, 0, 0)).project(this.camera)
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    const x = (center.x + 1) / 2 * width
    return { x, y: (1 - center.y) / 2 * height, radius: Math.abs((edge.x + 1) / 2 * width - x) }
  }

  dispose() {
    this.disposed = true
    this.renderer.setAnimationLoop(null)
    this.observer?.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.timer.dispose()
    this.mixer?.stopAllAction()
    if (this.vrm) VRMUtils.deepDispose(this.vrm.scene)
    this.environment?.dispose()
    this.renderer.dispose()
  }

  /** This character's own version of a motion, if she has one. */
  private styled(name: MotionName): MotionName {
    return chooseVariant(name, this.options.config.variants, (candidate) => this.actions.has(candidate))
  }

  private baseMotion(): MotionName {
    if (this.options.isTalking()) return 'Idle'
    if (this.thinking) return 'Think'
    if (this.listening) return 'Listen'
    return 'Idle'
  }

  private playOnce(name: MotionName) {
    this.oneShot = true
    if (!this.startMotion(name, false)) this.onFinished()
  }

  private onFinished() {
    this.finished = false
    const next = this.queue.shift()
    if (next && this.actions.has(next)) { this.playOnce(next); return }
    this.oneShot = false
    this.startMotion(this.baseMotion(), true)
  }

  private startMotion(name: MotionName, loop: boolean) {
    const action = this.actions.get(name) ?? (loop ? this.actions.get('Idle') : undefined)
    if (!action) return false
    if (action === this.current && loop) return true
    // BodyMotion follows the last displayed pose even if a gesture is
    // interrupted twice in a frame. Only the destination clip needs sampling.
    this.finished = false
    if (this.current) {
      this.current.stop()
      this.body?.capture()
    }
    action.reset()
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
    action.clampWhenFinished = !loop
    action.timeScale = this.options.reduceMotion && loop ? 0.6 : 1
    action.enabled = true
    action.setEffectiveWeight(1)
    action.play()
    this.current = action
    return true
  }

  private update() {
    if (!this.vrm || !this.mixer || !this.body) return
    if (document.hidden) return
    this.timer.update()
    const delta = Math.min(this.timer.getDelta(), 0.1)
    this.elapsed += delta
    const time = this.elapsed

    // Change clips between mixer updates, before sampling the next frame.
    if (this.finished) this.onFinished()
    const talking = this.options.isTalking()
    if (talking !== this.wasTalking) {
      this.wasTalking = talking
      if (!this.oneShot) this.startMotion(this.baseMotion(), true)
      if (!talking && this.afterTalk) {
        const reaction = this.styled(this.afterTalk)
        this.afterTalk = null
        if (!this.options.reduceMotion && this.actions.has(reaction)) {
          if (this.oneShot) this.queue.push(reaction)
          else this.playOnce(reaction)
        }
      }
    }
    this.body.restore()
    this.mixer.update(delta)
    this.body.capture()

    // Sustained speech shifts posture gently. Only the mouth follows individual syllables.
    const level = this.options.mouthLevel(time)
    this.talkWeight = THREE.MathUtils.damp(this.talkWeight, talking && level > 0.05 ? 1 : 0, 3, delta)
    const amount = this.options.reduceMotion ? 0.4 : 1
    const w = this.talkWeight * amount
    // Let the upper chest rise first and let the neck counterbalance it.
    const breath = (0.65 * sine(time, 4.2) + 0.24 * sine(time, 5.7, .9)) * amount
    this.addRotation('upperChest', -breath, 0, .26 * sine(time, 6.7) * amount)
    this.addRotation('neck', breath * .58, 0, 0)
    this.addRotation('head', 0.8 * w, 1.4 * sine(time, 3.1, 1.1) * w, 0.6 * sine(time, 2.3, 0.4) * w)
    this.addRotation('neck', 0.4 * w, 0, 0)
    this.addRotation('upperChest', 0.4 * w, 0.8 * sine(time, 3.1, 0.6) * w, 0)
    this.mouth.value = THREE.MathUtils.damp(this.mouth.value, level, level === 0 ? 48 : 22, delta)

    // Petting: a gentle head tilt that fades out.
    this.petLevel = Math.max(0, this.petLevel - delta * 0.9)
    const pet = this.petLevel * amount
    if (pet > 0) {
      this.addRotation('head', 5 * pet, 0, 8 * pet)
      this.addRotation('neck', 2 * pet, 0, 2 * pet)
    }

    // Turning: back to the front when talking or after a few seconds.
    if (!this.fullBody && (talking || performance.now() - this.lastTurnAt > 6000)) this.yawTarget = 0
    this.yaw = THREE.MathUtils.damp(this.yaw, this.yawTarget, 6, delta)
    this.vrm.scene.rotation.y = this.yaw

    this.updateBlink(delta)
    this.updatePortrait(delta, talking)
    this.body.apply(delta)
    this.vrm.update(delta)
    this.renderer.render(this.scene, this.camera)
  }

  private updatePortrait(delta: number, talking: boolean) {
    if (!this.current) return
    const clip = this.current.getClip()
    const name = clip.name as MotionName
    const held = heldArms(name)
    const duration = clip.duration
    const phase = this.current.time
    const rest = 1 - THREE.MathUtils.smoothstep(Math.min(phase, duration - phase), 0, armTransition(duration))
    if (this.book) {
      this.bookAmount = THREE.MathUtils.damp(this.bookAmount, held === 'none' ? rest : 1, 12, delta)
      this.book.visible = this.bookAmount > .52
      this.book.scale.setScalar(THREE.MathUtils.smoothstep(this.bookAmount, .52, 1))
    }
    const js = this.options.characterId === 'javascript'
    const hand = held === 'both' || (js ? name === 'Peace' : held === 'left')
    this.handPose.value = THREE.MathUtils.damp(this.handPose.value, hand ? 1 : rest, 9, delta)
    this.speaking.value = THREE.MathUtils.damp(this.speaking.value, talking ? 1 : 0, 18, delta)
    // Count the hold from the end of speech, even for long replies.
    this.emotionTime = talking ? EXPRESSION_HOLD : Math.max(0, this.emotionTime - delta)
    if (this.emotionTime === 0) this.emotion = 'normal'
    let mood = this.emotion
    if (mood === 'normal') {
      if (name === 'Shy' || this.petLevel > .7) mood = 'shy'
      else if (name === 'Happy') mood = 'happy'
      else if (name === 'Sad') mood = 'sad'
      else if (name === 'Pout') mood = 'sulky'
      else if (name === 'Surprised') mood = 'surprised'
    }
    const activity = talking ? 'talking' : this.thinking ? 'thinking' : this.listening ? 'listening' : 'idle'
    const face = expression(this.options.characterId, this.affinity, mood, js ? this.handPose.value : 0,
      this.petLevel, activity, this.options.reduceMotion ? undefined : this.elapsed)
    const rate = mood === 'normal' && !talking ? 5 : 12
    const ease = (from: number, to: number) => THREE.MathUtils.damp(from, to, rate, delta)
    this.wink.value = ease(this.wink.value, face.wink)
    this.smile.value = ease(this.smile.value, face.smile)
    this.blush.value = ease(this.blush.value, face.blush)
    this.eyes.x = Math.max(this.blinkLevel, THREE.MathUtils.damp(this.eyes.x, face.lids, 12, delta))
    this.petWinkTime = this.options.reduceMotion ? 0 : Math.max(0, this.petWinkTime - delta)
    const side = this.reactionIndex % 2 ? 1 : -1
    this.petWink.value = side * THREE.MathUtils.smoothstep(this.petWinkTime, 0, .16)
      * (1 - THREE.MathUtils.smoothstep(this.petWinkTime, .5, .65))
    this.eyes.y = ease(this.eyes.y, face.brow)
    this.eyes.z = ease(this.eyes.z, face.gaze)
    this.eyes.w = ease(this.eyes.w, face.up)
    if (this.blink) this.blink.weight = this.eyes.x
    this.mouthShape.x = ease(this.mouthShape.x, face.puff)
    this.mouthShape.y = ease(this.mouthShape.y, face.round)
    this.mouthShape.z = ease(this.mouthShape.z, face.smirk)
    this.mouthShape.w = ease(this.mouthShape.w, vowelWidth(this.options.grapheme?.() ?? ''))
    this.effects.x = ease(this.effects.x, face.tear)
    this.effects.y = ease(this.effects.y, face.heart)
    this.effects.z = ease(this.effects.z, face.glow)
    this.effects.w = ease(this.effects.w, face.confused)
    if (face.tear === 1 && !this.options.reduceMotion) this.drop.value = Math.min(1, this.drop.value + delta * .5)
    else if (this.effects.x < .01) this.drop.value = 0
    if (!this.options.reduceMotion) {
      this.addRotation('head', -this.eyes.w * 5, this.eyes.z * 9, this.mouthShape.z * 5)
    }
  }

  private updateBlink(delta: number) {
    this.blinkLevel = 0
    if (this.options.reduceMotion) return
    this.blinkClock += delta
    const elapsed = this.blinkClock - this.nextBlink
    if (elapsed < 0) return
    // Close quickly, then ease the lids open a little more slowly.
    this.blinkLevel = elapsed < 0.075
      ? THREE.MathUtils.smoothstep(elapsed, 0, 0.075)
      : 1 - THREE.MathUtils.smoothstep(elapsed, 0.09, 0.22)
    if (elapsed >= 0.22) {
      this.blinkClock = 0
      this.nextBlink = 3.2 + Math.random() * 3.4
    }
  }

  private addRotation(bone: (typeof LAYERED_BONES)[number], x: number, y: number, z: number) {
    const node = this.vrm?.humanoid.getNormalizedBoneNode(bone)
    if (!node || (x === 0 && y === 0 && z === 0)) return
    node.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(x), deg(y), deg(z))))
  }

  private observeSize() {
    const parent = this.canvas.parentElement
    if (!parent) return
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(parent)
    this.resize()
  }

  private resize() {
    const parent = this.canvas.parentElement
    if (!parent) return
    const width = Math.max(1, parent.clientWidth)
    const height = Math.max(1, parent.clientHeight)
    this.renderer.setSize(width, height, false)
    const aspect = width / height
    // All four rigs stand 1.55 m tall. Leave space for gestures and fit the
    // arm span as well as height in a narrow portrait viewport.
    // Keep outstretched hands in frame on phones without moving the face behind the dialogue.
    const id = this.options.characterId
    const reach = id === 'javascript' ? 0.81 : id === 'assembly' ? 0.64 : 0
    const portraitHeight = Math.max(1.1, reach / aspect)
    const visible = this.fullBody ? Math.max(1.88, 1.28 / aspect) : aspect < 0.9 ? portraitHeight : aspect < 1.5 ? 0.95 : 0.7
    const centerY = this.fullBody ? 0.83 : aspect < 0.9 ? 1.19 - (portraitHeight - 1.1) * 0.32 : aspect < 1.5 ? 1.12 : 1.22
    const distance = (visible / 2) / Math.tan(deg(this.camera.fov / 2))
    this.camera.aspect = aspect
    this.camera.position.set(0, centerY + 0.03, distance)
    this.camera.lookAt(0, centerY, 0)
    this.camera.updateProjectionMatrix()
  }

  /**
   * Material fixes the VRM export loses or carries over from older exports:
   * clear coat, the mouth painted on the face (port of rc_mouth.py) and matte
   * fabric (port of the Blender FAB_* nodes).
   */
  private patchMaterials() {
    const { mouth, fabric, clearcoat } = this.options.config
    if (!this.vrm) return
    if (clearcoat) {
      this.vrm.scene.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (!mesh.isMesh) return
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          const physical = material as THREE.MeshPhysicalMaterial
          if (!physical.isMeshPhysicalMaterial) continue
          physical.clearcoat = clearcoat.materials?.[material.name] ?? clearcoat.default
        }
      })
    }
    if (!mouth && !fabric) return
    const v3 = (value: [number, number, number]) => `vec3(${value.map((n) => n.toFixed(7)).join(', ')})`
    const mouthGlsl = mouth ? `
{
  // glTF (x, y, z) -> Blender (x, -z, y), then Blender "Generated" coordinates.
  vec3 gikanoMouthG = (vec3(vGikanoBind.x, -vGikanoBind.z, vGikanoBind.y) - ${v3(mouth.boundsMin)}) / ${v3(mouth.boundsSize)};
  vec3 gikanoMouthC = ${v3(mouth.center)};
  float gikanoOpen = clamp(uGikanoMouthOpen, 0.0, 1.0);
  float grin = max(uGikanoSmile, 0.0);
  vec2 cheek = vec2(abs(vGikanoBind.x) - 0.044, (gikanoMouthG.z - gikanoMouthC.z) * 1.55 - 0.023);
  float blush = (1.0 - smoothstep(0.003, 0.022, length(cheek * vec2(1.0, 1.65)))) * step(abs(gikanoMouthG.y - gikanoMouthC.y), 0.1);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.14, 0.18), 0.43 * uGikanoBlush * blush);
  gikanoOpen = max(gikanoOpen, 0.18 * abs(uGikanoSmile) + 0.82 * grin * grin * (1.0 - uGikanoTalking));
  float roundness = uMouthShape.y;
  gikanoOpen = max(gikanoOpen, roundness * (1.0 - uGikanoTalking));
  float gikanoRx = ${mouth.radiusX.toFixed(6)} * (0.75 + 0.30 * gikanoOpen + 1.02 * grin + 0.55 * abs(uGikanoSmile));
  gikanoRx *= mix(1.0, uMouthShape.w, uGikanoTalking) * (1.0 - 0.32 * roundness);
  float gikanoRz = max(gikanoOpen * ${mouth.maxOpen.toFixed(6)}, 1e-5);
  float gikanoDz = gikanoMouthG.z - gikanoMouthC.z;
  float gikanoNx = (gikanoMouthG.x - gikanoMouthC.x) / gikanoRx;
  gikanoDz -= uMouthShape.z * 0.002 * gikanoNx;
  gikanoDz -= (0.0022 * uGikanoSmile + 0.005 * grin * (1.0 - grin)) * gikanoNx * gikanoNx;
  gikanoRz *= gikanoDz > 0.0 ? mix(${mouth.upper.toFixed(4)}, 0.82, roundness) : 1.0;
  float gikanoNz = gikanoDz / gikanoRz;
  gikanoNx *= clamp(-gikanoNz, 0.0, 1.0) * 0.35 * (1.0 - roundness) + 1.0;
  float gikanoD = gikanoNx * gikanoNx + gikanoNz * gikanoNz;
  float gikanoMask = (1.0 - smoothstep(0.75, 1.0, gikanoD))
    * step(abs(gikanoMouthG.y - gikanoMouthC.y), ${mouth.depthWindow.toFixed(5)})
    * step(0.03, gikanoOpen);
  float gikanoInner = 1.0 - smoothstep(-0.85, -0.40, gikanoNz);
  vec3 gikanoColor = mix(vec3(0.08, 0.01, 0.018), vec3(0.68, 0.18, 0.20), max(gikanoInner, 0.2 * grin));
  diffuseColor.rgb = mix(diffuseColor.rgb, gikanoColor, gikanoMask);
  ${faceEffects}
}
` : ''
    // Blender: roughness = mix(max(r, min), r, clamp(metallic * 2)); metal parts keep their shine.
    const fabricGlsl = fabric ? `
{
  float gikanoCloth = 1.0 - clamp(metalnessFactor * 2.0, 0.0, 1.0);
  roughnessFactor = mix(roughnessFactor, max(roughnessFactor, ${fabric.minRoughness.toFixed(3)}), gikanoCloth);
}
` : ''
    const fabricNames = new Set(fabric?.materials ?? [])
    this.vrm.scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (material.userData.gikanoPatched) continue
        const withMouth = Boolean(mouth && material.name === mouth.material)
        const withFabric = Boolean(fabric && fabricNames.has(material.name))
        const handTransform = this.options.characterId === 'rust' && material.name === 'Material_tripo_part_10'
          ? chinTransform : this.options.characterId === 'javascript' && withMouth ? peaceTransform : null
        if (!withMouth && !withFabric && !handTransform) continue
        material.userData.gikanoPatched = true
        const standard = material as THREE.MeshStandardMaterial
        if (withFabric && fabric && 'envMapIntensity' in standard) standard.envMapIntensity = fabric.reflection
        material.onBeforeCompile = (shader) => {
          if (handTransform) {
            shader.uniforms.uHandPose = this.handPose
            shader.uniforms.uWink = this.wink
            shader.vertexShader = 'uniform float uHandPose, uWink;\n' + shader.vertexShader.replace(
              '#include <morphtarget_vertex>', '#include <morphtarget_vertex>\n' + handTransform,
            )
          }
          if (withMouth) {
            shader.uniforms.uPetWink = this.petWink
            shader.uniforms.uEyes = { value: this.eyes }
            shader.uniforms.uMouthShape = { value: this.mouthShape }
            shader.uniforms.uEffects = { value: this.effects }
            shader.uniforms.uDrop = this.drop
            shader.uniforms.uEyeCentre = { value: new THREE.Vector3(...eyes[this.options.characterId]) }
            if (mesh.geometry.hasAttribute('faceKeys')) {
              shader.vertexShader = faceVertex + shader.vertexShader.replace('#include <skinning_vertex>', moveFace + '\n#include <skinning_vertex>')
            }
            shader.uniforms.uGikanoMouthOpen = this.mouth
            shader.uniforms.uGikanoSmile = this.smile
            shader.uniforms.uGikanoBlush = this.blush
            shader.uniforms.uGikanoTalking = this.speaking
            shader.vertexShader = 'varying vec3 vGikanoBind;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGikanoBind = position;')
            shader.fragmentShader = 'uniform vec4 uMouthShape, uEffects, uEyes;\nuniform vec3 uEyeCentre;\nuniform float uDrop, uGikanoMouthOpen, uGikanoSmile, uGikanoBlush, uGikanoTalking;\nvarying vec3 vGikanoBind;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${mouthGlsl}`)
          }
          if (withFabric) shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${fabricGlsl}`)
        }
        material.customProgramCacheKey = () => `gikano-${handTransform ? this.options.characterId : ''}-${withMouth ? 'mouth' : ''}-${withFabric ? 'fabric' : ''}`
        material.needsUpdate = true
      }
    })
  }
}
