import { useRef, useState, type FormEvent } from "react";
import { AudioLines, ChevronLeft, ChevronRight, Pause, Play, Trash2 } from "lucide-react";
import { useMusic } from "./MusicContext";

export function FocusMusicCard() {
  const {
    tracks,
    activeTrack,
    isPlaying,
    isMuted,
    loop,
    volume,
    youtubePanelOpen,
    errorMessage,
    togglePlay,
    selectTrack,
    nextTrack,
    prevTrack,
    setVolume,
    toggleMute,
    toggleLoop,
    setYoutubePanelOpen,
    uploadAudio,
    addYouTube,
    deleteTrack,
    isUploading,
    isAddingYouTube,
  } = useMusic();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [ytUrl, setYtUrl] = useState("");
  const [ytTitle, setYtTitle] = useState("");
  const [showTracks, setShowTracks] = useState(false);

  const sourceSubtitle = !activeTrack
    ? "No track loaded"
    : activeTrack.sourceType === "youtube"
      ? "YouTube · External source"
      : activeTrack.sourceType === "upload"
        ? "Uploaded audio"
        : "Ambient · Built-in";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await uploadAudio(file);
  };

  const handleLoadYouTube = async (e: FormEvent) => {
    e.preventDefault();
    if (!ytUrl.trim()) return;
    await addYouTube(ytUrl, ytTitle.trim() || undefined);
    setYtUrl("");
    setYtTitle("");
  };

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-4">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6d8274]">
            Focus music
          </p>
          {tracks.length > 1 && (
            <button
              type="button"
              onClick={() => setShowTracks((v) => !v)}
              className="text-[10px] font-medium text-[#7fc78c] hover:underline"
            >
              {showTracks ? "Hide list" : `${tracks.length} tracks`}
            </button>
          )}
        </div>

        {/* Active track row */}
        <div className="mt-3 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1d2e22] text-[#a7e8b2]">
            <AudioLines className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#f1f5f2]">
              {activeTrack?.title ?? "Select a track"}
            </p>
            <p className="text-xs text-[#7e9184]">{sourceSubtitle}</p>
          </div>
        </div>

        {/* Optional track picker drawer */}
        {showTracks && (
          <ul className="mt-3 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-[#1f2d23] bg-[#0e1510] p-1.5">
            {tracks.map((tr) => (
              <li
                key={tr.id}
                className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs ${
                  activeTrack?.id === tr.id
                    ? "bg-[#213527] text-[#a7e8b2]"
                    : "text-[#a4b6aa] hover:bg-[#17211a]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectTrack(tr.id)}
                  className="min-w-0 flex-1 truncate text-left"
                >
                  {tr.title}
                </button>
                {!tr.isSystemDefault && (
                  <button
                    type="button"
                    onClick={() => void deleteTrack(tr.id)}
                    aria-label={`Delete ${tr.title}`}
                    className="ml-2 text-[#6b7f72] hover:text-red-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {/* Playback controls */}
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={prevTrack}
            aria-label="Previous track"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#243429] bg-[#162019] text-[#b7c7bc] hover:text-[#f1f5f2]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            disabled={!activeTrack}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#a7e8b2] px-3 text-xs font-semibold text-[#0a170d] transition hover:bg-[#bceec4] disabled:opacity-50"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" /> Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" /> Play
              </>
            )}
          </button>
          <button
            type="button"
            onClick={nextTrack}
            aria-label="Next track"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#243429] bg-[#162019] text-[#b7c7bc] hover:text-[#f1f5f2]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleLoop}
            className={`h-8 rounded-lg border px-2.5 text-[11px] font-medium transition ${
              loop
                ? "border-[#2f4b37] bg-[#1d3023] text-[#a7e8b2]"
                : "border-[#243429] bg-[#162019] text-[#8fa396]"
            }`}
          >
            Loop
          </button>
        </div>

        {/* Volume slider */}
        <div className="mt-3 flex items-center gap-2.5">
          <span className="text-[11px] text-[#7e9184]">Vol</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={(e) => setVolume(Number.parseFloat(e.target.value))}
            aria-label="Volume"
            className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-[#243429] accent-[#a7e8b2]"
          />
          <button
            type="button"
            onClick={toggleMute}
            className="rounded-md border border-[#243429] bg-[#162019] px-2.5 py-1 text-[11px] font-medium text-[#dce7df] hover:bg-[#1e2c22]"
          >
            {isMuted ? "Unmute" : "Mute"}
          </button>
        </div>

        {/* Source buttons */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.webm"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-[#26362b] bg-[#162019] px-2.5 py-2 text-[11px] font-medium text-[#dce7df] transition hover:border-[#395040] disabled:opacity-50"
          >
            {isUploading ? "Uploading..." : "Upload audio"}
          </button>
          <button
            type="button"
            onClick={() => setYoutubePanelOpen(!youtubePanelOpen)}
            className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium transition ${
              youtubePanelOpen
                ? "border-[#385741] bg-[#1d3023] text-[#a7e8b2]"
                : "border-[#26362b] bg-[#162019] text-[#dce7df] hover:border-[#395040]"
            }`}
          >
            YouTube {youtubePanelOpen ? "▴" : "▾"}
          </button>
        </div>

        {errorMessage && (
          <p className="mt-2.5 rounded-md border border-red-900/50 bg-red-950/40 px-2.5 py-1.5 text-[11px] text-red-300">
            {errorMessage}
          </p>
        )}
      </section>

      {/* Collapsible YouTube Source card matching youtube-audio-upload.png */}
      {youtubePanelOpen && (
        <section className="rounded-2xl border border-[#1f2d23] bg-[#121a14] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6d8274]">
            YouTube source
          </p>
          <form onSubmit={(e) => void handleLoadYouTube(e)} className="mt-3 space-y-2.5">
            <input
              type="url"
              required
              placeholder="Paste a YouTube URL"
              value={ytUrl}
              onChange={(e) => setYtUrl(e.target.value)}
              className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2 text-xs text-[#f1f5f2] placeholder-[#586a5e] outline-none focus:border-[#7fc78c]"
            />
            <input
              type="text"
              placeholder="Label (optional, e.g. Lofi mix)"
              value={ytTitle}
              onChange={(e) => setYtTitle(e.target.value)}
              className="w-full rounded-lg border border-[#26352b] bg-[#0e1510] px-3 py-2 text-xs text-[#f1f5f2] placeholder-[#586a5e] outline-none focus:border-[#7fc78c]"
            />
            <button
              type="submit"
              disabled={isAddingYouTube}
              className="w-full rounded-lg bg-[#a7e8b2] px-3 py-2 text-xs font-semibold text-[#0a170d] transition hover:bg-[#bceec4] disabled:opacity-50"
            >
              {isAddingYouTube ? "Loading..." : "Load video"}
            </button>
          </form>
          <p className="mt-2.5 text-[11px] leading-snug text-[#6d8274]">
            You can collapse this panel while audio keeps playing.
          </p>
        </section>
      )}
    </div>
  );
}
