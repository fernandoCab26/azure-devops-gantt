import { useMemo, useState, type CSSProperties } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, Minus, Plus } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import type { GanttRow } from '../types'
import { getTimelineRange } from '../utils/gantt'

interface GanttChartProps {
  rows: GanttRow[]
  sprintStart?: Date
  sprintEnd?: Date
}

function formatDate(date?: Date): string {
  if (!date) {
    return 'N/A'
  }
  return new Intl.DateTimeFormat('es-MX', { year: 'numeric', month: 'short', day: '2-digit' }).format(date)
}

function formatHours(hours?: number): string {
  if (hours === undefined) {
    return 'N/A'
  }
  return `${hours.toFixed(2)} h`
}

function formatMilestoneTooltipDate(date?: Date): string {
  if (!date) {
    return ''
  }
  return new Intl.DateTimeFormat('es-MX', { year: 'numeric', month: 'long', day: '2-digit' }).format(date)
}

function isSameDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  )
}

function buildDays(start: Date, end: Date): Date[] {
  const days: Date[] = []
  const cursor = new Date(start)
  cursor.setHours(0, 0, 0, 0)
  const endFloor = new Date(end)
  endFloor.setHours(0, 0, 0, 0)

  while (cursor <= endFloor) {
    days.push(new Date(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }

  return days
}

export function GanttChart({ rows, sprintStart, sprintEnd }: GanttChartProps) {
  const dayWidth = 36
  const [itemColWidth, setItemColWidth] = useState(320)
  const [expandedParents, setExpandedParents] = useState<Set<string>>(new Set())

  const parentByItem = useMemo(() => {
    const map = new Map<string, string | undefined>()
    rows.forEach((row) => {
      map.set(row.workItemId, row.parentWorkItemId)
    })
    return map
  }, [rows])

  const childrenByItem = useMemo(() => {
    const map = new Map<string, number>()
    rows.forEach((row) => {
      if (!row.parentWorkItemId) {
        return
      }
      map.set(row.parentWorkItemId, (map.get(row.parentWorkItemId) ?? 0) + 1)
    })
    return map
  }, [rows])

  const visibleRows = useMemo(
    () =>
      rows.filter((row) => {
        let parentId = row.parentWorkItemId
        while (parentId) {
          if (!expandedParents.has(parentId)) {
            return false
          }
          parentId = parentByItem.get(parentId)
        }
        return true
      }),
    [expandedParents, parentByItem, rows],
  )

  const range = getTimelineRange(rows)
  if (!range) {
    return <p className="text-sm text-muted-foreground">No hay información temporal suficiente para construir el Gantt.</p>
  }

  const totalMs = range.end.getTime() - range.start.getTime()
  const days = buildDays(range.start, range.end)
  const chartWidth = days.length * dayWidth

  const toStyle = (start?: Date, end?: Date): CSSProperties | null => {
    if (!start || !end || end.getTime() <= start.getTime()) {
      return null
    }
    const left = ((start.getTime() - range.start.getTime()) / totalMs) * 100
    const width = ((end.getTime() - start.getTime()) / totalMs) * 100
    return {
      left: `${left}%`,
      width: `${Math.max(width, 0.8)}%`,
    }
  }

  const toMilestoneStyle = (date?: Date): CSSProperties | null => {
    if (!date) {
      return null
    }
    const left = ((date.getTime() - range.start.getTime()) / totalMs) * 100
    return { left: `${left}%` }
  }

  const gridColumns = `72px 92px ${itemColWidth}px 84px 84px`
  const leftPanelWidth = 72 + 92 + itemColWidth + 84 + 84
  const sprintStartStyle = toMilestoneStyle(sprintStart)
  const sprintEndStyle = toMilestoneStyle(sprintEnd)

  const toggleParent = (workItemId: string) => {
    setExpandedParents((current) => {
      const next = new Set(current)
      if (next.has(workItemId)) {
          next.delete(workItemId)
      } else {
          next.add(workItemId)
      }
      return next
    })
  }

  return (
    <div className="rounded-xl border bg-card text-card-foreground">
      <div className="flex items-center justify-between border-b p-3 text-xs text-muted-foreground">
          <div>
            <span className="mr-4 inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded bg-blue-600"></span> Planeado
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded bg-emerald-600"></span> Real
            </span>
            <span className="ml-4 inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded bg-violet-500"></span> Inicio Sprint
            </span>
            <span className="inline-flex items-center gap-2 ml-3">
              <span className="h-2.5 w-2.5 rounded bg-fuchsia-500"></span> Fin Sprint
            </span>
          </div>
          <div className="inline-flex items-center gap-2">
            <span>Item</span>
            <button
              type="button"
              className="rounded border p-1 hover:bg-muted"
              onClick={() => setItemColWidth((value) => Math.max(220, value - 40))}
              title="Reducir ancho de columna Item"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="rounded border p-1 hover:bg-muted"
              onClick={() => setItemColWidth((value) => Math.min(560, value + 40))}
              title="Aumentar ancho de columna Item"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
      </div>

      <div className="max-h-[calc(100vh-260px)] max-w-full overflow-auto">
          <div className="grid w-max min-w-full" style={{ gridTemplateColumns: `${leftPanelWidth}px ${chartWidth}px` }}>
            <div className="sticky left-0 z-20 border-r bg-card">
              <div
                className="sticky top-0 z-30 grid h-11 items-center border-b bg-card px-3 text-xs font-medium text-muted-foreground"
                style={{ gridTemplateColumns: gridColumns }}
              >
                <span>ID</span>
                <span>Type</span>
                <span>Item</span>
                <span>Plan</span>
                <span>Real</span>
              </div>
              {visibleRows.map((row) => (
                <div
                  key={`name-${row.id}`}
                  className="grid h-11 items-center border-b px-3 text-xs"
                  style={{ gridTemplateColumns: gridColumns }}
                >
                  <a
                    href={row.workItemUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium hover:underline"
                  >
                    {row.workItemId}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <span className="text-muted-foreground">{row.itemType}</span>
                  <span className={`${row.kind === 'parent' ? 'font-semibold' : ''} truncate`} title={row.title}>
                    <span className="inline-flex items-center gap-2" style={{ paddingLeft: `${row.level * 14}px` }}>
                      {childrenByItem.get(row.workItemId) ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 hover:underline"
                          onClick={() => toggleParent(row.workItemId)}
                        >
                          {expandedParents.has(row.workItemId) ? (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                          )}
                        </button>
                      ) : null}
                      <Avatar name={row.assignedTo} />
                      <span className="truncate">{row.title}</span>
                    </span>
                  </span>
                  <span>{formatHours(row.plannedHours)}</span>
                  <span>{formatHours(row.realHours)}</span>
                </div>
              ))}
            </div>

            <div>
              <div className="sticky top-0 z-20 flex h-11 border-b bg-card text-[10px] text-muted-foreground relative" style={{ width: `${chartWidth}px` }}>
                {sprintStartStyle ? (
                  <div
                    className="pointer-events-none absolute inset-y-0 border-l-2 border-violet-500"
                    style={sprintStartStyle}
                    title={`Inicio de sprint: ${formatMilestoneTooltipDate(sprintStart)}`}
                  ></div>
                ) : null}
                {sprintEndStyle ? (
                  <div
                    className="pointer-events-none absolute inset-y-0 border-l-2 border-fuchsia-500"
                    style={sprintEndStyle}
                    title={`Fin de sprint: ${formatMilestoneTooltipDate(sprintEnd)}`}
                  ></div>
                ) : null}
                {days.map((day) => (
                  <div
                    key={day.toISOString()}
                    className={`border-r px-1 py-2 ${
                      sprintStart && isSameDay(day, sprintStart)
                        ? 'bg-violet-100 text-violet-700'
                        : sprintEnd && isSameDay(day, sprintEnd)
                          ? 'bg-fuchsia-100 text-fuchsia-700'
                          : ''
                    }`}
                    style={{ width: `${dayWidth}px`, minWidth: `${dayWidth}px` }}
                    title={
                      sprintStart && isSameDay(day, sprintStart)
                        ? `Inicio de sprint: ${formatMilestoneTooltipDate(sprintStart)}`
                        : sprintEnd && isSameDay(day, sprintEnd)
                          ? `Fin de sprint: ${formatMilestoneTooltipDate(sprintEnd)}`
                          : undefined
                    }
                  >
                    {new Intl.DateTimeFormat('es-MX', { month: 'short', day: '2-digit' }).format(day)}
                  </div>
                ))}
              </div>

              {visibleRows.map((row) => {
                const planned = toStyle(row.plannedStart, row.plannedEnd)
                const real = toStyle(row.realStart, row.realEnd)
                const fallbackReal = row.kind === 'task' && row.realHours === undefined ? toStyle(row.realStart, row.plannedEnd) : null
                const useGrayReal = row.kind === 'task' && row.realHours === undefined

                return (
                  <div
                    key={row.id}
                    className="relative h-11 border-b"
                    style={{
                      width: `${chartWidth}px`,
                      backgroundImage: 'linear-gradient(to right, rgb(248 250 252) 1px, transparent 1px)',
                      backgroundSize: `${dayWidth}px 100%`,
                    }}
                  >
                    {sprintStartStyle ? (
                      <div className="pointer-events-none absolute inset-y-0 border-l border-violet-500/70" style={sprintStartStyle}></div>
                    ) : null}
                    {sprintEndStyle ? (
                      <div className="pointer-events-none absolute inset-y-0 border-l border-fuchsia-500/70" style={sprintEndStyle}></div>
                    ) : null}
                    {planned ? (
                      <div
                        className="absolute top-1.5 h-3 rounded bg-blue-600"
                        style={planned}
                        title={`Planeado: ${formatDate(row.plannedStart)} → ${formatDate(row.plannedEnd)} (${formatHours(row.plannedHours)})`}
                      ></div>
                    ) : null}
                    {real || fallbackReal ? (
                      <div
                        className={`absolute top-6 h-3 rounded ${useGrayReal ? 'bg-slate-400' : 'bg-emerald-600'}`}
                        style={real ?? fallbackReal ?? undefined}
                        title={`Real: ${formatDate(row.realStart)} → ${formatDate(row.realEnd)} (${formatHours(row.realHours)})`}
                      ></div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
      </div>
    </div>
  )
}
