// Tapping the Reality Check logo in the header brings the Check screen
// back to its home state: empty box and Today's flexes.

type Listener = () => void
const listeners = new Set<Listener>()

export function onGoHome(fn: Listener) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function goHome() {
  listeners.forEach((fn) => fn())
}
