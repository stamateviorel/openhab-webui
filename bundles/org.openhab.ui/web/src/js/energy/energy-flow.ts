import { IDLE_WATTS, isNumber } from './energy-format'
import type { EnergyFlows, EnergyParticipant } from './energy-types'

export type FlowNodeKind = 'pv' | 'battery' | 'grid' | 'house' | 'consumer'

export interface FlowNode {
  id: string
  kind: FlowNodeKind
  label: string
  watts: number | null
  /** Battery state of charge in percent, when the core reports one. */
  soc?: number | null
  stale: boolean
  x: number
  y: number
  /** Consumers only: the participant id, the profile and the Items to read the state from or open. */
  participantId?: string
  profileType?: string
  controlItemName?: string
  itemName?: string
  /** Largest caption that fits under the node, in characters. */
  maxChars: number
}

export interface FlowLink {
  id: string
  from: string
  to: string
  /** Magnitude in watts, always positive: the direction is `from` -> `to`. */
  watts: number
  path: string
  /** Stroke width in px. */
  width: number
  /** Seconds one dash takes to travel the line: faster for more power. */
  duration: number
}

export interface FlowLayout {
  width: number
  height: number
  nodes: FlowNode[]
  links: FlowLink[]
}

export interface FlowInput {
  flows: EnergyFlows | null
  participants: EnergyParticipant[]
  /** Width of the drawing in px, so one unit is one screen pixel. */
  width?: number
}

export const VIEW_WIDTH = 360
export const NODE_RADIUS = 40
const MIN_WIDTH = 2
const MAX_WIDTH = 9
const MIN_DURATION = 0.8
const MAX_DURATION = 4

/** Stroke width for a flow: grows with the square root of the share of the strongest flow. */
export function strokeWidth(watts: number, maxWatts: number): number {
  const share = maxWatts > 0 ? Math.min(1, Math.abs(watts) / maxWatts) : 0
  return Math.round((MIN_WIDTH + (MAX_WIDTH - MIN_WIDTH) * Math.sqrt(share)) * 10) / 10
}

/** Seconds per dash cycle: a strong flow runs fast, a weak one crawls. */
export function flowDuration(watts: number, maxWatts: number): number {
  const share = maxWatts > 0 ? Math.min(1, Math.abs(watts) / maxWatts) : 0
  return Math.round((MAX_DURATION - (MAX_DURATION - MIN_DURATION) * Math.sqrt(share)) * 100) / 100
}

/** x positions for `count` nodes spread over a row of the view. */
export function rowPositions(count: number, width: number = VIEW_WIDTH, margin: number = NODE_RADIUS + 6): number[] {
  if (count <= 0) return []
  if (count === 1) return [width / 2]
  const step = (width - 2 * margin) / (count - 1)
  return Array.from({ length: count }, (_, i) => margin + i * step)
}

function curve(a: FlowNode, b: FlowNode): string {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  // start and end at the circle edges so the arrows do not run under the nodes
  const ux = dx / len
  const uy = dy / len
  const x1 = a.x + ux * NODE_RADIUS
  const y1 = a.y + uy * NODE_RADIUS
  const x2 = b.x - ux * NODE_RADIUS
  const y2 = b.y - uy * NODE_RADIUS
  return `M ${round(x1)} ${round(y1)} L ${round(x2)} ${round(y2)}`
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

/** Characters of a 12 px caption that fit into `px`. */
export function captionChars(px: number): number {
  return Math.max(6, Math.floor(px / 6.6))
}

/** Shortens text to `max` characters with an ellipsis. */
export function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, Math.max(1, max - 1)) + '…' : text
}

/** What a consumer's Item state says in a word: `On`, `Off`, a mode or a setpoint. Empty when there is nothing to say. */
export function consumerChip(state: string | null | undefined, profileType?: string): string {
  const text = String(state ?? '').trim()
  if (!text || text === 'NULL' || text === 'UNDEF' || text === '-') return ''
  if (text === 'ON') return 'On'
  if (text === 'OFF') return 'Off'
  if (profileType === 'mode') return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase()
  return text
}

/**
 * Lays out the site: PV on top, grid and battery either side of the house in the middle, consumers in rows below.
 * Pure geometry plus the sign convention; the component only renders it.
 *
 * Signs: grid positive = export, pv positive = producing, battery positive = charging, consumers positive = consuming.
 */
