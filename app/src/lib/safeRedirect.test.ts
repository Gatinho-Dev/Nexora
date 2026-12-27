import { describe, expect, it } from "vitest";
import {
  loginPathWithRedirect,
  postLoginPath,
  registerPathWithRedirect,
  safeInternalPath,
} from "./safeRedirect";

describe("safeInternalPath", () => {
  it("aceita caminhos internos da aplicação", () => {
    expect(safeInternalPath("/cider/biblioteca")).toBe("/cider/biblioteca");
    expect(safeInternalPath("/invite/abc")).toBe("/invite/abc");
    expect(safeInternalPath("/cli/login?code=ABCD-1234")).toBe(
      "/cli/login?code=ABCD-1234"
    );
  });

  it("rejeita open redirects e destinos de login", () => {
    expect(safeInternalPath("https://evil.example")).toBeNull();
    expect(safeInternalPath("//evil.example")).toBeNull();
    expect(safeInternalPath("/\\evil")).toBeNull();
    expect(safeInternalPath("/login")).toBeNull();
    expect(safeInternalPath("/login?redirect=/cider")).toBeNull();
    expect(safeInternalPath("")).toBeNull();
    expect(safeInternalPath(null)).toBeNull();
  });
});

describe("postLoginPath", () => {
  it("honra um redirect seguro e cai no fallback quando inválido", () => {
    expect(postLoginPath("?redirect=%2Fcider%2Fbiblioteca")).toBe(
      "/cider/biblioteca"
    );
    expect(postLoginPath("?redirect=https://evil.example")).toBe(
      "/channels/@me"
    );
    expect(postLoginPath("")).toBe("/channels/@me");
  });
});

describe("loginPathWithRedirect", () => {
  it("anexa o caminho atual quando ele é interno", () => {
    expect(loginPathWithRedirect("/invite/xyz")).toBe(
      "/login?redirect=%2Finvite%2Fxyz"
    );
    expect(registerPathWithRedirect("/cider")).toBe(
      "/register?redirect=%2Fcider"
    );
    expect(loginPathWithRedirect("https://evil.example")).toBe("/login");
  });
});
