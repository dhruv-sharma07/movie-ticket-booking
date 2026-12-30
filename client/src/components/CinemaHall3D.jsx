import { useEffect, useRef, useState } from 'react'

/**
 * Build the exact 108 seats matching server/lib/validation.js VALID_SEATS:
 * Rows A-B: 9 seats each (VIP front center)
 * Rows C-G: 18 seats each (split left 1-9 & right 10-18 with center aisle)
 */
const SEAT_SPECS = (() => {
  const list = []
  const rowZ = { A: -2.4, B: -1.1, C: 0.35, D: 1.65, E: 2.95, F: 4.25, G: 5.55 }
  const rowY = { A: 0.1, B: 0.45, C: 0.9, D: 1.38, E: 1.88, F: 2.38, G: 2.9 }

  ;['A', 'B'].forEach((row) => {
    for (let num = 1; num <= 9; num += 1) {
      const x = (num - 5) * 0.72
      list.push({ id: `${row}${num}`, row, num, x, y: rowY[row], z: rowZ[row], tier: 'premium' })
    }
  })

  ;['C', 'D', 'E', 'F', 'G'].forEach((row) => {
    for (let num = 1; num <= 18; num += 1) {
      const isLeft = num <= 9
      const offset = isLeft ? num - 10 : num - 9
      const aisle = isLeft ? -0.58 : 0.58
      const x = offset * 0.68 + aisle
      list.push({ id: `${row}${num}`, row, num, x, y: rowY[row], z: rowZ[row], tier: 'standard' })
    }
  })

  return list
})()

const CAMERA_PRESETS = {
  center: { pos: [0, 7.6, 12.6], look: [0, 1.4, -1.6] },
  front: { pos: [0, 3.6, 4.6], look: [0, 2.2, -6.2] },
  balcony: { pos: [0, 11.4, 15.6], look: [0, 1.2, -1.2] },
  pov: { pos: [0, 2.5, 2.1], look: [0, 2.4, -7.2] },
}

/**
 * CinemaHall3D — Interactive Three.js 108-seat auditorium selector.
 * Features raycast hover/click selection, drag-to-orbit, camera presets
 * (including Screen POV from the seats), curved movie-tinted IMAX screen,
 * stepped risers, and warm aisle lighting.
 */
