import { describe, expect, it } from 'vitest'
import type { CaptionRequest, Cue } from './timedtext'
import { TranslatedTracks } from './translated-tracks'

function track(videoId: string, lang: string, kind = ''): CaptionRequest {
  return {
    videoId,
    lang,
    kind,
    url: `https://www.youtube.com/api/timedtext?v=${videoId}&lang=${lang}`,
  }
}

const russianCues: Cue[] = [{ startMs: 0, endMs: 1000, text: 'from ru' }]
const englishCues: Cue[] = [{ startMs: 0, endMs: 1000, text: 'from en' }]

describe('TranslatedTracks', () => {
  it('serves the cues of a fetched track for its video only', () => {
    const tracks = new TranslatedTracks()
    expect(tracks.begin(track('vid1', 'ru'))).toBe(true)
    tracks.complete(track('vid1', 'ru'), russianCues)

    expect(tracks.cuesFor('vid1')).toEqual(russianCues)
    expect(tracks.cuesFor('vid2')).toEqual([])
  })

  it('does not refetch a track that is loading or loaded', () => {
    const tracks = new TranslatedTracks()
    tracks.begin(track('vid1', 'ru'))
    expect(tracks.begin(track('vid1', 'ru'))).toBe(false)

    tracks.complete(track('vid1', 'ru'), russianCues)
    expect(tracks.begin(track('vid1', 'ru'))).toBe(false)
  })

  it('fetches again when the viewer switches to another track', () => {
    const tracks = new TranslatedTracks()
    tracks.begin(track('vid1', 'en'))
    tracks.complete(track('vid1', 'en'), englishCues)

    expect(tracks.begin(track('vid1', 'en', 'asr'))).toBe(true)
    expect(tracks.begin(track('vid1', 'ru'))).toBe(true)
  })

  it('ignores a slow fetch for a track the viewer already switched away from', () => {
    const tracks = new TranslatedTracks()
    tracks.begin(track('vid1', 'ru'))
    tracks.begin(track('vid1', 'en'))
    tracks.complete(track('vid1', 'en'), englishCues)
    tracks.complete(track('vid1', 'ru'), russianCues)

    expect(tracks.cuesFor('vid1')).toEqual(englishCues)
  })

  it('keeps showing the previous track until the new one arrives', () => {
    const tracks = new TranslatedTracks()
    tracks.begin(track('vid1', 'ru'))
    tracks.complete(track('vid1', 'ru'), russianCues)
    tracks.begin(track('vid1', 'en'))

    expect(tracks.cuesFor('vid1')).toEqual(russianCues)
  })

  it('retries a track whose fetch came back empty or failed', () => {
    const tracks = new TranslatedTracks()
    tracks.begin(track('vid1', 'ru'))
    tracks.complete(track('vid1', 'ru'), [])

    expect(tracks.begin(track('vid1', 'ru'))).toBe(true)
  })
})
