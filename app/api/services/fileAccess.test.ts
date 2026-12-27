import { describe, expect, it } from "vitest";
import { storedUrlRefersToFile } from "./fileAccess";

describe("storedUrlRefersToFile", () => {
  it("reconhece URLs relativas e absolutas do mesmo arquivo", () => {
    expect(storedUrlRefersToFile("/api/files/12", 12)).toBe(true);
    expect(
      storedUrlRefersToFile("https://nexorachat.cloud/api/files/12", 12)
    ).toBe(true);
  });

  it("não confunde ids com prefixo comum", () => {
    expect(storedUrlRefersToFile("/api/files/123", 12)).toBe(false);
    expect(storedUrlRefersToFile("/api/files/12", 123)).toBe(false);
    expect(storedUrlRefersToFile(null, 12)).toBe(false);
    expect(storedUrlRefersToFile("/api/files/12", 0)).toBe(false);
  });
});
