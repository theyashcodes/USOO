import { useEffect, useRef } from "react";

export interface YouTubePlayback {
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(time: number, allowSeekAhead: boolean): void;
  destroy(): void;
}
type PlayerOptions = {
  videoId: string;
  playerVars: { playsinline: number; origin: string; start: number };
  events: {
    onReady(event: { target: YouTubePlayback }): void;
    onError(): void;
    onAutoplayBlocked(): void;
    onStateChange(event: { data: number }): void;
  };
};
type Api = {
  Player: new (node: HTMLElement, options: PlayerOptions) => YouTubePlayback;
};
const browser = window as Window & {
  YT?: Api;
  onYouTubeIframeAPIReady?: () => void;
};
let loading: Promise<Api> | undefined;
function api() {
  if (browser.YT?.Player) return Promise.resolve(browser.YT);
  if (!loading) {
    loading = new Promise<Api>((resolve, reject) => {
      const script = document.createElement("script");
      const timer = window.setTimeout(() => fail(), 12000);
      function fail() {
        clearTimeout(timer);
        script.remove();
        loading = undefined;
        reject(Error("YouTube player could not connect."));
      }
      browser.onYouTubeIframeAPIReady = () => {
        clearTimeout(timer);
        if (browser.YT?.Player) resolve(browser.YT);
        else fail();
      };
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = fail;
      document.head.append(script);
    });
  }
  return loading;
}

export default function YouTubePlayer({
  id,
  start,
  onReady,
  onError,
  onBlocked,
  onState,
}: {
  id: string;
  start: number;
  onReady: (player: YouTubePlayback | null) => void;
  onError: () => void;
  onBlocked: () => void;
  onState: (state: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const events = useRef({ onReady, onError, onBlocked, onState });
  useEffect(() => {
    events.current = { onReady, onError, onBlocked, onState };
  }, [onReady, onError, onBlocked, onState]);
  useEffect(() => {
    const host = container.current;
    if (!host) return;
    let stopped = false;
    let instance: YouTubePlayback | undefined;
    const node = document.createElement("div");
    host.append(node);
    void api()
      .then((YT) => {
        if (stopped) return;
        instance = new YT.Player(node, {
          videoId: id,
          playerVars: {
            playsinline: 1,
            origin: location.origin,
            start: Math.floor(start),
          },
          events: {
            onReady: ({ target }) => {
              if (!stopped) events.current.onReady(target);
            },
            onError: () => {
              if (!stopped) events.current.onError();
            },
            onAutoplayBlocked: () => {
              if (!stopped) events.current.onBlocked();
            },
            onStateChange: ({ data }) => {
              if (!stopped) events.current.onState(data);
            },
          },
        });
      })
      .catch(() => {
        if (!stopped) events.current.onError();
      });
    return () => {
      stopped = true;
      instance?.destroy();
      node.remove();
      events.current.onReady(null);
    };
  }, [id, start]);
  return <div className="youtube-player" ref={container} />;
}
