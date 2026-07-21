import type { GanttParentNode, GanttRow } from '../types'

function minDate(values: Array<Date | undefined>): Date | undefined {
  const valid = values.filter((value): value is Date => Boolean(value))
  if (valid.length === 0) {
    return undefined
  }
  return new Date(Math.min(...valid.map((date) => date.getTime())))
}

function maxDate(values: Array<Date | undefined>): Date | undefined {
  const valid = values.filter((value): value is Date => Boolean(value))
  if (valid.length === 0) {
    return undefined
  }
  return new Date(Math.max(...valid.map((date) => date.getTime())))
}

export function buildGanttRows(parents: GanttParentNode[]): GanttRow[] {
  const rows: GanttRow[] = []
  const sortedParents = [...parents].sort((left, right) => left.title.localeCompare(right.title))

  sortedParents.forEach((parent) => {
    const plannedStarts = parent.tasks.map((task) => task.start)
    const plannedEnds = parent.tasks.map((task) => task.plannedEnd)
    const realEnds = parent.tasks.map((task) => task.realEnd)
    const parentStart = minDate(plannedStarts)
    const parentPlannedEnd = maxDate(plannedEnds)
    const parentRealEnd = maxDate(realEnds)

    rows.push({
      id: `parent-${parent.id}`,
      title: parent.title,
      level: 0,
      kind: 'parent',
      plannedStart: parentStart,
      plannedEnd: parentPlannedEnd,
      realStart: parentStart,
      realEnd: parentRealEnd,
    })

    parent.tasks
      .slice()
      .sort((left, right) => left.start.getTime() - right.start.getTime())
      .forEach((task) => {
        rows.push({
          id: `task-${task.id}`,
          parentId: `parent-${parent.id}`,
          title: `${task.id} - ${task.title}`,
          level: 1,
          kind: 'task',
          plannedStart: task.start,
          plannedEnd: task.plannedEnd,
          realStart: task.start,
          realEnd: task.realEnd,
          state: task.state,
        })
      })
  })

  return rows
}

export function getTimelineRange(rows: GanttRow[]): { start: Date; end: Date } | null {
  const starts = rows
    .flatMap((row) => [row.plannedStart, row.realStart])
    .filter((value): value is Date => Boolean(value))
  const ends = rows
    .flatMap((row) => [row.plannedEnd, row.realEnd])
    .filter((value): value is Date => Boolean(value))

  if (starts.length === 0 || ends.length === 0) {
    return null
  }

  const startMs = Math.min(...starts.map((item) => item.getTime()))
  const endMs = Math.max(...ends.map((item) => item.getTime()))
  const oneDay = 24 * 60 * 60 * 1000
  return {
    start: new Date(startMs - oneDay),
    end: new Date(endMs + oneDay),
  }
}