const CinemaHall3D = ({
  backdropUrl,
  selectedSeats,
  occupiedSeats,
  onToggleSeat,
  cameraPreset = 'center',
  onUnsupported,
}) => {
  const hostRef = useRef(null)
  const [hoveredSeat, setHoveredSeat] = useState(null)

  const stateRef = useRef({
    selected: selectedSeats,
    occupied: occupiedSeats,
    onToggleSeat,
    preset: cameraPreset,
    updateColors: null,
    updatePreset: null,
    updateScreen: null,
  })

  useEffect(() => {
    stateRef.current.selected = selectedSeats
    stateRef.current.occupied = occupiedSeats
    stateRef.current.onToggleSeat = onToggleSeat
    if (stateRef.current.updateColors) stateRef.current.updateColors()
  }, [selectedSeats, occupiedSeats, onToggleSeat])

  useEffect(() => {
    stateRef.current.preset = cameraPreset
    if (stateRef.current.updatePreset) stateRef.current.updatePreset(cameraPreset)
  }, [cameraPreset])

  useEffect(() => {
    if (backdropUrl && stateRef.current.updateScreen) {
      stateRef.current.updateScreen(backdropUrl)
    }
  }, [backdropUrl])

  useEffect(() => {
    const host = hostRef.current
    const ctrl = stateRef.current
    if (!host) return undefined

    let disposed = false
    let cleanup = null

    const init = async () => {
      try {
        const THREE = await import('three')
        if (disposed || !host) return

        const canvas = document.createElement('canvas')
        canvas.className = 'w-full h-full block cursor-grab active:cursor-grabbing'
        canvas.setAttribute('aria-label', 'Interactive 3D auditorium seat map')

        const renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          powerPreference: 'high-performance',
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
        renderer.setClearColor(0x0b0705, 1)
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.12

        const rect = host.getBoundingClientRect()
        renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false)
        host.appendChild(canvas)

        const scene = new THREE.Scene()
        scene.fog = new THREE.FogExp2(0x0b0705, 0.022)

        const camera = new THREE.PerspectiveCamera(
          42,
          Math.max(1, rect.width) / Math.max(1, rect.height),
          0.1,
          80
        )

        const initPreset = CAMERA_PRESETS[stateRef.current.preset] || CAMERA_PRESETS.center
        const camPosTarget = new THREE.Vector3(...initPreset.pos)
        const camLookCurrent = new THREE.Vector3(...initPreset.look)
        const camLookTarget = new THREE.Vector3(...initPreset.look)
        camera.position.copy(camPosTarget)
        camera.lookAt(camLookCurrent)

        // Lighting
        scene.add(new THREE.AmbientLight(0xffeedd, 0.52))
        const screenGlow = new THREE.PointLight(0xff9c66, 22, 26, 1.4)
        screenGlow.position.set(0, 3.2, -5.8)
        scene.add(screenGlow)

        const ceilingLight = new THREE.DirectionalLight(0xfff1e6, 1.15)
        ceilingLight.position.set(2, 12, 8)
        scene.add(ceilingLight)

        const backRim = new THREE.PointLight(0xe85a1c, 12, 22, 1.5)
        backRim.position.set(0, 6.2, 8.2)
        scene.add(backRim)

        // Curved cinema screen
        const screenGeo = new THREE.PlaneGeometry(12.2, 5.2, 42, 1)
        const sp = screenGeo.attributes.position
        for (let i = 0; i < sp.count; i += 1) {
          const x = sp.getX(i)
          sp.setZ(i, (x / 6.1) ** 2 * 0.9)
        }
        screenGeo.computeVertexNormals()
        const screenMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0x3b2012,
          emissiveIntensity: 0.72,
          roughness: 0.25,
          metalness: 0.05,
        })
        const screenMesh = new THREE.Mesh(screenGeo, screenMat)
        screenMesh.position.set(0, 3.05, -7.2)
        scene.add(screenMesh)

        // Procedural cinema screen canvas texture (avoids TMDB CORS errors while rendering rich projection light)
        const projCanvas = document.createElement('canvas')
        projCanvas.width = 512
        projCanvas.height = 256
        const pctx = projCanvas.getContext('2d')
        const pg = pctx.createRadialGradient(256, 128, 20, 256, 128, 280)
        pg.addColorStop(0, '#fff2e2')
        pg.addColorStop(0.45, '#f08b53')
        pg.addColorStop(0.82, '#5c2612')
        pg.addColorStop(1, '#1a0c07')
        pctx.fillStyle = pg
        pctx.fillRect(0, 0, 512, 256)
        pctx.fillStyle = 'rgba(255,255,255,0.06)'
        for (let y = 0; y < 256; y += 4) pctx.fillRect(0, y, 512, 1)
        const screenTex = new THREE.CanvasTexture(projCanvas)
        screenTex.colorSpace = THREE.SRGBColorSpace
        screenMat.map = screenTex
        screenMat.emissiveMap = screenTex
        screenMat.emissive.setHex(0xffffff)
        screenMat.emissiveIntensity = 0.62
        screenMat.needsUpdate = true

        stateRef.current.updateScreen = () => {}

        // Floor & stepped auditorium risers
        const floor = new THREE.Mesh(
          new THREE.PlaneGeometry(24, 24),
          new THREE.MeshStandardMaterial({ color: 0x100b08, roughness: 0.85, metalness: 0.1 })
        )
        floor.rotation.x = -Math.PI / 2
        floor.position.set(0, -0.05, 0)
        scene.add(floor)

        const riserMat = new THREE.MeshStandardMaterial({ color: 0x18110d, roughness: 0.9, metalness: 0.08 })
        const stepLedMat = new THREE.MeshBasicMaterial({ color: 0xe85a1c, transparent: true, opacity: 0.55 })
        const riserDefs = [
          { w: 7.4, y: 0.0, z: -2.4 },
          { w: 7.4, y: 0.35, z: -1.1 },
          { w: 14.0, y: 0.8, z: 0.35 },
          { w: 14.0, y: 1.28, z: 1.65 },
          { w: 14.0, y: 1.78, z: 2.95 },
          { w: 14.0, y: 2.28, z: 4.25 },
          { w: 14.0, y: 2.8, z: 5.55 },
        ]
        const disposables = [screenGeo, screenMat, floor.geometry, floor.material, riserMat, stepLedMat]

        riserDefs.forEach((r, idx) => {
          const riserGeo = new THREE.BoxGeometry(r.w, 0.24, 1.18)
          const riser = new THREE.Mesh(riserGeo, riserMat)
          riser.position.set(0, r.y - 0.12, r.z)
          scene.add(riser)
          disposables.push(riserGeo)

          if (idx >= 2) {
            const ledGeo = new THREE.BoxGeometry(0.14, 0.04, 1.14)
            const ledL = new THREE.Mesh(ledGeo, stepLedMat)
            ledL.position.set(-0.22, r.y + 0.01, r.z)
            const ledR = new THREE.Mesh(ledGeo, stepLedMat)
            ledR.position.set(0.22, r.y + 0.01, r.z)
            scene.add(ledL, ledR)
            disposables.push(ledGeo)
          }
        })

        // Shared sculpted seat geometries (cushion + curved backrest)
        const baseGeo = new THREE.BoxGeometry(0.5, 0.16, 0.48)
        const backGeo = new THREE.BoxGeometry(0.5, 0.56, 0.13)
        const armGeo = new THREE.BoxGeometry(0.06, 0.22, 0.46)
        disposables.push(baseGeo, backGeo, armGeo)

        const armMat = new THREE.MeshStandardMaterial({ color: 0x201915, roughness: 0.45, metalness: 0.45 })
        disposables.push(armMat)

        const COLOR_AVAILABLE = 0x3b312b
        const COLOR_PREMIUM = 0x4d3a30
        const COLOR_SELECTED = 0xe85a1c
        const COLOR_BOOKED = 0x1b1715
        const COLOR_HOVER = 0xff9460

        const seatGroups = []
        const hitMeshes = []
        let hoveredId = null

        SEAT_SPECS.forEach((spec) => {
          const seatMat = new THREE.MeshStandardMaterial({
            color: spec.tier === 'premium' ? COLOR_PREMIUM : COLOR_AVAILABLE,
            roughness: 0.62,
            metalness: 0.12,
          })
          disposables.push(seatMat)

          const group = new THREE.Group()
          group.position.set(spec.x, spec.y, spec.z)

          const cushion = new THREE.Mesh(baseGeo, seatMat)
          cushion.position.set(0, 0.18, 0.04)
          cushion.userData.seatId = spec.id
          group.add(cushion)

          const backrest = new THREE.Mesh(backGeo, seatMat)
          backrest.position.set(0, 0.46, 0.22)
          backrest.rotation.x = 0.14
          backrest.userData.seatId = spec.id
          group.add(backrest)

          const leftArm = new THREE.Mesh(armGeo, armMat)
          leftArm.position.set(-0.27, 0.28, 0.02)
          const rightArm = new THREE.Mesh(armGeo, armMat)
          rightArm.position.set(0.27, 0.28, 0.02)
          group.add(leftArm, rightArm)

          scene.add(group)
          hitMeshes.push(cushion, backrest)
          seatGroups.push({ spec, group, mat: seatMat })
        })

        const paintSeats = () => {
          const sel = new Set(stateRef.current.selected)
          const occ = new Set(stateRef.current.occupied)
          seatGroups.forEach(({ spec, group, mat }) => {
            const isBooked = occ.has(spec.id)
            const isSel = sel.has(spec.id)
            const isHov = hoveredId === spec.id && !isBooked
            if (isBooked) {
              mat.color.setHex(COLOR_BOOKED)
              mat.emissive.setHex(0x000000)
              mat.emissiveIntensity = 0
              group.position.y = spec.y
            } else if (isSel) {
              mat.color.setHex(COLOR_SELECTED)
              mat.emissive.setHex(COLOR_SELECTED)
              mat.emissiveIntensity = 0.32
              group.position.y = spec.y + 0.08
            } else if (isHov) {
              mat.color.setHex(COLOR_HOVER)
              mat.emissive.setHex(COLOR_SELECTED)
              mat.emissiveIntensity = 0.18
              group.position.y = spec.y + 0.04
            } else {
              mat.color.setHex(spec.tier === 'premium' ? COLOR_PREMIUM : COLOR_AVAILABLE)
              mat.emissive.setHex(0x000000)
              mat.emissiveIntensity = 0
              group.position.y = spec.y
            }
          })
        }

        stateRef.current.updateColors = paintSeats
        paintSeats()

        // Orbit drag offsets (simple, silky, no extra OrbitControls bloat)
        let orbitAzimuth = 0
        let orbitElev = 0
        let dragging = false
        let moved = false
        let downX = 0
        let downY = 0

        const applyPreset = (name) => {
          const p = CAMERA_PRESETS[name] || CAMERA_PRESETS.center
          orbitAzimuth = 0
          orbitElev = 0
          camPosTarget.set(...p.pos)
          camLookTarget.set(...p.look)
        }
        stateRef.current.updatePreset = applyPreset

        const raycaster = new THREE.Raycaster()
        const pointer = new THREE.Vector2()

        const getHitSeat = (e) => {
          const r = canvas.getBoundingClientRect()
          pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1
          pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1
          raycaster.setFromCamera(pointer, camera)
          const hits = raycaster.intersectObjects(hitMeshes, false)
          return hits.length > 0 ? hits[0].object.userData.seatId : null
        }

        const onPointerDown = (e) => {
          dragging = true
          moved = false
          downX = e.clientX
          downY = e.clientY
        }

        const onPointerMove = (e) => {
          if (dragging) {
            const dx = e.clientX - downX
            const dy = e.clientY - downY
            if (Math.hypot(dx, dy) > 4) moved = true
            orbitAzimuth = Math.max(-0.55, Math.min(0.55, orbitAzimuth - dx * 0.004))
            orbitElev = Math.max(-2.2, Math.min(3.5, orbitElev + dy * 0.012))
            downX = e.clientX
            downY = e.clientY
            return
          }
          const seatId = getHitSeat(e)
          if (seatId !== hoveredId) {
            hoveredId = seatId
            const spec = SEAT_SPECS.find((s) => s.id === seatId)
            const booked = stateRef.current.occupied.includes(seatId)
            setHoveredSeat(
              spec ? { id: spec.id, tier: spec.tier, booked, x: e.clientX, y: e.clientY } : null
            )
            canvas.style.cursor = seatId && !booked ? 'pointer' : 'grab'
            paintSeats()
          } else if (seatId) {
            setHoveredSeat((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null))
          }
        }

        const onPointerUp = (e) => {
          if (dragging && !moved) {
            const seatId = getHitSeat(e)
            if (seatId && !stateRef.current.occupied.includes(seatId)) {
              stateRef.current.onToggleSeat(seatId)
            }
          }
          dragging = false
        }

        const onPointerLeave = () => {
          dragging = false
          hoveredId = null
          setHoveredSeat(null)
          paintSeats()
        }

        const onResize = () => {
          if (!host || disposed) return
          const r = host.getBoundingClientRect()
          const w = Math.max(1, r.width)
          const h = Math.max(1, r.height)
          camera.aspect = w / h
          camera.updateProjectionMatrix()
          renderer.setSize(w, h, false)
        }

        let rafId = 0
        const animate = () => {
          rafId = window.requestAnimationFrame(animate)
          if (document.hidden) return
          const base = CAMERA_PRESETS[stateRef.current.preset] || CAMERA_PRESETS.center
          const scale = camera.aspect < 1.15 ? 1.38 : 1
          const radius = Math.hypot(base.pos[0], base.pos[2]) * scale
          camPosTarget.set(
            Math.sin(orbitAzimuth) * radius,
            Math.max(1.8, base.pos[1] * scale + orbitElev),
            Math.cos(orbitAzimuth) * radius
          )
          camera.position.lerp(camPosTarget, 0.08)
          camLookCurrent.lerp(camLookTarget, 0.08)
          camera.lookAt(camLookCurrent)
          renderer.render(scene, camera)
        }

        canvas.addEventListener('pointerdown', onPointerDown)
        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', onPointerUp)
        canvas.addEventListener('pointerleave', onPointerLeave)
        window.addEventListener('resize', onResize)
        animate()

        cleanup = () => {
          window.cancelAnimationFrame(rafId)
          canvas.removeEventListener('pointerdown', onPointerDown)
          window.removeEventListener('pointermove', onPointerMove)
          window.removeEventListener('pointerup', onPointerUp)
          canvas.removeEventListener('pointerleave', onPointerLeave)
          window.removeEventListener('resize', onResize)
          if (screenTex) screenTex.dispose()
          disposables.forEach((d) => d.dispose && d.dispose())
          renderer.dispose()
          if (canvas.parentNode === host) host.removeChild(canvas)
        }
      } catch {
        if (onUnsupported) onUnsupported()
      }
    }

    init()

    return () => {
      disposed = true
      ctrl.updateColors = null
      ctrl.updatePreset = null
      ctrl.updateScreen = null
      if (cleanup) cleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="relative w-full h-[460px] md:h-[520px] rounded-2xl overflow-hidden border border-white/10 bg-[#0b0705]">
      <div ref={hostRef} className="w-full h-full" />

      <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between text-[12px] text-[#b6aaa0]">
        <span>Drag to orbit · Click any seat to select</span>
        <span>108 Seats · Rows A–B Front · C–G Stadium</span>
      </div>

      {hoveredSeat && (
        <div
          className="pointer-events-none fixed z-50 px-3 py-1.5 rounded-lg bg-[#140f0c]/95 border border-white/15 text-xs text-white shadow-xl"
          style={{ left: hoveredSeat.x + 14, top: hoveredSeat.y - 34 }}
        >
          <strong>Seat {hoveredSeat.id}</strong>{' '}
          <span className="text-[#b6aaa0]">
            · {hoveredSeat.tier === 'premium' ? 'Front' : 'Stadium'} ·{' '}
            {hoveredSeat.booked ? 'Booked / Held' : 'Available'}
          </span>
        </div>
      )}
    </div>
  )
}

export default CinemaHall3D
