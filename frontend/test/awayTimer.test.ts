import { beforeEach, describe, expect, it } from "vitest";

import { createAwayTimer } from "@/core/native/security";

let time = 0;
let timer: ReturnType<typeof createAwayTimer>;

function stayVisible(seconds: number): void {
  for (let second = 0; second < seconds; second++) {
    time += 1000;
    expect(timer.heartbeat()).toBeNull();
  }
}

beforeEach(() => {
  time = 1_000_000;
  timer = createAwayTimer(() => time);
});

describe("createAwayTimer", () => {
  it("measures from the last heartbeat when Android reports leaving only on return", () => {
    stayVisible(10);
    time += 31_000;
    timer.leave(true);
    expect(timer.comeBack()).toEqual({ duration: 31_000, wasInBackground: true });
  });

  it("measures from the moment of leaving when it is reported at once", () => {
    stayVisible(10);
    timer.leave(true);
    time += 45_000;
    expect(timer.comeBack()).toEqual({ duration: 45_000, wasInBackground: true });
  });

  it("notices a freeze that was never reported", () => {
    stayVisible(3);
    time += 60_000;
    expect(timer.heartbeat()).toEqual({ duration: 60_000, wasInBackground: false });
    stayVisible(3);
  });

  it("reports an absence once", () => {
    timer.leave();
    time += 5000;
    expect(timer.comeBack()?.duration).toBe(5000);
    expect(timer.comeBack()).toBeNull();
  });
});
