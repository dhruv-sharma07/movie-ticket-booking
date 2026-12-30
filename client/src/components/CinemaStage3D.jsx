import { useEffect, useRef, useState } from 'react'

/**
 * CinemaStage3D — Crisp 4K Cinema Projection Stage.
 * Renders the high-res TMDB backdrop on a pointer-tilted curved-feel stage
 * (using native <img> so TMDB images load crisply with zero CORS errors),
 * framed inside a brushed dark bezel with warm projector-amber floor glow.
 */
const CinemaStage3D = ({ backdropUrl, title, className = '' }) => {
  const stageRef = useRef(null)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 })

  useEffect(() => {
    const el = stageRef.current
    if (!el) return undefined
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined

    const onMove = (e) => {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) return
      const nx = (e.clientX - r.left) / r.width
      const ny = (e.clientY - r.top) / r.height
      setTilt({
        ry: (nx - 0.5) * 6,
        rx: (0.5 - ny) * 4.5,
        gx: nx * 100,
        gy: ny * 100,
      })
    }

    const onLeave = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 })

    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return (
    <div
      ref={stageRef}
      className={`relative w-full h-full overflow-hidden bg-[#0c0806] ${className}`}
      style={{ perspective: '1400px' }}
    >
      <div
        className="w-full h-full relative transition-transform duration-300 ease-out"
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(1.03)`,
          transformStyle: 'preserve-3d',
        }}
      >
        {backdropUrl && (
          <img
            src={backdropUrl}
            alt={title || 'Featured film'}
            fetchPriority="high"
            className="w-full h-full object-cover"
          />
        )}

        {/* Dynamic projector sheen following pointer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,214,175,0.16), transparent 45%)`,
          }}
        />

        {/* Subtle dark vignette + bottom amber floor bounce */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(12,8,6,0.18) 0%, transparent 28%, transparent 72%, rgba(12,8,6,0.72) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-3/4 h-[3px] rounded-full bg-gradient-to-r from-transparent via-[#ff9460] to-transparent opacity-70"
        />
      </div>
    </div>
  )
}

export default CinemaStage3D
