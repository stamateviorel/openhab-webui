import { IDLE_WATTS, isNumber } from './energy-format'
import type { EnergyFlows, EnergyParticipant } from './energy-types'

export type FlowNodeKind = 'pv' | 'battery' | 'grid' | 'house' | 'consumer' | 'other'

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
  /** Radius of the bubble in px. */
  r: number
  /** Width the caption of a device bubble may use, in px. */
  captionWidth?: number
  /** The `other` node only: how many devices it folds. */
  count?: number
}

/** A device folded into the `other` bubble, listed when it is expanded. */
export interface FlowOther {
  id: string
  label: string
  watts: number | null
  stale: boolean
  participantId?: string
  profileType?: string
  controlItemName?: string
  itemName?: string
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
  /** The shared trunk and the two arms of the bus the device drops hang from, each flowing away from the house; null when no device draws power. */
  bus: { path: string; width: number; duration: number }[] | null
  /** Devices folded into the `other` node, strongest first. */
  others: FlowOther[]
}

export interface FlowInput {
  flows: EnergyFlows | null
  participants: EnergyParticipant[]
  /** Width of the drawing in px, so one unit is one screen pixel. */
  width?: number
  /** Devices at or below this value are folded into the `other` bubble: watts, or watt-hours of a period. */
  minValue?: number
  /** Most devices drawn on their own; defaults to what fits the width, see `deviceCapacity`. */
  maxDevices?: number
}

/** A device is drawn on its own only above this: watts, or watt-hours of a period. */
export const MIN_DEVICE_VALUE = 10
export const MAX_DEVICES = 6
/** Room one bubble and its caption need, in px. */
const BUBBLE_SLOT = 68

/** How many devices fit on their own next to the `other` bubble: 4 on a phone, 6 from a desktop card up. */
export function deviceCapacity(width: number): number {
  return Math.max(2, Math.min(MAX_DEVICES, Math.floor((width + 10) / BUBBLE_SLOT) - 1))
}
const MAX_DEVICE_SPACING = 112

export interface DeviceEntry {
  id: string
  value: number | null
  label: string
}

export interface DeviceGroups<T extends DeviceEntry> {
  shown: T[]
  others: T[]
  /** Summed value of the folded devices, never negative. */
  otherValue: number
}

/** A source that cannot go below zero (a PV inverter reads slightly negative at night) shows 0, not noise. */
export function clampSource(value: number | null | undefined): number | null {
  return isNumber(value) ? Math.max(0, value) : null
}

/**
 * Splits devices into the strongest ones above `min`, at most `max`, sorted by value, and the rest, which fold into one bubble.
 * A device without a reading counts as idle.
 */
