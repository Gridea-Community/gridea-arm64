// Site mutations and output generation share one queue in the main process.
let tail: Promise<unknown> = Promise.resolve()

export function siteOperation<T>(operation: () => T | Promise<T>): Promise<T> {
  const result = tail.then(operation)
  tail = result.catch(() => {})
  return result
}
