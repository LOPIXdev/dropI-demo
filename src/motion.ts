// The signature Drop motion: after the local write has committed, the DropI mark falls from the
// button onto the water line under "Your drops", opens one elliptical ripple, and the timeline node
// answers. The animation runs independently of saving.
const SETTLE_MS = 1300
const landing = new Map<string, number>()
export function expectLanding(id: string) {
  const now = performance.now()
  for (const [key, at] of landing) {
    if (now - at > SETTLE_MS) landing.delete(key)
  }
  landing.set(id, now)
}

export function clearMotion() {
  landing.clear()
  for (const node of document.querySelectorAll('.droplet, .ripple')) {
    for (const animation of node.getAnimations()) animation.cancel()
    node.remove()
  }
}
/** How long ago this capture landed, while its settle animation may still be running. */
export function landingAge(id: string) {
  const at = landing.get(id)
  if (at === undefined) return undefined
  const age = performance.now() - at
  if (age > SETTLE_MS) { landing.delete(id); return undefined }
  return Math.round(age)
}

export const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
let flying = 0

function layer(className: string, x: number, y: number) {
  const node = document.createElement('div')
  node.className = className
  node.setAttribute('aria-hidden', 'true')
  node.style.left = x + 'px'
  node.style.top = y + 'px'
  document.body.append(node)
  return node
}

function ring(x: number, y: number) {
  const node = layer('ripple', x, y)
  node.innerHTML = '<svg width="260" height="44" viewBox="0 0 260 44"><ellipse cx="130" cy="22" rx="128" ry="20" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>'
  return node
}

export function releaseDrop(button: HTMLElement | null, origin = button?.getBoundingClientRect()) {
  if (prefersReducedMotion() || typeof Element.prototype.animate !== 'function' || !button || !origin || flying >= 4) return
  const surface = document.querySelector<HTMLElement>('[data-landing]')
  if (!surface) return
  const x = origin.left + origin.width / 2
  const y0 = origin.top + origin.height * 0.3
  const rect = surface.getBoundingClientRect()
  const y1 = Math.min(Math.max(rect.top, y0 + 24), window.innerHeight - 20)
  const dy = y1 - y0
  const fall = Math.round(Math.min(480, 280 + dy * 0.5))
  const land = Math.round(fall * 0.9)
  flying++

  // 1. The button compresses and releases.
  button.animate([
    { transform: 'scale(1)' }, { transform: 'scale(.955)', offset: .32 }, { transform: 'scale(1.015)', offset: .7 }, { transform: 'scale(1)' },
  ], { duration: 240, easing: 'ease-out' })

  // 2. The mark falls straight down, accelerating, and narrows as it meets the surface.
  const drop = layer('droplet', x, y0)
  const flight = drop.animate([
    { transform: 'translate(-50%,-50%) scale(.7)', opacity: 0, easing: 'cubic-bezier(.2,.7,.3,1)' },
    { transform: `translate(-50%,-50%) translateY(${dy * .05}px) scale(1)`, opacity: 1, offset: .14, easing: 'cubic-bezier(.5,0,.9,.55)' },
    { transform: `translate(-50%,-50%) translateY(${dy}px) scale(.7,.9)`, opacity: 1, offset: .9 },
    { transform: `translate(-50%,-50%) translateY(${dy + 5}px) scale(.3,.5)`, opacity: 0 },
  ], { duration: fall, fill: 'forwards' })

  // 3. Landing, on the same timeline: one wide ripple spreads along the surface, a fainter one follows,
  // and the timeline's origin node answers once.
  ;[[0, .8, 1], [150, .42, 1.45]].forEach(([extra, strength, spread]) => {
    const node = ring(x, rect.top + 0.5)
    node.animate([
      { transform: 'translate(-50%,-50%) scale(.08)', opacity: strength },
      { transform: `translate(-50%,-50%) scale(${spread * 1.5})`, opacity: 0 },
    ], { duration: 820, delay: land + extra, easing: 'cubic-bezier(.15,.6,.3,1)', fill: 'both' }).finished.then(() => node.remove(), () => node.remove())
  })
  document.querySelector<HTMLElement>('[data-pool]')?.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.55)', offset: .35 }, { transform: 'scale(1)' }],
    { duration: 460, delay: land + 260, easing: 'ease-out' })

  flight.finished.then(() => drop.remove(), () => drop.remove()).finally(() => { flying-- })
}
