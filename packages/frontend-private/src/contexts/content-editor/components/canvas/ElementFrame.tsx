import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import type { ElementTransform } from '@content'
import {
  drag,
  nearbyGuides,
  resize,
  type GestureResult,
  type Guides,
  type Handle as GestureHandle,
} from './canvasGestures'

type Handle = GestureHandle & { cursor: string }

const HANDLES: Handle[] = [
  { dx: -1, dy: -1, cursor: 'nwse-resize' },
  { dx: 0, dy: -1, cursor: 'ns-resize' },
  { dx: 1, dy: -1, cursor: 'nesw-resize' },
  { dx: 1, dy: 0, cursor: 'ew-resize' },
  { dx: 1, dy: 1, cursor: 'nwse-resize' },
  { dx: 0, dy: 1, cursor: 'ns-resize' },
  { dx: -1, dy: 1, cursor: 'nesw-resize' },
  { dx: -1, dy: 0, cursor: 'ew-resize' },
]

const HANDLE_SIZE = 10

type Props = {
  transform: ElementTransform
  scale: number
  referenceWidth: number
  selected: boolean
  flagged: boolean
  editable: boolean
  onSelect: () => void
  others: () => readonly ElementTransform[]
  onPreview: (result: GestureResult) => void
  onCommit: (transform: ElementTransform) => void
  beginInteraction: () => () => void
}

export function ElementFrame(props: Props) {
  const { transform, scale, selected, flagged, editable, onSelect } = props
  const live = useRef(props)
  live.current = props
  const release = useRef<(() => void) | null>(null)

  useEffect(() => () => release.current?.(), [])

  const start = (event: PointerEvent<HTMLElement>, handle: Handle | null) => {
    if (!editable || event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    onSelect()
    release.current?.()
    const { pointerId, clientX: startX, clientY: startY } = event
    const origin = transform
    const others = props.others()
    const end = props.beginInteraction()
    let latest = origin
    let frame = 0

    const track = (move: globalThis.PointerEvent) => {
      if (move.pointerId !== pointerId) return
      const { scale: currentScale, referenceWidth, onPreview } = live.current
      const dx = Math.round((move.clientX - startX) / currentScale)
      const dy = Math.round((move.clientY - startY) / currentScale)
      const gesture = (guides: Guides | null) =>
        handle ? resize(origin, handle, dx, dy, referenceWidth, guides) : drag(origin, dx, dy, referenceWidth, guides)
      const free = gesture(null)
      const next = move.altKey ? free : gesture(nearbyGuides(others, free.transform, referenceWidth))
      latest = next.transform
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => onPreview(next))
    }

    const stop = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', track)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      release.current = null
      end()
    }

    const finish = (up: globalThis.PointerEvent) => {
      if (up.pointerId !== pointerId) return
      stop()
      if (!sameTransform(origin, latest)) live.current.onCommit(latest)
    }

    window.addEventListener('pointermove', track)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    release.current = stop
  }

  const handleSize = HANDLE_SIZE / scale

  return (
    <div
      style={{
        ...frameStyle,
        outline: selected ? `${2 / scale}px solid var(--color-primary)` : `${1 / scale}px dashed var(--color-border)`,
        cursor: editable ? 'move' : 'default',
      }}
      onPointerDown={event => start(event, null)}
    >
      {flagged && (
        <span style={badgeStyle(scale)} title="This element needs attention">
          !
        </span>
      )}
      {editable &&
        selected &&
        HANDLES.map(handle => (
          <div
            key={`${handle.dx}${handle.dy}`}
            style={handleStyle(handle, handleSize)}
            onPointerDown={event => start(event, handle)}
          />
        ))}
    </div>
  )
}

function sameTransform(a: ElementTransform, b: ElementTransform): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
}

function handleStyle({ dx, dy, cursor }: Handle, size: number): CSSProperties {
  return {
    position: 'absolute',
    width: size,
    height: size,
    left: `calc(${(dx + 1) * 50}% - ${size / 2}px)`,
    top: `calc(${(dy + 1) * 50}% - ${size / 2}px)`,
    cursor,
    backgroundColor: 'var(--color-bg)',
    border: `${size / HANDLE_SIZE}px solid var(--color-primary)`,
    borderRadius: '2px',
    touchAction: 'none',
  }
}

function badgeStyle(scale: number): CSSProperties {
  const size = 18 / scale
  return {
    position: 'absolute',
    top: -size / 2,
    right: -size / 2,
    width: size,
    height: size,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 12 / scale,
    fontWeight: 700,
    color: 'var(--color-bg)',
    backgroundColor: 'var(--color-primary)',
    pointerEvents: 'none',
  }
}

const frameStyle: CSSProperties = { position: 'absolute', inset: 0, touchAction: 'none' }
