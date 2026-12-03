import { describe, expect, it } from 'vitest'
import {
  findActiveCue,
  parseCaptionRequest,
  parseJson3,
  translatedTrackUrl,
  type Cue,
} from './timedtext'

// Shape mirrors a real `fmt=json3` response from youtube.com/api/timedtext:
// a window-definition event with no `segs`, caption events whose text is
// split across `segs`, and whitespace-only `aAppend` events.
const json3Response = {
  wireMagic: 'pb3',
  pens: [{}],
  wsWinStyles: [{}, { mhModeHint: 2, juJustifCode: 0, sdScrollDir: 3 }],
  wpWinPositions: [
    {},
    { apPoint: 6, ahHorPos: 20, avVerPos: 100, rcRows: 2, ccCols: 40 },
  ],
  events: [
    {
      tStartMs: 0,
      dDurationMs: 1222240,
      id: 1,
      wpWinPosId: 1,
      wsWinStyleId: 1,
    },
    {
      tStartMs: 43015,
      dDurationMs: 3207,
      wWinId: 1,
      segs: [{ utf8: 'Throughout the conference,\nI kept track' }],
    },
    {
      tStartMs: 45000,
      dDurationMs: 1200,
      wWinId: 1,
      aAppend: 1,
      segs: [{ utf8: '\n' }],
    },
    {
      tStartMs: 46246,
      dDurationMs: 2507,
      wWinId: 1,
      segs: [
        { utf8: 'important', acAsrConf: 0 },
        { utf8: ' for my', tOffsetMs: 400, acAsrConf: 0 },
        { utf8: ' presentation.', tOffsetMs: 900, acAsrConf: 0 },
      ],
    },
  ],
}

describe('parseJson3', () => {
  it('turns caption events into timed cues and skips non-text events', () => {
    expect(parseJson3(json3Response)).toEqual([
      {
        startMs: 43015,
        endMs: 46222,
        text: 'Throughout the conference, I kept track',
      },
      { startMs: 46246, endMs: 48753, text: 'important for my presentation.' },
    ])
  })

  it('returns no cues for an empty or malformed response', () => {
    expect(parseJson3({})).toEqual([])
    expect(parseJson3(null)).toEqual([])
    expect(parseJson3({ events: 'nope' })).toEqual([])
  })
})

describe('findActiveCue', () => {
  const cues: Cue[] = [
    { startMs: 1000, endMs: 3000, text: 'first' },
    { startMs: 5000, endMs: 9000, text: 'second' },
    // Auto-generated tracks overlap: the next line starts before this ends.
    { startMs: 8000, endMs: 12000, text: 'third' },
  ]

  it.each([
    [999, undefined],
    [1000, 'first'],
    [2999, 'first'],
    [3000, undefined], // end is exclusive
    [4000, undefined], // gap between lines
    [6000, 'second'],
    [8500, 'third'], // overlap: the line that started last wins
    [11999, 'third'],
    [12000, undefined],
  ])('at %ims shows %s', (timeMs, expected) => {
    expect(findActiveCue(cues, timeMs)?.text).toBe(expected)
  })
})

// Trimmed version of the URL the YouTube player requests when CC is on. The
// `pot`/`signature` params are what make it work, so they must survive.
const playerUrl =
  'https://www.youtube.com/api/timedtext?v=iG9CE55wbtY&ei=abc&caps=asr' +
  '&expire=1795977995&sparams=ip,ipbits,expire,v,ei,caps&signature=SIG' +
  '&key=yt8&lang=ru&fmt=json3&c=WEB&pot=POT'

describe('parseCaptionRequest', () => {
  it("recognises the player's caption request for a track", () => {
    expect(parseCaptionRequest(playerUrl)).toEqual({
      videoId: 'iG9CE55wbtY',
      lang: 'ru',
      kind: '',
      url: playerUrl,
    })
  })

  it('records the auto-generated (asr) kind', () => {
    expect(parseCaptionRequest(playerUrl + '&kind=asr')?.kind).toBe('asr')
  })

  it.each([
    ['an already-translated track', playerUrl + '&tlang=fr'],
    ['another YouTube endpoint', 'https://www.youtube.com/api/stats/qoe?v=x'],
    ['another host', 'https://example.com/api/timedtext?v=x&lang=en'],
    ['a request with no lang', 'https://www.youtube.com/api/timedtext?v=x'],
    ['a request with no video', 'https://www.youtube.com/api/timedtext?lang=en'],
    ['a non-URL entry', 'data:'],
  ])('ignores %s', (_label, url) => {
    expect(parseCaptionRequest(url)).toBeNull()
  })
})

describe('translatedTrackUrl', () => {
  it('asks for the same track translated, keeping the signed params', () => {
    const url = new URL(translatedTrackUrl(playerUrl.replace('&fmt=json3', ''), 'fr'))
    expect(url.origin + url.pathname).toBe('https://www.youtube.com/api/timedtext')
    expect(url.searchParams.get('tlang')).toBe('fr')
    expect(url.searchParams.get('fmt')).toBe('json3')
    expect(url.searchParams.get('lang')).toBe('ru')
    expect(url.searchParams.get('v')).toBe('iG9CE55wbtY')
    expect(url.searchParams.get('pot')).toBe('POT')
    expect(url.searchParams.get('signature')).toBe('SIG')
  })
})
