"use client";
// Registers the service worker (installable app) and shows an "Install app" button where the browser offers it
// (Android Chrome, desktop Chrome/Edge). iPhone users install from Safari's Share > Add to Home Screen.
import { useEffect, useState } from "react";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const HIDE_KEY = "ttm_install_hidden";

export default function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const onPrompt = (e: Event) => {
      e.preventDefault();
      try { if (localStorage.getItem(HIDE_KEY)) return; } catch { /* ignore */ }
      setPrompt(e as InstallPrompt);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!prompt) return null;
  const hide = () => { try { localStorage.setItem(HIDE_KEY, "1"); } catch { /* ignore */ } setPrompt(null); };
  return (
    <div className="install-app" role="region" aria-label="Install the app">
      <img src="/icons/icon-192.png" alt="" width={36} height={36} />
      <span>Get the theTechMentor app</span>
      <button type="button" className="install-go" onClick={async () => { await prompt.prompt(); await prompt.userChoice; setPrompt(null); }}>Install</button>
      <button type="button" className="install-x" aria-label="Not now" onClick={hide}>×</button>
    </div>
  );
}
