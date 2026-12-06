import { adsense } from "@/content/site";

/** Google AdSense auto ads. Rendered on public pages only (not on login, dashboard or admin). */
export default function AdSense() {
  // React hoists async scripts with a src into <head> and de-duplicates them.
  return <script async src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsense.client}`} crossOrigin="anonymous" />;
}
