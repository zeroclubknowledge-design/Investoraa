/**
 * Theatre.js timeline for the sign-in scene. Only the runtime (@theatre/core) ships;
 * the editor (@theatre/studio, AGPL) is deliberately not a dependency.
 */
import { getProject, types } from '@theatre/core'

type Key = [time: number, value: number]
const track = (name: string, keys: Key[]) => ({
  type: 'BasicKeyframedTrack', __debugName: name,
  // Handles give each segment a slow, exponential arrival.
  keyframes: keys.map(([position, value], i) => ({ id: `${name}-${i}`, position, value, connectedRight: true, handles: [0.2, 1, 0.2, 0.6], type: 'bezier' })),
})
const TRACKS = {
  spread: track('spread', [[0, 0.12], [1.9, 1]]),
  links: track('links', [[0.5, 0], [2.3, 1]]),
  distance: track('distance', [[0, 10.5], [2.4, 7.6]]),
  core: track('core', [[0, 0.3], [1.1, 1]]),
}
const state = {
  sheetsById: {
    Intro: {
      staticOverrides: { byObject: {} },
      sequence: {
        subUnitsPerUnit: 30, length: 2.4, type: 'PositionalSequence',
        tracksByObject: { Scene: { trackData: TRACKS, trackIdByPropPath: Object.fromEntries(Object.keys(TRACKS).map((k) => [JSON.stringify([k]), k])) } },
      },
    },
  },
  definitionVersion: '0.4.0',
  revisionHistory: ['investoraa-intro-1'],
}

export type Intro = { spread: number; links: number; distance: number; core: number }
export const SETTLED: Intro = { spread: 1, links: 1, distance: 7.6, core: 1 }

/** Plays the intro once, writing each frame's values into `out`. */
export function playIntro(out: Intro) {
  const sheet = getProject('Investoraa', { state }).sheet('Intro')
  const obj = sheet.object('Scene', { spread: types.number(1), links: types.number(1), distance: types.number(7.6), core: types.number(1) })
  const off = obj.onValuesChange((v) => Object.assign(out, v))
  sheet.sequence.position = 0
  void sheet.project.ready.then(() => sheet.sequence.play({ range: [0, 2.4] }))
  return () => { off(); sheet.sequence.pause() }
}
