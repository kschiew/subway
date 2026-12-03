import type { CaptionRequest, Cue } from './timedtext'

interface VideoState {
  /** Track the viewer most recently picked; only its fetch may land. */
  wantedKey: string
  pending: boolean
  loadedKey: string | null
  cues: Cue[]
}

function trackKey(request: CaptionRequest): string {
  return `${request.lang}|${request.kind}`
}

/** Tracks which translated caption track is loaded for each video. */
export class TranslatedTracks {
  private videos = new Map<string, VideoState>()

  /** Called when the player requests a track. Returns whether to fetch it. */
  begin(request: CaptionRequest): boolean {
    const key = trackKey(request)
    const state = this.videos.get(request.videoId)

    if (state?.wantedKey === key && (state.pending || state.loadedKey === key)) {
      return false
    }

    this.videos.set(request.videoId, {
      wantedKey: key,
      pending: true,
      loadedKey: state?.loadedKey ?? null,
      cues: state?.cues ?? [],
    })
    return true
  }

  /** Called when a fetch finishes; pass no cues if it failed. */
  complete(request: CaptionRequest, cues: Cue[]): void {
    const key = trackKey(request)
    const state = this.videos.get(request.videoId)
    if (!state || state.wantedKey !== key) return

    state.pending = false
    if (cues.length > 0) {
      state.loadedKey = key
      state.cues = cues
    }
  }

  cuesFor(videoId: string): Cue[] {
    return this.videos.get(videoId)?.cues ?? []
  }
}
