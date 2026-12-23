export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line/70">
      <p className="mx-auto max-w-7xl px-4 py-6 text-sm text-pretty text-muted sm:px-6 lg:px-8">
        This product uses the{" "}
        <a href="https://www.themoviedb.org" className="underline underline-offset-2 hover:text-ink">
          TMDB
        </a>{" "}
        API but is not endorsed or certified by TMDB. Streaming availability by{" "}
        <a href="https://www.justwatch.com" className="underline underline-offset-2 hover:text-ink">
          JustWatch
        </a>
        .
      </p>
    </footer>
  );
}
