/** Investors around one business, with capital travelling along the links into it. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { playIntro, SETTLED, type Intro } from './introTimeline'
import { reducedMotion, watchVisible } from './util'

const NODES = 46
const PULSES = 26
const SEG = 28

function layout() {
  // Fibonacci sphere, flattened a little so it reads as an orbit rather than a ball.
  return Array.from({ length: NODES }, (_, i) => {
    const y = 1 - (i / (NODES - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const a = i * 2.399963
    const d = 2.25 + ((i * 37) % 11) / 14
    return { p: new THREE.Vector3(Math.cos(a) * r * d, y * d * 0.72, Math.sin(a) * r * d), size: 0.045 + ((i * 13) % 7) * 0.011 }
  })
}

function Network({ energy, still }: { energy: number; still: boolean }) {
  const group = useRef<THREE.Group>(null)
  const dots = useRef<THREE.InstancedMesh>(null)
  const pulses = useRef<THREE.InstancedMesh>(null)
  const core = useRef<THREE.Group>(null)
  const lines = useRef<THREE.LineSegments>(null)
  const intro = useRef<Intro>({ ...SETTLED })
  const nodes = useMemo(layout, [])
  const links = useMemo(() => nodes.filter((_, i) => i % 2 === 0), [nodes])
  const curves = useMemo(() => links.map(({ p }) => new THREE.QuadraticBezierCurve3(p, p.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, 0.75, 0)), new THREE.Vector3())), [links])
  const geo = useMemo(() => {
    const pos: number[] = []; const col: number[] = []
    curves.forEach((c) => {
      const pts = c.getPoints(SEG)
      for (let i = 0; i < SEG; i++) {
        pos.push(...pts[i].toArray(), ...pts[i + 1].toArray())
        const a = 0.12 + (i / SEG) * 0.5; const b = 0.12 + ((i + 1) / SEG) * 0.5
        col.push(1, 1, 1, a, 1, 1, 1, b)
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
    return g
  }, [curves])
  useEffect(() => () => geo.dispose(), [geo])
  useEffect(() => (still ? undefined : playIntro(intro.current)), [still])

  const m = useMemo(() => new THREE.Object3D(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const time = useRef(3)
  useFrame(({ camera, pointer }, dt) => {
    const t = (time.current += Math.min(dt, 0.05))
    const k = intro.current
    camera.position.z = k.distance
    if (group.current) {
      const g = group.current
      g.rotation.y = still ? 0.4 : g.rotation.y + dt * 0.07 + (pointer.x * 0.0016)
      g.rotation.x += ((still ? 0.2 : 0.2 - pointer.y * 0.18) - g.rotation.x) * 0.05
    }
    nodes.forEach(({ p, size }, i) => {
      m.position.copy(p).multiplyScalar(k.spread); m.scale.setScalar(size); m.updateMatrix(); dots.current?.setMatrixAt(i, m.matrix)
    })
    if (dots.current) dots.current.instanceMatrix.needsUpdate = true
    if (lines.current) { lines.current.scale.setScalar(k.spread); (lines.current.material as THREE.LineBasicMaterial).opacity = k.links }
    for (let i = 0; i < PULSES; i++) {
      const live = i < PULSES * (0.6 + energy * 0.4)
      const u = (t * (0.16 + (i % 5) * 0.018) * (1 + energy * 0.5) + i * 0.137) % 1
      curves[(i * 5) % curves.length].getPoint(u, v)
      m.position.copy(v).multiplyScalar(k.spread)
      m.scale.setScalar(live ? 0.055 * Math.sin(Math.PI * Math.min(1, u * 1.08)) * k.links + 0.0001 : 0.0001)
      m.updateMatrix(); pulses.current?.setMatrixAt(i, m.matrix)
    }
    if (pulses.current) pulses.current.instanceMatrix.needsUpdate = true
    if (core.current) { core.current.scale.setScalar(k.core * (1 + energy * 0.12)); core.current.rotation.y = t * 0.25; core.current.rotation.z = Math.sin(t * 0.3) * 0.2 }
  })

  return (
    <group ref={group} rotation={[0.2, 0.4, 0]}>
      <group ref={core}>
        <mesh><icosahedronGeometry args={[0.46, 0]} /><meshStandardMaterial color="#ffffff" emissive="#C8C9FD" emissiveIntensity={0.28} flatShading roughness={0.35} /></mesh>
        <mesh rotation={[Math.PI / 2.3, 0, 0]}><torusGeometry args={[0.82, 0.008, 8, 96]} /><meshBasicMaterial color="#C8C9FD" /></mesh>
      </group>
      <lineSegments ref={lines} geometry={geo} frustumCulled={false}><lineBasicMaterial vertexColors transparent depthWrite={false} /></lineSegments>
      <instancedMesh ref={dots} args={[undefined, undefined, NODES]} frustumCulled={false}><sphereGeometry args={[1, 16, 16]} /><meshStandardMaterial color="#ffffff" emissive="#8F8BFF" emissiveIntensity={0.45} roughness={0.5} /></instancedMesh>
      <instancedMesh ref={pulses} args={[undefined, undefined, PULSES]} frustumCulled={false}><sphereGeometry args={[1, 12, 12]} /><meshBasicMaterial color="#ffffff" /></instancedMesh>
    </group>
  )
}

export default function CapitalScene({ energy = 0 }: { energy?: number }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [on, setOn] = useState(true)
  const still = reducedMotion()
  useEffect(() => (wrap.current ? watchVisible(wrap.current, setOn) : undefined), [])
  return (
    <div ref={wrap} className="scene" aria-hidden>
      <Canvas dpr={[1, 1.75]} frameloop={still ? 'demand' : on ? 'always' : 'never'} camera={{ position: [0, 0, 7.6], fov: 42 }} gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}>
        <ambientLight intensity={1.1} />
        <directionalLight position={[3, 5, 4]} intensity={2.4} />
        <directionalLight position={[-4, -2, 2]} intensity={0.9} color="#7C78FF" />
        <Network energy={energy} still={still} />
      </Canvas>
    </div>
  )
}
