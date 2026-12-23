import { afterEach, expect, it, vi } from "vitest";
import { getCriticRatings } from "@/lib/omdb";

const stub = (body: unknown) => vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body)));

afterEach(() => vi.unstubAllGlobals());

it("reads both scores", async () => {
  stub({
    Response: "True",
    imdbRating: "8.8",
    Ratings: [
      { Source: "Internet Movie Database", Value: "8.8/10" },
      { Source: "Rotten Tomatoes", Value: "87%" },
    ],
  });
  expect(await getCriticRatings("tt1375666")).toEqual({ imdb: 8.8, rottenTomatoes: 87 });
});

it("leaves out scores OMDb doesn't have", async () => {
  stub({ Response: "True", imdbRating: "N/A", Ratings: [] });
  expect(await getCriticRatings("tt0000001")).toEqual({ imdb: null, rottenTomatoes: null });
});

it("reports a used-up daily limit as a failure, so it isn't mistaken for a missing score", async () => {
  stub({ Response: "False", Error: "Request limit reached!" });
  await expect(getCriticRatings("tt0000001")).rejects.toThrow("Request limit reached!");
});
