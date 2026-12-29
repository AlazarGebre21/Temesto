import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api";
import { loadLocalPreferences } from "../../lib/preferences";
import type { MusicTrackItem } from "../../types/api";

interface MusicContextValue {
  tracks: MusicTrackItem[];
  isLoading: boolean;
  activeTrack: MusicTrackItem | null;
  isPlaying: boolean;
  isMuted: boolean;
  loop: boolean;
  volume: number;
  youtubePanelOpen: boolean;
  errorMessage: string | null;
  togglePlay: () => void;
  selectTrack: (trackId: string) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleLoop: () => void;
  setYoutubePanelOpen: (open: boolean) => void;
  uploadAudio: (file: File) => Promise<void>;
  addYouTube: (url: string, title?: string) => Promise<void>;
  deleteTrack: (id: string) => Promise<void>;
  isUploading: boolean;
  isAddingYouTube: boolean;
}

const MusicContext = createContext<MusicContextValue | null>(null);

function postYouTubeCommand(iframe: HTMLIFrameElement | null, func: string, args: unknown[] = []) {
  if (!iframe?.contentWindow) return;
  iframe.contentWindow.postMessage(JSON.stringify({ event: "command", func, args }), "*");
}

export function MusicProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);

  const initialPrefs = useMemo(() => loadLocalPreferences(), []);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [loop, setLoop] = useState(initialPrefs.loopAmbient);
  const [volume, setVolumeState] = useState(initialPrefs.defaultVolume);
  const [youtubePanelOpen, setYoutubePanelOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: tracks = [], isLoading } = useQuery({
    queryKey: ["music-tracks"],
    queryFn: async () => {
      const res = await apiFetch<{ tracks: MusicTrackItem[] }>("/api/music");
      return res.tracks;
    },
    staleTime: 60_000,
  });

  // Default to first track (system ambient default) once loaded
  useEffect(() => {
    if (!activeTrackId && tracks.length > 0) {
      setActiveTrackId(tracks[0]!.id);
    }
  }, [tracks, activeTrackId]);

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeTrackId) ?? tracks[0] ?? null,
    [tracks, activeTrackId],
  );

  // Sync native <audio> element properties
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = isMuted;
    audio.loop = loop;
  }, [volume, isMuted, loop]);

  // Sync native <audio> playback when activeTrack or isPlaying changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!activeTrack || activeTrack.sourceType === "youtube" || !activeTrack.streamUrl) {
      audio.pause();
      return;
    }

    if (audio.getAttribute("src") !== activeTrack.streamUrl) {
      audio.setAttribute("src", activeTrack.streamUrl);
      audio.load();
    }

    if (isPlaying) {
      audio.play().catch(() => {
        setIsPlaying(false);
        setErrorMessage("Click Play to start audio playback.");
      });
    } else {
      audio.pause();
    }
  }, [activeTrack, isPlaying]);

  // Sync YouTube IFrame player commands
  useEffect(() => {
    if (activeTrack?.sourceType !== "youtube") return;
    postYouTubeCommand(ytIframeRef.current, isPlaying ? "playVideo" : "pauseVideo");
    postYouTubeCommand(ytIframeRef.current, isMuted ? "mute" : "unMute");
    postYouTubeCommand(ytIframeRef.current, "setVolume", [Math.round(volume * 100)]);
  }, [activeTrack, isPlaying, isMuted, volume]);

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("audio", file);
      return apiFetch<{ track: MusicTrackItem }>("/api/music/upload", {
        method: "POST",
        body: form,
      });
    },
    onSuccess: ({ track }) => {
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: ["music-tracks"] });
      setActiveTrackId(track.id);
      setIsPlaying(true);
    },
    onError: (err: Error) => {
      setErrorMessage(err.message);
    },
  });

  const youtubeMutation = useMutation({
    mutationFn: async ({ url, title }: { url: string; title?: string }) =>
      apiFetch<{ track: MusicTrackItem }>("/api/music/youtube", {
        method: "POST",
        body: JSON.stringify({ url, ...(title ? { title } : {}) }),
      }),
    onSuccess: ({ track }) => {
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: ["music-tracks"] });
      setActiveTrackId(track.id);
      setYoutubePanelOpen(true);
      setIsPlaying(true);
    },
    onError: (err: Error) => {
      setErrorMessage(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/api/music/${id}`, { method: "DELETE" }),
    onSuccess: (_, deletedId) => {
      void queryClient.invalidateQueries({ queryKey: ["music-tracks"] });
      if (activeTrackId === deletedId) {
        const fallback = tracks.find((t) => t.id !== deletedId);
        setActiveTrackId(fallback?.id ?? null);
        setIsPlaying(false);
      }
    },
  });

  const togglePlay = useCallback(() => {
    if (!activeTrack) return;
    setErrorMessage(null);
    setIsPlaying((prev) => !prev);
  }, [activeTrack]);

  const selectTrack = useCallback((trackId: string) => {
    setErrorMessage(null);
    setActiveTrackId(trackId);
    setIsPlaying(true);
  }, []);

  const cycleTrack = useCallback(
    (delta: number) => {
      if (tracks.length === 0) return;
      const idx = tracks.findIndex((t) => t.id === activeTrack?.id);
      const nextIdx = (idx + delta + tracks.length) % tracks.length;
      setActiveTrackId(tracks[nextIdx]!.id);
    },
    [tracks, activeTrack],
  );

  const value = useMemo<MusicContextValue>(
    () => ({
      tracks,
      isLoading,
      activeTrack,
      isPlaying,
      isMuted,
      loop,
      volume,
      youtubePanelOpen,
      errorMessage,
      togglePlay,
      selectTrack,
      nextTrack: () => cycleTrack(1),
      prevTrack: () => cycleTrack(-1),
      setVolume: (vol) => {
        setVolumeState(Math.max(0, Math.min(1, vol)));
        if (vol > 0 && isMuted) setIsMuted(false);
      },
      toggleMute: () => setIsMuted((m) => !m),
      toggleLoop: () => setLoop((l) => !l),
      setYoutubePanelOpen,
      uploadAudio: async (file) => {
        await uploadMutation.mutateAsync(file);
      },
      addYouTube: async (url, title) => {
        await youtubeMutation.mutateAsync({ url, title });
      },
      deleteTrack: async (id) => {
        await deleteMutation.mutateAsync(id);
      },
      isUploading: uploadMutation.isPending,
      isAddingYouTube: youtubeMutation.isPending,
    }),
    [
      tracks,
      isLoading,
      activeTrack,
      isPlaying,
      isMuted,
      loop,
      volume,
      youtubePanelOpen,
      errorMessage,
      togglePlay,
      selectTrack,
      cycleTrack,
      uploadMutation,
      youtubeMutation,
      deleteMutation,
    ],
  );

  return (
    <MusicContext.Provider value={value}>
      {children}
      {/* Persistent audio element mounted across all routes so playback never drops */}
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => {
          if (!loop) {
            if (tracks.length > 1) cycleTrack(1);
            else setIsPlaying(false);
          }
        }}
      />
      {/* Persistent YouTube host (off-screen when collapsed on other routes so music keeps playing) */}
      {activeTrack?.sourceType === "youtube" && activeTrack.youtubeVideoId && (
        <div
          className={
            youtubePanelOpen
              ? "fixed bottom-4 right-4 z-40 w-[290px] overflow-hidden rounded-xl border border-[#283c2e] bg-[#121a14] shadow-2xl shadow-black/50"
              : "pointer-events-none fixed -left-[9999px] h-[1px] w-[1px] opacity-0"
          }
        >
          {youtubePanelOpen && (
            <div className="flex items-center justify-between border-b border-[#202d24] px-3 py-1.5 text-[11px] text-[#98aa9e]">
              <span className="truncate font-medium text-[#dce7df]">{activeTrack.title}</span>
              <button
                type="button"
                onClick={() => setYoutubePanelOpen(false)}
                className="ml-2 text-[#8fa396] hover:text-[#f1f5f2]"
              >
                Collapse
              </button>
            </div>
          )}
          <iframe
            ref={ytIframeRef}
            title={activeTrack.title}
            src={`https://www.youtube-nocookie.com/embed/${activeTrack.youtubeVideoId}?enablejsapi=1&autoplay=${isPlaying ? 1 : 0}&loop=${loop ? 1 : 0}&playlist=${activeTrack.youtubeVideoId}&rel=0`}
            allow="autoplay; encrypted-media"
            className={youtubePanelOpen ? "h-[164px] w-full border-0" : "h-1 w-1 border-0"}
          />
        </div>
      )}
    </MusicContext.Provider>
  );
}

export function useMusic(): MusicContextValue {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error("useMusic must be used within a MusicProvider");
  return ctx;
}
