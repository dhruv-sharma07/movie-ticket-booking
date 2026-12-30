const BackgroundGlow = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 -z-10"
    style={{
      background:
        'radial-gradient(ellipse 65% 40% at 70% 0%, rgba(232,90,28,0.12), transparent 65%)',
    }}
  />
)

export default BackgroundGlow
