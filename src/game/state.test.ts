import { describe, expect, it } from "vitest";
import {
  categorizeEvidence,
  createGameState,
  inspect,
  selectRoute,
  startGame,
} from "./state";

describe("game state", () => {
  it("starts at intro and enters the ancestral hall", () => {
    expect(createGameState().scene).toBe("intro");
    expect(startGame(createGameState()).scene).toBe("ancestral");
  });

  it("does not collect the same hotspot twice", () => {
    const state = inspect(startGame(createGameState()), "meizhou-gazetteer");
    expect(inspect(state, "meizhou-gazetteer").evidence).toHaveLength(1);
  });

  it("routes to Malaysia or Australia", () => {
    expect(selectRoute(createGameState(), "malaysia").scene).toBe("malaysia");
    expect(selectRoute(createGameState(), "australia").scene).toBe("australia");
  });

  it("stores evidence categories", () => {
    const state = categorizeEvidence(createGameState(), "yunying-chain", "context");
    expect(state.categories["yunying-chain"]).toBe("context");
  });
});
