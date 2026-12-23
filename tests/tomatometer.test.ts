import { expect, it } from "vitest";
import { describeLength } from "@/lib/titles";
import { readTomatometer } from "@/lib/tomatometer";

it("averages the seasons in the standard reception table", () => {
  const source = `{{Television critical response
| rotten_tomatoes1 = 86% (43 reviews)<ref>{{cite web |title=Season 1}}</ref>
| metacritic1 = 73 (27 reviews)
| rotten_tomatoes2 = 97% (91 reviews)<ref name="s2"/>
}}`;
  expect(readTomatometer(source, "tv")).toEqual({ score: 92, scope: "season average" });
});

it("prefers a score for the whole series", () => {
  const source = `On [[Rotten Tomatoes]], the first season has a 97% rating.
On the review aggregator website Rotten Tomatoes, the overall series holds an approval rating of 95%.`;
  expect(readTomatometer(source, "tv")).toEqual({ score: 95, scope: null });
});

it("says which season a score is for", () => {
  const prose = "The last series holds a 93% approval rating on Rotten Tomatoes based on 14 reviews.";
  expect(readTomatometer(prose, "tv")).toEqual({ score: 93, scope: "final season" });
  expect(readTomatometer("Rotten Tomatoes gave part 3 an approval rating of 100%.", "tv")).toEqual({ score: 100, scope: "part 3" });
  expect(readTomatometer("===Season 2===\n{{Rotten Tomatoes prose|84|7.2|98}}", "tv")).toEqual({ score: 84, scope: "season 2" });
});

it("ignores episodes, audiences and other sites", () => {
  const source = `The pilot episode holds 100% on Rotten Tomatoes. The audience score on Rotten Tomatoes is 40%.
On Metacritic, 80% of reviews were positive.`;
  expect(readTomatometer(source, "tv")).toBeNull();
});

it("describes how long a title takes to watch", () => {
  expect(describeLength({ type: "movie", runtime: 148, seasons: null, episodes: null })).toBe("2h 28m");
  expect(describeLength({ type: "tv", runtime: 2900, seasons: 5, episodes: 62 })).toBe("5 seasons · 62 episodes · about 48h in total");
  expect(describeLength({ type: "tv", runtime: null, seasons: 1, episodes: 6 })).toBe("1 season · 6 episodes");
});
