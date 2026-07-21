import type { CSSProperties } from 'react'
import type { GanttRow } from '../types'
import { getTimelineRange } from '../utils/gantt'

interface GanttChartProps {
  rows: GanttRow[]
}

function formatDate(date?: Date): string {
  if (!date) {
    return 'N/A'
  }
  return new Intl.DateTimeFormat('es-MX', { year: 'numeric', month: 'short', day: '2-digit' }).format(date)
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

export function GanttChart({ rows }: GanttChartProps) {
  const range = getTimelineRange(rows)
  if (!range) {
    return <p>No hay información temporal suficiente para construir el Gantt.</p>
  }

  const totalMs = range.end.getTime() - range.start.getTime()
  const days = buildDays(range.start, range.end)
  const chartWidth = Math.max(days.length * 36, 900)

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

  return (
    <div className="gantt-shell">
      <div className="legend">
        <span className="legend-item">
          <span className="legend-color planned"></span> Planeado
        </span>
        <span className="legend-item">
          <span className="legend-color real"></span> Real
        </span>
      </div>

      <div className="gantt-grid">
        <div className="gantt-left">
          <div className="head-row">Work Item</div>
          {rows.map((row) => (
            <div key={`name-${row.id}`} className={`name-row ${row.kind}`}>
              <span style={{ paddingLeft: `${row.level * 16}px` }}>{row.title}</span>
            </div>
          ))}
        </div>

        <div className="gantt-right">
          <div className="timeline-header" style={{ width: `${chartWidth}px` }}>
            {days.map((day) => (
              <div key={day.toISOString()} className="day-cell">
                {new Intl.DateTimeFormat('es-MX', { month: 'short', day: '2-digit' }).format(day)}
              </div>
            ))}
          </div>

          {rows.map((row) => {
            const planned = toStyle(row.plannedStart, row.plannedEnd)
            const real = toStyle(row.realStart, row.realEnd)

            return (
              <div key={row.id} className={`timeline-row ${row.kind}`} style={{ width: `${chartWidth}px` }}>
                {planned ? (
                  <div
                    className="bar planned"
                    style={planned}
                    title={`Planeado: ${formatDate(row.plannedStart)} → ${formatDate(row.plannedEnd)}`}
                  ></div>
                ) : null}
                {real ? (
                  <div
                    className="bar real"
                    style={real}
                    title={`Real: ${formatDate(row.realStart)} → ${formatDate(row.realEnd)}`}
                  ></div>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