export function layoutFlows(input: FlowInput): FlowLayout {
  const { flows, participants } = input
  const width = input.width ?? VIEW_WIDTH
  const providers = participants.filter((p) => p.type === 'provider')
  const consumers = participants.filter((p) => p.type === 'consumer')
  const roles = new Set(providers.map((p) => String(p.role ?? '').toLowerCase()))
  const has = (role: string) => roles.has(role)

  const byId = new Map((flows?.participants ?? []).map((p) => [p.id, p]))
  const nodes: FlowNode[] = []
  const links: FlowLink[] = []

  const edge = NODE_RADIUS + 6
  const topY = has('pv') ? 62 : 24
  const midY = topY + (has('pv') ? 118 : 36)
  const rowStep = 140
  const firstConsumerY = midY + 146
  const maxPerRow = Math.max(2, Math.floor((width - 4) / (2 * NODE_RADIUS + 6)))
  const consumerRows = Math.ceil(consumers.length / maxPerRow)
  const perRow = consumers.length ? Math.ceil(consumers.length / consumerRows) : 1
  const captionPx = Math.min(112, perRow > 1 ? (width - 2 * edge) / (perRow - 1) - 6 : 112)

  const house: FlowNode = {
    id: 'house',
    kind: 'house',
    label: '',
    watts: isNumber(flows?.house) ? flows.house : null,
    stale: !isNumber(flows?.house),
    x: width / 2,
    y: midY,
    maxChars: 12
  }
  nodes.push(house)

  let pvNode: FlowNode | undefined
  let gridNode: FlowNode | undefined
  let batteryNode: FlowNode | undefined

  if (has('pv')) {
    pvNode = {
      id: 'pv',
      kind: 'pv',
      label: '',
      watts: valueOf(flows?.pv),
      stale: !isNumber(flows?.pv),
      x: width / 2,
      y: topY,
      maxChars: 12
    }
    nodes.push(pvNode)
  }
  if (has('grid')) {
    gridNode = {
      id: 'grid',
      kind: 'grid',
      label: '',
      watts: valueOf(flows?.grid),
      stale: !isNumber(flows?.grid),
      x: edge,
      y: midY,
      maxChars: 12
    }
    nodes.push(gridNode)
  }
  if (has('battery')) {
    batteryNode = {
      id: 'battery',
      kind: 'battery',
      label: '',
      watts: valueOf(flows?.battery),
      soc: batterySoc(flows, participants),
      stale: !isNumber(flows?.battery),
      x: width - edge,
      y: midY,
      maxChars: 12
    }
    nodes.push(batteryNode)
  }

  consumers.forEach((consumer, index) => {
    const row = Math.floor(index / perRow)
    const inRow = Math.min(perRow, consumers.length - row * perRow)
    const x = rowPositions(inRow, width, edge)[index - row * perRow]
    const flow = byId.get(consumer.id)
    nodes.push({
      id: `consumer:${consumer.id}`,
      kind: 'consumer',
      label: consumer.label || flow?.label || consumer.id,
      watts: valueOf(flow?.watts),
      stale: !flow || flow.stale || !isNumber(flow.watts),
      x,
      y: firstConsumerY + row * rowStep,
      participantId: consumer.id,
      profileType: consumer.profileType,
      controlItemName: consumer.controlItemName,
      itemName: consumer.itemName,
      maxChars: captionChars(captionPx)
    })
  })

  const magnitudes = nodes.map((n) => Math.abs(n.watts ?? 0))
  const maxWatts = Math.max(1000, ...magnitudes)

  function addLink(id: string, a: FlowNode | undefined, b: FlowNode | undefined, watts: number | null) {
    if (!a || !b || !isNumber(watts) || Math.abs(watts) < IDLE_WATTS) return
    const [from, to] = watts >= 0 ? [a, b] : [b, a]
    links.push({
      id,
      from: from.id,
      to: to.id,
      watts: Math.abs(watts),
      path: curve(from, to),
      width: strokeWidth(watts, maxWatts),
      duration: flowDuration(watts, maxWatts)
    })
  }

  // positive reads a -> b: pv produces into the house, the grid exports away from it, the battery charges from it
  addLink('pv', pvNode, house, pvNode?.watts ?? null)
  addLink('grid', house, gridNode, gridNode?.watts ?? null)
  addLink('battery', house, batteryNode, batteryNode?.watts ?? null)
  for (const node of nodes) {
    if (node.kind === 'consumer') addLink(node.id, house, node, node.watts)
  }

  const height = consumers.length ? firstConsumerY + (consumerRows - 1) * rowStep + NODE_RADIUS + 52 : midY + NODE_RADIUS + 52
  return { width, height, nodes, links }
}

/** Mean state of charge of the batteries that report one, or null. */
export function batterySoc(flows: EnergyFlows | null, participants: EnergyParticipant[]): number | null {
  const byId = new Map((flows?.participants ?? []).map((p) => [p.id, p]))
  const socs = participants
    .filter((p) => p.type === 'provider' && String(p.role).toLowerCase() === 'battery')
    .map((p) => byId.get(p.id)?.soc)
    .filter(isNumber)
  return socs.length ? socs.reduce((a, b) => a + b, 0) / socs.length : null
}

function valueOf(value: number | null | undefined): number | null {
  return isNumber(value) ? value : null
}

/** Item names whose state changes should refresh the picture. */
export function involvedItems(participants: EnergyParticipant[]): string[] {
  const names = new Set<string>()
  for (const p of participants) {
    if (p.type === 'provider') {
      names.add(p.itemName)
      if (p.socItemName) names.add(p.socItemName)
    } else if (p.measureItemName) {
      names.add(p.measureItemName)
    }
  }
  names.delete('')
  return [...names]
}
