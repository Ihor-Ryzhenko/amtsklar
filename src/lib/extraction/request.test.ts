import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestExtraction } from "@/lib/extraction/request";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

function answer(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
}

describe("requestExtraction", () => {
  it("posts only the given text to the extraction endpoint", async () => {
    answer({ status: "not_official" });

    await requestExtraction("Text mit [IBAN_1]", new AbortController().signal);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/extract");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ text: "Text mit [IBAN_1]" }));
  });

  it("passes the server's answer and error codes through", async () => {
    const signal = new AbortController().signal;
    answer({ status: "ok", extraction: { official: true } });
    answer({ status: "error", error: "timeout" }, 504);

    expect(await requestExtraction("x", signal)).toEqual({
      status: "ok",
      extraction: { official: true },
    });
    expect(await requestExtraction("x", signal)).toEqual({
      status: "error",
      error: "timeout",
    });
  });

  it("treats an answer it does not recognise as a failed extraction", async () => {
    const signal = new AbortController().signal;
    answer({ status: "ok" });
    answer({ status: "error", error: "something_new" }, 500);
    fetchMock.mockResolvedValueOnce(
      new Response("<html>Bad Gateway</html>", { status: 502 }),
    );

    for (let call = 0; call < 3; call += 1) {
      expect(await requestExtraction("x", signal)).toEqual({
        status: "error",
        error: "model_failed",
      });
    }
  });

  it("reports a request that never reached the server", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    expect(await requestExtraction("x", new AbortController().signal)).toEqual({
      status: "error",
      error: "network",
    });
  });

  it("rejects when the request is aborted", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementationOnce((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });

    const pending = requestExtraction("x", controller.signal);
    controller.abort();

    await expect(pending).rejects.toThrow("Aborted");
  });
});
