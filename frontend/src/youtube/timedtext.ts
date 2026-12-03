export interface Cue {
  startMs: number
  endMs: number
  text: string
}

interface Json3Event {
  tStartMs?: number
  dDurationMs?: number
  segs?: { utf8?: string }[]
}

/** Converts a youtube.com/api/timedtext `fmt=json3` response into cues. */
export function parseJson3(response: unknown): Cue[] {
  const events = (response as { events?: unknown } | null)?.events
  if (!Array.isArray(events)) return []

  const cues: Cue[] = []
  for (const event of events as Json3Event[]) {
    if (!event.segs || event.tStartMs === undefined) continue
    const text = event.segs
      .map((seg) => seg.utf8 ?? '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
    if (!text) continue
    cues.push({
      startMs: event.tStartMs,
      endMs: event.tStartMs + (event.dDurationMs ?? 0),
      text,
    })
  }
  return cues
}

/**
 * Returns the cue showing at `timeMs`. Cues on auto-generated tracks overlap,
 * so when several are showing, the one that started last wins.
 */
export function findActiveCue(cues: Cue[], timeMs: number): Cue | undefined {
  let active: Cue | undefined
  for (const cue of cues) {
    if (cue.startMs <= timeMs && timeMs < cue.endMs) {
      if (!active || cue.startMs >= active.startMs) active = cue
    }
  }
  return active
}

export interface CaptionRequest {
  videoId: string
  lang: string
  kind: string
  url: string
}

/**
 * Recognises the caption request the YouTube player makes when CC is on.
 * Requests that already carry `tlang` (YouTube's own auto-translate, or our
 * fetch of the translated track) are ignored.
 */
export function parseCaptionRequest(url: string): CaptionRequest | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.hostname !== 'www.youtube.com') return null
  if (parsed.pathname !== '/api/timedtext') return null

  const params = parsed.searchParams
  const videoId = params.get('v')
  const lang = params.get('lang')
  if (!videoId || !lang || params.has('tlang')) return null

  return { videoId, lang, kind: params.get('kind') ?? '', url }
}

/**
 * The player's caption URL is signed (`signature`, `pot`), so it can't be
 * built from scratch. Reusing it with `tlang` gets YouTube's own translation
 * of the whole track.
 */
export function translatedTrackUrl(url: string, targetLang: string): string {
  const translated = new URL(url)
  translated.searchParams.set('fmt', 'json3')
  translated.searchParams.set('tlang', targetLang)
  return translated.toString()
}
