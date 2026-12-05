// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GoalBar } from "../src/components/GoalBar";

const ms = (current: number) =>
  [5, 15, 25].map((at) => ({
    at,
    reward: `premio ${at}`,
    reached: at <= current,
  }));
afterEach(cleanup);

describe("GoalBar celebration", () => {
  it("marks the next milestone so it can stand out", () => {
    const { container } = render(
      <GoalBar current={7} goal={25} milestones={ms(7)} />,
    );
    const stops = container.querySelectorAll(".route__stop");
    expect(stops[1].getAttribute("data-next")).toBe("true");
    expect(stops[0].getAttribute("data-next")).toBeNull();
    expect(stops[2].getAttribute("data-next")).toBeNull();
  });

  it("does not celebrate what was already reached when the page opens", () => {
    const { container } = render(
      <GoalBar current={15} goal={25} milestones={ms(15)} />,
    );
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.querySelector(".confetti")).toBeNull();
  });

  it("celebrates a milestone reached while watching, naming the reward, with confetti", () => {
    const { container, rerender } = render(
      <GoalBar current={14} goal={25} milestones={ms(14)} />,
    );
    rerender(<GoalBar current={15} goal={25} milestones={ms(15)} />);
    expect(screen.getByRole("status").textContent).toMatch(/15 followers/);
    expect(screen.getByRole("status").textContent).toMatch(/premio 15/);
    expect(
      container.querySelectorAll(".confetti__piece").length,
    ).toBeGreaterThanOrEqual(20);
  });

  it("keeps quiet when followers grow without reaching a new milestone", () => {
    const { rerender } = render(
      <GoalBar current={6} goal={25} milestones={ms(6)} />,
    );
    rerender(<GoalBar current={7} goal={25} milestones={ms(7)} />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
