import { AudioLines, Pause, Volume2, VolumeX, Play } from "lucide-react";
import { useMusic } from "./MusicContext";

/**
 * Compact top-right audio pill shown on Timer / Thoughts / Planner / Analytics
 * whenever a track is playing (matches timer running.png & thoughts.png).
 */
export function MiniMusicPill() {
  const { activeTrack, isPlaying, isMuted, togglePlay, toggleMute } = useMusic();
  if (!activeTrack || !isPlaying) return null;

  return (
    <div className="inline-flex items-center gap-3 rounded-xl border border-[#243429] bg-[#131b16] px-3.5 py-2 shadow-sm">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1d2e22] text-[#a7e8b2]">
        <AudioLines className="h-4 w-4" />
      </div>
      <div className="min-w-[100px] max-w-[160px]">
        <p className="truncate text-xs font-semibold text-[#f1f5f2]">{activeTrack.title}</p>
        <p className="text-[11px] text-[#7e9184]">Now playing</p>
      </div>
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? "Pause music" : "Play music"}
        className="flex h-7 w-7 items-center justify-center rounded-md border border-[#26362b] bg-[#19241d] text-[#dce7df] hover:bg-[#223227]"
      >
        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        onClick={toggleMute}
        aria-label={isMuted ? "Unmute music" : "Mute music"}
        className="rounded-md border border-[#26362b] bg-[#19241d] px-2.5 py-1 text-[11px] font-medium text-[#dce7df] hover:bg-[#223227]"
      >
        {isMuted ? (
          <span className="inline-flex items-center gap-1">
            <VolumeX className="h-3 w-3" /> Unmute
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <Volume2 className="h-3 w-3" /> Mute
          </span>
        )}
      </button>
    </div>
  );
}
