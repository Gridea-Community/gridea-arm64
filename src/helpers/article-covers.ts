// One scheduler for the current article page. The DOM owns each image's lifetime.
export function observeArticleCovers(page: HTMLElement) {
  const container = page.closest<HTMLElement>('.right-container')
  if (!container) return () => {}
  const root = container

  const pending = new Set(page.querySelectorAll<HTMLImageElement>('img[data-cover]:not([src])'))
  if (!pending.size) return () => {}

  let lastTop = root.scrollTop
  let lastTime = performance.now()
  let direction = 1
  let fast = false
  let stopped = false
  let frame = 0
  let timer = 0

  function load(image: HTMLImageElement, visible: boolean) {
    pending.delete(image)
    image.fetchPriority = visible ? 'high' : 'low'
    image.src = image.dataset.cover!
    image.decode().then(() => {
      image.classList.add('cover-ready')
    }).catch(() => {
      // Keep the reserved area empty for missing or invalid images.
    })
  }

  function update() {
    frame = 0
    if (fast || stopped) return
    const { top, bottom, height } = root.getBoundingClientRect()
    if (!height) return
    const visible: HTMLImageElement[] = []
    const nearby: HTMLImageElement[] = []
    for (const image of pending) {
      const rect = image.getBoundingClientRect()
      if (rect.bottom > top && rect.top < bottom) visible.push(image)
      else if (rect.bottom > top - height * (direction > 0 ? 0.5 : 1.5)
        && rect.top < bottom + height * (direction > 0 ? 1.5 : 0.5)) nearby.push(image)
    }
    for (const image of visible) load(image, true)
    for (const image of nearby) load(image, false)
    if (!pending.size) stop()
  }

  function schedule() {
    if (!frame && !fast && !stopped) frame = requestAnimationFrame(update)
  }

  function settle() {
    window.clearTimeout(timer)
    fast = false
    schedule()
  }

  function scroll() {
    const now = performance.now()
    const delta = root.scrollTop - lastTop
    if (!delta) return
    const previous = direction
    const wasFast = fast
    direction = Math.sign(delta)
    // Bound the first interval after a pause so a large jump is detected immediately.
    fast = Math.abs(delta) / Math.max(1, Math.min(50, now - lastTime)) > 1.5
    lastTop += delta
    lastTime = now
    if (wasFast || previous !== direction) schedule()
    window.clearTimeout(timer)
    timer = window.setTimeout(settle, 100)
  }

  function stop() {
    stopped = true
    observer.disconnect()
    resize.disconnect()
    root.removeEventListener('scroll', scroll)
    root.removeEventListener('scrollend', settle)
    window.clearTimeout(timer)
    cancelAnimationFrame(frame)
  }

  const observer = new IntersectionObserver(schedule, { root })
  const resize = new ResizeObserver(schedule)
  resize.observe(root)
  // Loaded rows remain sentinels so slow scrolling keeps the lookahead moving.
  for (const image of page.querySelectorAll('.post-container')) observer.observe(image)
  root.addEventListener('scroll', scroll, { passive: true })
  root.addEventListener('scrollend', settle)
  schedule()
  return stop
}
