// The big number on the dark panel. A long one gets smaller, so it stays on one line.
// The panel needs the class "@container".
export default function HeroAmount({ children: text }) {
  return (
    <p className="mt-1 font-display font-bold leading-tight whitespace-nowrap" style={{ fontSize: `min(clamp(2.75rem, 8cqw, 3.75rem), calc(100cqw / ${text.length * 0.64}))` }}>{text}</p>
  )
}
