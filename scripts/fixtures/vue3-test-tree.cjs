// Test-only component traversal for the native Vue 3 renderer. Never packaged.
module.exports = function installTestTree() {
 const el = document.querySelector('#app')
 const instance = el?.__vue_app__?._container?._vnode?.component
 if (!instance) return
 const proxies = new WeakSet()
 function children(vnode, result = []) {
  if (!vnode || typeof vnode !== 'object') return result
  if (vnode.component) {
   if (vnode.component.proxy) result.push(instrument(vnode.component))
   else children(vnode.component.subTree, result)
   return result
  }
  if (vnode.suspense?.activeBranch) children(vnode.suspense.activeBranch, result)
  if (Array.isArray(vnode.children)) for (const child of vnode.children) children(child, result)
  return result
 }
 function instrument(component) {
  if (!proxies.has(component)) {
   proxies.add(component)
   Object.defineProperty(component.ctx, '$children', { configurable: true, get: () => children(component.subTree) })
  }
  return component.proxy
 }
 Object.defineProperty(el, '__vue__', { configurable: true, get: () => instrument(instance) })
}
