import type { AzureIteration, AzureProject, AzureTeam, GanttParentNode, GanttTaskNode } from '../types'

interface AzureListResponse<T> {
  value: T[]
}

interface WorkItemRelation {
  rel?: string
  source?: { id: number }
  target?: { id: number }
}

interface WorkItemRef {
  id: number
  fields: Record<string, unknown>
  relations?: Array<{ rel?: string; url?: string }>
}

interface BatchResponse {
  value: WorkItemRef[]
}

interface SprintWorkItemsResponse {
  value?: WorkItemRelation[]
  workItemRelations?: WorkItemRelation[]
}

const ROOT_PARENT_TYPES = new Set(['user story', 'feature'])
const CHILD_TYPES = new Set(['task', 'bug'])

export class AzureDevOpsClient {
  private readonly organization: string
  private readonly authHeader: string

  constructor(organization: string, pat: string) {
    this.organization = organization.trim()
    this.authHeader = `Basic ${btoa(`:${pat}`)}`
  }

  private get baseUrl(): string {
    return `https://dev.azure.com/${encodeURIComponent(this.organization)}`
  }

  private async request<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: this.authHeader,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
    if (!response.ok) {
      const body = await response.text()
      throw new Error(`Azure DevOps API ${response.status}: ${body || response.statusText}`)
    }
    return (await response.json()) as T
  }

  async getProjects(): Promise<AzureProject[]> {
    const data = await this.request<AzureListResponse<AzureProject>>(
      `${this.baseUrl}/_apis/projects?api-version=7.1-preview.4`,
    )
    return data.value
  }

  async getTeams(project: string): Promise<AzureTeam[]> {
    const encodedProject = encodeURIComponent(project)
    const data = await this.request<AzureListResponse<AzureTeam>>(
      `${this.baseUrl}/_apis/projects/${encodedProject}/teams?api-version=7.1-preview.3`,
    )
    return data.value
  }

  async getIterations(project: string, team: string): Promise<AzureIteration[]> {
    const encodedProject = encodeURIComponent(project)
    const encodedTeam = encodeURIComponent(team)
    const data = await this.request<AzureListResponse<AzureIteration>>(
      `${this.baseUrl}/${encodedProject}/${encodedTeam}/_apis/work/teamsettings/iterations?api-version=7.1-preview.1`,
    )
    return data.value
  }

  async getSprintHierarchy(project: string, team: string, iterationId: string): Promise<GanttParentNode[]> {
    const encodedProject = encodeURIComponent(project)
    const encodedTeam = encodeURIComponent(team)
    const encodedIteration = encodeURIComponent(iterationId)
    const relationData = await this.request<SprintWorkItemsResponse>(
      `${this.baseUrl}/${encodedProject}/${encodedTeam}/_apis/work/teamsettings/iterations/${encodedIteration}/workitems?api-version=7.1-preview.1`,
      { method: 'GET' },
    )
    const relations = this.extractSprintRelations(relationData)

    const relationIds = relations
      .flatMap((relation) => [relation.source?.id, relation.target?.id])
      .filter((value): value is number => typeof value === 'number')
    const uniqueIds = Array.from(new Set(relationIds))

    if (uniqueIds.length === 0) {
      return []
    }

    const fields = [
      'System.Id',
      'System.Title',
      'System.WorkItemType',
      'System.AssignedTo',
      'System.State',
      'System.CreatedDate',
      'Microsoft.VSTS.Common.ActivatedDate',
      'Microsoft.VSTS.Scheduling.OriginalEstimate',
      'Microsoft.VSTS.Scheduling.CompletedWork',
      'Microsoft.VSTS.Common.ClosedDate',
    ]

    const cache = new Map<number, WorkItemRef>()
    await this.loadWorkItems(uniqueIds, fields, cache)
    await this.loadMissingParents(fields, cache)

    const taskItems = Array.from(cache.values()).filter(
      (item) => CHILD_TYPES.has(String(item.fields['System.WorkItemType'] ?? '').toLowerCase()),
    )

    const grouped = new Map<string, GanttParentNode>()
    const unresolved = new Set<number>()

    taskItems.forEach((item) => {
      const rootParent = this.resolveRootParentItem(item, cache)
      if (!rootParent) {
        unresolved.add(item.id)
        return
      }
      const parentNode = grouped.get(String(rootParent.id)) ?? {
        id: String(rootParent.id),
        title: String(rootParent.fields['System.Title'] ?? `Work Item ${rootParent.id}`),
        workItemType: String(rootParent.fields['System.WorkItemType'] ?? 'Parent'),
        assignedTo: this.parseAssignedTo(rootParent.fields['System.AssignedTo']) ?? undefined,
        tasks: [],
      }
      const directParentId = this.resolveDirectParentId(item, cache) ?? parentNode.id
      parentNode.tasks.push(this.toTaskNode(item, String(directParentId), parentNode.title))
      grouped.set(parentNode.id, parentNode)
    })

    if (unresolved.size > 0) {
      const unresolvedTasks: GanttTaskNode[] = []
      unresolved.forEach((itemId) => {
        const task = cache.get(itemId)
        if (task) {
          unresolvedTasks.push(this.toTaskNode(task, 'sin-padre', 'Sin padre válido (User Story/Bug/Feature)'))
        }
      })
      grouped.set('sin-padre', {
        id: 'sin-padre',
        title: 'Sin padre',
        workItemType: 'Sin padre',
        tasks: unresolvedTasks,
      })
    }

    return Array.from(grouped.values()).sort((left, right) => {
      if (left.id === 'sin-padre' && right.id !== 'sin-padre') {
        return -1
      }
      if (right.id === 'sin-padre' && left.id !== 'sin-padre') {
        return 1
      }
      return left.title.localeCompare(right.title)
    })
  }

  private async loadWorkItems(ids: number[], fields: string[], cache: Map<number, WorkItemRef>): Promise<void> {
    const chunkSize = 200
    for (let start = 0; start < ids.length; start += chunkSize) {
      const chunk = ids.slice(start, start + chunkSize)
      const withFields = await this.request<BatchResponse>(
        `${this.baseUrl}/_apis/wit/workitemsbatch?api-version=7.1-preview.1`,
        {
          method: 'POST',
          body: JSON.stringify({
            ids: chunk,
            fields,
          }),
        },
      )

      const withRelations = await this.request<BatchResponse>(
        `${this.baseUrl}/_apis/wit/workitemsbatch?api-version=7.1-preview.1`,
        {
          method: 'POST',
          body: JSON.stringify({
            ids: chunk,
            '$expand': 'relations',
          }),
        },
      )

      const byIdWithRelations = new Map<number, WorkItemRef>()
      withRelations.value.forEach((item) => {
        byIdWithRelations.set(item.id, item)
      })

      withFields.value.forEach((item) => {
        const relations = byIdWithRelations.get(item.id)?.relations
        cache.set(item.id, {
          ...item,
          relations,
        })
      })
    }
  }

  private extractSprintRelations(response: SprintWorkItemsResponse): WorkItemRelation[] {
    if (Array.isArray(response.value)) {
      return response.value
    }
    if (Array.isArray(response.workItemRelations)) {
      return response.workItemRelations
    }
    throw new Error('La respuesta del sprint no contiene una colección de relaciones de Work Items.')
  }

  private async loadMissingParents(fields: string[], cache: Map<number, WorkItemRef>): Promise<void> {
    while (true) {
      const missing = new Set<number>()
      cache.forEach((item) => {
        const linkedIds = [this.getDirectParentId(item), ...this.getRelatedIds(item)].filter(
          (value): value is number => typeof value === 'number',
        )
        linkedIds.forEach((linkedId) => {
          if (!cache.has(linkedId)) {
            missing.add(linkedId)
          }
        })
      })
      if (missing.size === 0) {
        return
      }
      await this.loadWorkItems(Array.from(missing), fields, cache)
    }
  }

  private resolveRootParentItem(item: WorkItemRef, cache: Map<number, WorkItemRef>): WorkItemRef | null {
    const visited = new Set<number>()
    let pointer = this.getDirectParentId(item)

    while (pointer && !visited.has(pointer)) {
      visited.add(pointer)
      const parent = cache.get(pointer)
      if (!parent) {
        return null
      }
      const type = String(parent.fields['System.WorkItemType'] ?? '').toLowerCase()
      if (ROOT_PARENT_TYPES.has(type)) {
        return parent
      }
      const relatedRootId = this.getRelatedIds(parent).find((candidateId) => {
        const candidate = cache.get(candidateId)
        if (!candidate) {
          return false
        }
        const candidateType = String(candidate.fields['System.WorkItemType'] ?? '').toLowerCase()
        return ROOT_PARENT_TYPES.has(candidateType)
      })
      if (relatedRootId) {
        return cache.get(relatedRootId) ?? null
      }
      pointer = this.getDirectParentId(parent)
    }

    const relatedId = this.getRelatedIds(item).find((candidateId) => {
      const candidate = cache.get(candidateId)
      if (!candidate) {
        return false
      }
      const type = String(candidate.fields['System.WorkItemType'] ?? '').toLowerCase()
      return ROOT_PARENT_TYPES.has(type)
    })
    return relatedId ? cache.get(relatedId) ?? null : null
  }

  private resolveDirectParentId(item: WorkItemRef, cache: Map<number, WorkItemRef>): number | null {
    const directParentId = this.getDirectParentId(item)
    if (directParentId) {
      return directParentId
    }
    const itemType = String(item.fields['System.WorkItemType'] ?? '').toLowerCase()
    if (itemType === 'bug') {
      const bugParent = this.getRelatedIds(item).find((candidateId) => {
        const candidate = cache.get(candidateId)
        if (!candidate) {
          return false
        }
        const candidateType = String(candidate.fields['System.WorkItemType'] ?? '').toLowerCase()
        return candidateType === 'feature' || candidateType === 'user story'
      })
      if (bugParent) {
        return bugParent
      }
    }
    return null
  }

  private getRelatedIds(item: WorkItemRef): number[] {
    return (item.relations ?? [])
      .filter((relation) => typeof relation.rel === 'string' && relation.rel.toLowerCase().includes('related'))
      .map((relation) => {
        if (!relation.url) {
          return null
        }
        const parts = relation.url.split('/')
        const idText = parts[parts.length - 1]
        const parsed = Number.parseInt(idText, 10)
        return Number.isNaN(parsed) ? null : parsed
      })
      .filter((value): value is number => typeof value === 'number')
  }

  private getDirectParentId(item: WorkItemRef): number | null {
    const relation = item.relations?.find((value) => value.rel === 'System.LinkTypes.Hierarchy-Reverse')
    if (!relation?.url) {
      return null
    }
    const parts = relation.url.split('/')
    const idText = parts[parts.length - 1]
    const parsed = Number.parseInt(idText, 10)
    return Number.isNaN(parsed) ? null : parsed
  }

  private toTaskNode(item: WorkItemRef, parentId: string, parentTitle: string): GanttTaskNode {
    const taskId = String(item.id)
    const title = String(item.fields['System.Title'] ?? `Task ${taskId}`)
    const activated = this.parseDate(item.fields['Microsoft.VSTS.Common.ActivatedDate'])
    const created = this.parseDate(item.fields['System.CreatedDate'])
    const closed = this.parseDate(item.fields['Microsoft.VSTS.Common.ClosedDate'])
    const start = activated ?? created

    if (!start) {
      throw new Error(`La tarea ${taskId} no tiene Activated Date ni Created Date.`)
    }

    const originalEstimate = this.parseNumber(item.fields['Microsoft.VSTS.Scheduling.OriginalEstimate'])
    const completedWork = this.parseNumber(item.fields['Microsoft.VSTS.Scheduling.CompletedWork'])
    const plannedEnd =
      originalEstimate && originalEstimate > 0
        ? new Date(start.getTime() + originalEstimate * 60 * 60 * 1000)
        : undefined
    const realEnd =
      completedWork && completedWork > 0
        ? new Date(start.getTime() + completedWork * 60 * 60 * 1000)
        : (closed ?? undefined)

    return {
      id: taskId,
      title,
      parentId,
      parentTitle,
      workItemType: String(item.fields['System.WorkItemType'] ?? 'Item'),
      assignedTo: this.parseAssignedTo(item.fields['System.AssignedTo']) ?? undefined,
      start,
      plannedEnd,
      realEnd,
      originalEstimate: originalEstimate ?? undefined,
      completedWork: completedWork ?? undefined,
      state: String(item.fields['System.State'] ?? ''),
    }
  }

  private parseDate(raw: unknown): Date | null {
    if (typeof raw !== 'string') {
      return null
    }
    const date = new Date(raw)
    return Number.isNaN(date.getTime()) ? null : date
  }

  private parseNumber(raw: unknown): number | null {
    if (typeof raw === 'number') {
      return raw
    }
    if (typeof raw === 'string' && raw.trim() !== '') {
      const parsed = Number(raw)
      return Number.isNaN(parsed) ? null : parsed
    }
    return null
  }

  private parseAssignedTo(raw: unknown): string | null {
    if (!raw) {
      return null
    }
    if (typeof raw === 'string') {
      return raw
    }
    if (typeof raw === 'object' && raw !== null) {
      const candidate = raw as { displayName?: unknown; uniqueName?: unknown; name?: unknown }
      if (typeof candidate.displayName === 'string' && candidate.displayName.trim() !== '') {
        return candidate.displayName
      }
      if (typeof candidate.name === 'string' && candidate.name.trim() !== '') {
        return candidate.name
      }
      if (typeof candidate.uniqueName === 'string' && candidate.uniqueName.trim() !== '') {
        return candidate.uniqueName
      }
    }
    return null
  }
}
