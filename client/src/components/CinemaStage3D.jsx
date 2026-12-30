import { useEffect, useRef, useState } from 'react'

/**
 * CinemaStage3D — Purposeful lazy-loaded Three.js hero stage.
 * Renders a subtly curved cinema projection screen mounted in a dark-anodized
 * brushed aluminum bezel with warm projector amber rim lighting and floor bounce.
 * Gracefully keeps the crisp 4K HTML backdrop when WebGL is unavailable,
 * on reduced motion, or while the texture loads.
 */
const CinemaStage3D = ({ backdropUrl, title, className = '' }) => {
  const hostRef = useRef(null)
  const [glReady, setGlReady] = useState(false)
  const textureRef = useRef({ setUrl: null })

  useEffect(() => {
    const host = hostRef.current
    const texCtrl = textureRef.current
    if (!host) return undefined

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) return undefined

    let disposed = false
    let cleanup = null

    const init = async () => {
      try {
        const THREE = await import('three')
        if (disposed || !host) return

        const canvas = document.createElement('canvas')
        canvas.className = 'w-full h-full block'
        canvas.setAttribute('aria-hidden', 'true')

        const renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        })
        const maxDpr = Math.min(window.devicePixelRatio || 1, 1.75)
        renderer.setPixelRatio(maxDpr)
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.08

        const rect = host.getBoundingClientRect()
        renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false)
        host.appendChild(canvas)

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(
          34,
          Math.max(1, rect.width) / Math.max(1, rect.height),
          0.1,
          50
        )
        camera.position.set(0, 0.25, 6.9)

        // Subtle warm cinema lighting (one key, one warm amber rim, soft cool fill)
        const ambient = new THREE.AmbientLight(0xffe8d6, 0.55)
        scene.add(ambient)

        const keyLight = new THREE.DirectionalLight(0xfff1e2, 1.65)
        keyLight.position.set(-2.5, 3.8, 5.2)
        scene.add(keyLight)

        const rimLight = new THREE.PointLight(0xe85a1c, 16, 18, 1.6)
        rimLight.position.set(0, -1.6, 2.8)
        scene.add(rimLight)

        const stageGroup = new THREE.Group()
        scene.add(stageGroup)

        // Build curved cinema screen geometry (cylinder arc facing camera)
        const arcWidth = 6.2
        const arcHeight = 3.48
        const segX = 48
        const segY = 1
        const curveDepth = 0.55

        const screenGeo = new THREE.PlaneGeometry(arcWidth, arcHeight, segX, segY)
        const pos = screenGeo.attributes.position
        for (let i = 0; i < pos.count; i += 1) {
          const x = pos.getX(i)
          const t = x / (arcWidth / 2)
          pos.setZ(i, (t * t) * curveDepth)
        }
        screenGeo.computeVertexNormals()

        const screenMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.28,
          metalness: 0.05,
          emissive: 0x1a0c06,
          emissiveIntensity: 0.35,
        })

        const screenMesh = new THREE.Mesh(screenGeo, screenMat)
        stageGroup.add(screenMesh)

        // Anodized dark bezel slightly behind screen
        const bezelGeo = new THREE.PlaneGeometry(arcWidth + 0.22, arcHeight + 0.2, segX, segY)
        const bPos = bezelGeo.attributes.position
        for (let i = 0; i < bPos.count; i += 1) {
          const x = bPos.getX(i)
          const t = x / ((arcWidth + 0.22) / 2)
          bPos.setZ(i, (t * t) * (curveDepth + 0.04) - 0.08)
        }
        bezelGeo.computeVertexNormals()

        const bezelMat = new THREE.MeshStandardMaterial({
          color: 0x1d1612,
          roughness: 0.35,
          metalness: 0.82,
        })
        const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat)
        stageGroup.add(bezelMesh)

        // Subtle reflective floor plane beneath screen
        const floorGeo = new THREE.PlaneGeometry(14, 7)
        const floorMat = new THREE.MeshStandardMaterial({
          color: 0x0f0906,
          roughness: 0.24,
          metalness: 0.72,
          transparent: true,
          opacity: 0.52,
        })
        const floorMesh = new THREE.Mesh(floorGeo, floorMat)
        floorMesh.rotation.x = -Math.PI / 2
        floorMesh.position.y = -2.18
        floorMesh.position.z = 1.6
        stageGroup.add(floorMesh)

        // Warm projection bounce bar along screen bottom
        const barGeo = new THREE.BoxGeometry(5.6, 0.035, 0.06)
        const barMat = new THREE.MeshBasicMaterial({
          color: 0xff8b4f,
          transparent: true,
          opacity: 0.55,
        })
        const barMesh = new THREE.Mesh(barGeo, barMat)
        barMesh.position.set(0, -1.86, 0.25)
        stageGroup.add(barMesh)

        // Texture loader with CORS support
        const loader = new THREE.TextureLoader()
        loader.setCrossOrigin('anonymous')
        let activeTexture = null

        const loadBackdrop = (url) => {
          if (!url || disposed) return
          loader.load(
            url,
            (tex) => {
              if (disposed) {
                tex.dispose()
                return
              }
              tex.colorSpace = THREE.SRGBColorSpace
              tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
              if (activeTexture) activeTexture.dispose()
              activeTexture = tex
              screenMat.map = tex
              screenMat.emissiveMap = tex
              screenMat.emissive.setHex(0xffffff)
              screenMat.emissiveIntensity = 0.26
              screenMat.needsUpdate = true
              setGlReady(true)
            },
            undefined,
            () => {
              // Keep HTML poster fallback visible if remote image denies CORS
              setGlReady(false)
            }
          )
        }

        texCtrl.setUrl = loadBackdrop
        if (backdropUrl) loadBackdrop(backdropUrl)

        // Pointer + scroll damped parallax
        let targetRotY = 0
        let targetRotX = 0.04
        let isVisible = true
        let rafId = 0

        const onPointerMove = (e) => {
          const r = host.getBoundingClientRect()
          if (r.width <= 0 || r.height <= 0) return
          const nx = ((e.clientX - r.left) / r.width) * 2 - 1
          const ny = ((e.clientY - r.top) / r.height) * 2 - 1
          targetRotY = Math.max(-0.18, Math.min(0.18, nx * 0.14))
          targetRotX = Math.max(-0.08, Math.min(0.1, 0.03 + ny * 0.06))
        }

        const onPointerLeave = () => {
          targetRotY = 0
          targetRotX = 0.04
        }

        const onResize = () => {
          if (!host || disposed) return
          const r = host.getBoundingClientRect()
          const w = Math.max(1, r.width)
          const h = Math.max(1, r.height)
          camera.aspect = w / h
          camera.position.z = w < 640 ? 9.2 : 6.9
          camera.updateProjectionMatrix()
          renderer.setSize(w, h, false)
        }

        const io = new IntersectionObserver(
          (entries) => {
            isVisible = entries.some((entry) => entry.isIntersecting)
          },
          { threshold: 0.05 }
        )
        io.observe(host)

        const clock = new THREE.Clock()
        const animate = () => {
          rafId = window.requestAnimationFrame(animate)
          if (!isVisible || document.hidden) return
          const elapsed = clock.getElapsedTime()
          stageGroup.rotation.y += (targetRotY - stageGroup.rotation.y) * 0.06
          stageGroup.rotation.x += (targetRotX - stageGroup.rotation.x) * 0.06
          stageGroup.position.y = Math.sin(elapsed * 0.45) * 0.04
          renderer.render(scene, camera)
        }

        onResize()
        host.addEventListener('pointermove', onPointerMove)
        host.addEventListener('pointerleave', onPointerLeave)
        window.addEventListener('resize', onResize)
        animate()

        cleanup = () => {
          window.cancelAnimationFrame(rafId)
          io.disconnect()
          host.removeEventListener('pointermove', onPointerMove)
          host.removeEventListener('pointerleave', onPointerLeave)
          window.removeEventListener('resize', onResize)
          if (activeTexture) activeTexture.dispose()
          screenGeo.dispose()
          screenMat.dispose()
          bezelGeo.dispose()
          bezelMat.dispose()
          floorGeo.dispose()
          floorMat.dispose()
          barGeo.dispose()
          barMat.dispose()
          renderer.dispose()
          if (canvas.parentNode === host) host.removeChild(canvas)
        }
      } catch {
        setGlReady(false)
      }
    }

    init()

    return () => {
      disposed = true
      texCtrl.setUrl = null
      if (cleanup) cleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Swap movie texture without recreating WebGL context
  useEffect(() => {
    if (backdropUrl && textureRef.current.setUrl) {
      textureRef.current.setUrl(backdropUrl)
    }
  }, [backdropUrl])

  return (
    <div ref={hostRef} className={`relative w-full h-full overflow-hidden ${className}`}>
      {backdropUrl && (
        <img
          src={backdropUrl}
          alt={title || 'Featured film'}
          fetchPriority="high"
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
            glReady ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        />
      )}
    </div>
  )
}

export default CinemaStage3D
