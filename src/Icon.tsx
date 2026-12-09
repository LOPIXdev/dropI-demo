const paths = {
  edit: 'M5 19l1-4L16.5 4.5a2 2 0 0 1 3 3L9 18l-4 1Zm9-12 3 3',
  check: 'm5 12.5 4.2 4.2L19 7',
  copy: 'M9 9h11v11H9z M15 9V4H4v11h5',
  trash: 'M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3',
  retry: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
}
export function Icon({ name, size = 18 }: { name: keyof typeof paths | 'more', size?: number }) {
  if (name === 'more') return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}

/** The supplied DropI mark and wordmark. */
export function Lockup({ height = 40 }: { height?: number }) {
  return <img className="lockup" src={import.meta.env.BASE_URL + 'dropi-lockup.png'} alt="DropI" width={Math.round(height * 2.208)} height={height} decoding="async" />
}

/** Ink-coloured teardrop used inside controls. Tinted by `color` through a CSS mask. */
export function Drip() {
  return <span className="drip" aria-hidden="true" />
}
