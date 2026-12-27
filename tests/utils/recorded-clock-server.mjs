/** Loaded before the app's server in the mocked browser tests (`node --import`, playwright.config.ts). */
import { RECORDED_DAY } from '../fixtures/ssr-api/recorded-day.mjs'
import { moveClockTo } from './recorded-clock.mjs'

moveClockTo(RECORDED_DAY)
