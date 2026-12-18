import { describe, expect, it } from "vitest";
import { formatCount, formatCountWithUnit, plural } from "@/lib/plural";

describe("plural", () => {
  const forms: [string, string, string] = ["знак", "знака", "знаков"];

  it("склоняет по русским правилам", () => {
    expect(plural(1, forms)).toBe("знак");
    expect(plural(2, forms)).toBe("знака");
    expect(plural(4, forms)).toBe("знака");
    expect(plural(5, forms)).toBe("знаков");
    expect(plural(11, forms)).toBe("знаков");
    expect(plural(21, forms)).toBe("знак");
    expect(plural(22, forms)).toBe("знака");
    expect(plural(2_001, forms)).toBe("знак");
    expect(plural(2_002, forms)).toBe("знака");
    expect(plural(2_000, forms)).toBe("знаков");
  });

  it("форматирует число с пробелами", () => {
    expect(formatCount(2_000)).toBe("2 000");
    expect(formatCount(91)).toBe("91");
    expect(formatCountWithUnit(2_001, forms)).toBe("2 001 знак");
    expect(formatCountWithUnit(2_000, forms)).toBe("2 000 знаков");
  });
});
