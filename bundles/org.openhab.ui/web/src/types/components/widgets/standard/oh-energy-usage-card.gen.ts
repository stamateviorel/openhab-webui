// note: this file is generated and should not be edited by hand

import { guardConfig, guardComponent, type ConfigGuardFn } from '@/types/widget-ts-template'
import {
  EnergyPeriod
} from '../common.gen.ts'


export enum Series {
  fromSolar = 'fromSolar',
  fromBattery = 'fromBattery',
  fromGrid = 'fromGrid',
  toGrid = 'toGrid',
  toBattery = 'toBattery'
}

export interface Config {
  title?: string
  footer?: string
  noBorder?: boolean
  noShadow?: boolean
  outline?: boolean
  energyPeriod?: EnergyPeriod
  serviceId?: string
  series?: Series
  height?: number
}
export interface Component {
  component: 'oh-energy-usage-card'
  config: Config
}

export const isConfig: ConfigGuardFn<Config> = (config: unknown): config is Config => {
  return guardConfig<Config>(config, isConfig.validationFn)
}

export const isComponent = (component: unknown, defaultConfig?: Config): component is Component => {
  return guardComponent<Component, Config>('oh-energy-usage-card', component, isConfig, defaultConfig)
}

export {
  EnergyPeriod
}
