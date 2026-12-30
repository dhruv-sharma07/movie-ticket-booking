const Loading = ({ text = 'Loading...', subtitle = 'Please wait a moment.' }) => (
  <div className="min-h-[60vh] w-full flex flex-col items-center justify-center px-6 py-24 text-center">
    <div className="w-10 h-10 rounded-full border-2 border-[#e85a1c]/25 border-t-[#e85a1c] animate-spin" />
    <h2 className="mt-6 text-xl font-semibold tracking-tight">{text}</h2>
    {subtitle && <p className="mt-2 text-sm text-[#8a7d73] max-w-sm">{subtitle}</p>}
  </div>
)

export default Loading
