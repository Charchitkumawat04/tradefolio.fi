// T-PD-31 §2: the real controls the first-run tour points at. A control registers a ref under its id; the tour's
// overlay measures it in the window. Several screens can register the same id (the bell and profile buttons are on
// every tab root): the one that is on screen is the one measured.
import { type ComponentRef, type RefObject, useEffect, useRef } from 'react'
import type { View } from 'react-native'

type Ref = RefObject<ComponentRef<typeof View> | null>

const targets = new Map<string, Set<Ref>>()

/** Put the returned ref on a native view (`collapsable={false}` on a plain View, so Android keeps it measurable). */
export function useTourTarget(id: string): Ref {
  const ref = useRef<ComponentRef<typeof View> | null>(null)
  useEffect(() => {
    const set = targets.get(id) ?? new Set<Ref>()
    targets.set(id, set)
    set.add(ref)
    return () => {
      set.delete(ref)
    }
  }, [id])
  return ref
}

export interface Measured {
  x: number
  y: number
  width: number
  height: number
}

function measure(ref: Ref): Promise<Measured | null> {
  return new Promise((resolve) => {
    const node = ref.current
    if (!node) return resolve(null)
    node.measureInWindow((x, y, width, height) => resolve({ height, width, x, y }))
  })
}

/** Every mounted control registered under `id`, measured in the window. */
export async function measureTargets(id: string): Promise<Measured[]> {
  const all = await Promise.all([...(targets.get(id) ?? [])].map(measure))
  return all.filter((m): m is Measured => m !== null)
}
