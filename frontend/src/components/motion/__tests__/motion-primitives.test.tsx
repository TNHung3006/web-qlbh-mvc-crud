import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  AnimatedNumber,
  FadeIn,
  PageTransition,
  StaggerGrid,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";

describe("MotionPrimitives", () => {
  it("renders FadeIn, StaggerGrid, StaggerItem and PageTransition safely when IntersectionObserver is absent", () => {
    const originalIO = globalThis.IntersectionObserver;
    // @ts-expect-error simulate jsdom without IntersectionObserver
    delete globalThis.IntersectionObserver;
    try {
      render(
        <PageTransition>
          <FadeIn>
            <h1>Xin chào</h1>
          </FadeIn>
          <StaggerGrid>
            <StaggerItem>
              <span>Mục 1</span>
            </StaggerItem>
          </StaggerGrid>
        </PageTransition>
      );
      expect(screen.getByText("Xin chào")).toBeInTheDocument();
      expect(screen.getByText("Mục 1")).toBeInTheDocument();
    } finally {
      globalThis.IntersectionObserver = originalIO;
    }
  });

  it("formats AnimatedNumber cleanly with custom formatter", () => {
    render(<AnimatedNumber value={150000} formatter={(v) => `${v} đ`} />);
    expect(screen.getByText("150000 đ")).toBeInTheDocument();
  });
});
