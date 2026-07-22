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
  const sortedParents = [...parents].sort((left, right) => {
    if (left.id === 'sin-padre' && right.id !== 'sin-padre') {
      return -1
    }
    if (right.id === 'sin-padre' && left.id !== 'sin-padre') {
      return 1
    }
    return left.title.localeCompare(right.title)
  })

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
      workItemId: parent.id,
      itemType: parent.workItemType,
      assignedTo: parent.assignedTo,
      plannedStart: parentStart,
      plannedEnd: parentPlannedEnd,
      realStart: parentStart,
      realEnd: parentRealEnd,
      plannedHours:
        parentStart && parentPlannedEnd
          ? roundHours((parentPlannedEnd.getTime() - parentStart.getTime()) / (60 * 60 * 1000))
          : undefined,
      realHours:
        parentStart && parentRealEnd
          ? roundHours((parentRealEnd.getTime() - parentStart.getTime()) / (60 * 60 * 1000))
          : undefined,
    })

    const childrenByParent = new Map<string, typeof parent.tasks>()
    parent.tasks.forEach((task) => {
      const bucket = childrenByParent.get(task.parentId) ?? []
      bucket.push(task)
      childrenByParent.set(task.parentId, bucket)
    })

    const appendChildren = (parentWorkItemId: string, level: number) => {
      const children = (childrenByParent.get(parentWorkItemId) ?? [])
        .slice()
        .sort((left, right) => {
          const leftIsBug = left.workItemType.toLowerCase() === 'bug'
          const rightIsBug = right.workItemType.toLowerCase() === 'bug'
          if (leftIsBug !== rightIsBug) {
            return leftIsBug ? 1 : -1
          }
          return left.start.getTime() - right.start.getTime()
        })
      children.forEach((task) => {
        rows.push({
          id: `task-${task.id}`,
          title: task.title,
          level,
          kind: 'task',
          workItemId: task.id,
          itemType: task.workItemType,
          assignedTo: task.assignedTo,
          parentWorkItemId: task.parentId,
          plannedStart: task.start,
          plannedEnd: task.plannedEnd,
          realStart: task.start,
          realEnd: task.realEnd,
          plannedHours: task.originalEstimate ? roundHours(task.originalEstimate) : undefined,
          realHours: task.completedWork ? roundHours(task.completedWork) : undefined,
          state: task.state,
        })
        appendChildren(task.id, level + 1)
      })
    }

    appendChildren(parent.id, 1)
  })

  return rows
}

function roundHours(hours: number): number {
  return Math.round(hours * 100) / 100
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