export function groupDevices<T extends DeviceEntry>(devices: T[], max: number, min: number = MIN_DEVICE_VALUE): DeviceGroups<T> {
  const value = (d: T) => (isNumber(d.value) ? Math.max(0, d.value) : 0)
  const sorted = [...devices].sort((a, b) => value(b) - value(a) || a.label.localeCompare(b.label))
  const active = sorted.filter((d) => value(d) > min)
  const limit = Math.max(0, Math.floor(max))
  const shown = active.slice(0, limit)
  const others = sorted.filter((d) => !shown.includes(d))
  return { shown, others, otherValue: others.reduce((sum, d) => sum + value(d), 0) }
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
  const maxDevices = input.maxDevices ?? deviceCapacity(width)

  const house: FlowNode = {
    id: 'house',
    kind: 'house',
    label: '',
    watts: isNumber(flows?.house) ? Math.max(0, flows.house) : null,
    stale: !isNumber(flows?.house),
    x: width / 2,
    y: midY,
    maxChars: 12,
    r: NODE_RADIUS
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
      watts: clampSource(flows?.pv),
      stale: !isNumber(flows?.pv),
      x: width / 2,
      y: topY,
      maxChars: 12,
      r: NODE_RADIUS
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
      maxChars: 12,
      r: NODE_RADIUS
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
      maxChars: 12,
      r: NODE_RADIUS
    }
    nodes.push(batteryNode)
  }

  const entries = consumers.map((consumer) => {
    const flow = byId.get(consumer.id)
    return {
      id: consumer.id,
      label: consumer.label || flow?.label || consumer.id,
      value: valueOf(flow?.watts),
      stale: !flow || flow.stale || !isNumber(flow.watts),
      consumer
    }
  })
  const groups = groupDevices(entries, maxDevices, input.minValue ?? MIN_DEVICE_VALUE)
  const others: FlowOther[] = groups.others.map((e) => ({
    id: e.id,
    label: e.label,
    watts: e.value,
    stale: e.stale,
    participantId: e.consumer.id,
    profileType: e.consumer.profileType,
    controlItemName: e.consumer.controlItemName,
    itemName: e.consumer.itemName
  }))

  // one row of bubbles under a bus: the bubbles shrink with their number, and spread at most so far apart
  const bubbles = groups.shown.length + (others.length ? 1 : 0)
  const spacing = bubbles ? Math.min(MAX_DEVICE_SPACING, width / bubbles) : 0
  const radius = Math.max(18, Math.min(NODE_RADIUS - 6, Math.floor(spacing / 2) - 6))
  const busY = midY + NODE_RADIUS + 50
  const deviceY = busY + 30 + radius
  const startX = (width - spacing * bubbles) / 2 + spacing / 2
  const captionWidth = Math.max(40, Math.floor(spacing) - 4)
  const place = (index: number) => Math.round((startX + index * spacing) * 10) / 10

  groups.shown.forEach((entry, index) => {
    nodes.push({
      id: `consumer:${entry.id}`,
      kind: 'consumer',
      label: entry.label,
      watts: entry.value,
      stale: entry.stale,
      x: place(index),
      y: deviceY,
      participantId: entry.consumer.id,
      profileType: entry.consumer.profileType,
      controlItemName: entry.consumer.controlItemName,
      itemName: entry.consumer.itemName,
      maxChars: captionChars(captionWidth),
      r: radius,
      captionWidth
    })
  })
  if (others.length) {
    nodes.push({
      id: 'other',
      kind: 'other',
      label: '',
      watts: groups.otherValue,
      stale: false,
      x: place(groups.shown.length),
      y: deviceY,
      maxChars: captionChars(captionWidth),
      r: radius,
      captionWidth,
      count: others.length
    })
  }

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
  // devices hang from one trunk and a horizontal bus by short drops, so no line ever crosses another
  const minValue = input.minValue ?? MIN_DEVICE_VALUE
  const trunkTop = round(midY + NODE_RADIUS)
  const drops: FlowLink[] = []
  for (const node of nodes) {
    if ((node.kind !== 'consumer' && node.kind !== 'other') || !isNumber(node.watts) || node.watts <= minValue) continue
    drops.push({
      id: node.id,
      from: house.id,
      to: node.id,
      watts: node.watts,
      path: `M ${node.x} ${busY} V ${round(node.y - node.r)}`,
      width: strokeWidth(node.watts, maxWatts),
      duration: flowDuration(node.watts, maxWatts)
    })
  }
  links.push(...drops)
  let bus: FlowLayout['bus'] = null
  if (drops.length) {
    const xOf = (d: FlowLink) => nodes.find((n) => n.id === d.to)?.x ?? house.x
    const sumOf = (list: FlowLink[]) => list.reduce((total, d) => total + d.watts, 0)
    const part = (path: string, list: FlowLink[]) => ({
      path,
      width: strokeWidth(sumOf(list), maxWatts),
      duration: flowDuration(sumOf(list), maxWatts)
    })
    bus = [part(`M ${house.x} ${trunkTop} V ${busY}`, drops)]
    const left = drops.filter((d) => xOf(d) < house.x - 1)
    const right = drops.filter((d) => xOf(d) > house.x + 1)
    if (left.length) bus.push(part(`M ${house.x} ${busY} H ${Math.min(...left.map(xOf))}`, left))
    if (right.length) bus.push(part(`M ${house.x} ${busY} H ${Math.max(...right.map(xOf))}`, right))
  }

  const height = bubbles ? deviceY + radius + 6 + (others.length ? 58 : 44) : midY + NODE_RADIUS + 52
  return { width, height, nodes, links, bus, others }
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
