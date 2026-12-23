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
        . IMDb and Rotten Tomatoes scores via{" "}
        <a href="https://www.omdbapi.com" className="underline underline-offset-2 hover:text-ink">
          OMDb
        </a>
        , used under{" "}
        <a href="https://creativecommons.org/licenses/by-nc/4.0/" className="underline underline-offset-2 hover:text-ink">
          CC BY-NC 4.0
        </a>
        . Missing Rotten Tomatoes scores come from{" "}
        <a href="https://en.wikipedia.org" className="underline underline-offset-2 hover:text-ink">
          Wikipedia
        </a>{" "}
        (
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" className="underline underline-offset-2 hover:text-ink">
          CC BY-SA 4.0
        </a>
        ).
      </p>
    </footer>
  );
}
