// Tiny client-side stores shared by the toaster and the header cart badge.
// Kept dependency-free: a value, a set of listeners, and useSyncExternalStore in the components.

type Listener = () => void

function createStore<T>(initial: T) {
  let value = initial
  const listeners = new Set<Listener>()
  return {
    get: () => value,
    set(next: T) {
      value = next
      listeners.forEach((l) => l())
    },
    subscribe(l: Listener) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
}

export type Toast = {
  id: number
  kind: "success" | "error" | "info"
  title: string
  body?: string
  action?: { href: string; label: string }
}

export const toastStore = createStore<Toast[]>([])
let nextToastId = 1

function push(kind: Toast["kind"], title: string, body?: string, action?: Toast["action"]) {
  const id = nextToastId++
  // Newest on top; keep the stack short.
  toastStore.set([{ id, kind, title, body, action }, ...toastStore.get()].slice(0, 4))
  setTimeout(() => dismissToast(id), kind === "error" ? 8000 : 4500)
}

export const dismissToast = (id: number) => toastStore.set(toastStore.get().filter((t) => t.id !== id))

export const toast = {
  success: (title: string, body?: string, action?: Toast["action"]) => push("success", title, body, action),
  error: (title: string, body?: string, action?: Toast["action"]) => push("error", title, body, action),
  info: (title: string, body?: string, action?: Toast["action"]) => push("info", title, body, action),
}

/** Item count shown in the header; updated optimistically by add-to-cart and the cart page. */
export const cartCountStore = createStore(0)
export const bumpCartCount = (delta: number) => cartCountStore.set(Math.max(0, cartCountStore.get() + delta))
