let loading: Promise<void> | null = null;

/** Adds Google's script to the page once, however many maps ask for it. */
export function loadGoogleMaps(key: string): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const w = window as typeof window & { __kdMapsReady?: () => void };
    w.__kdMapsReady = () => resolve();
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key, v: "weekly", loading: "async", callback: "__kdMapsReady" })}`;
    script.async = true;
    script.onerror = () => {
      script.remove();
      loading = null; // allow another try
      reject(new Error("Google Maps could not be loaded."));
    };
    document.head.appendChild(script);
  });
  return loading;
}
