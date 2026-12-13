import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test";
import { debounce } from "./debounce";

describe("debounce", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("runs once, with the last arguments, after a quiet spell", () => {
    const fn = vi.fn();
    const save = debounce(fn, 300);
    save("a");
    vi.advanceTimersByTime(200);
    save("b");
    vi.advanceTimersByTime(200);
    save("c");
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(299);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("c");
  });

  test("flush runs the held call at once, and only once", () => {
    const fn = vi.fn();
    const save = debounce(fn, 300);
    save(1, 2);
    expect(save.pending()).toBe(true);
    save.flush();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1, 2);
    expect(save.pending()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test("flush with nothing held does nothing", () => {
    const fn = vi.fn();
    const save = debounce(fn, 300);
    save.flush();
    expect(fn).not.toHaveBeenCalled();
    save("x");
    vi.advanceTimersByTime(300);
    save.flush();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test("cancel drops the held call", () => {
    const fn = vi.fn();
    const save = debounce(fn, 300);
    save("x");
    save.cancel();
    expect(save.pending()).toBe(false);
    vi.advanceTimersByTime(1000);
    save.flush();
    expect(fn).not.toHaveBeenCalled();
  });

  test("a call after a flush starts a new wait", () => {
    const fn = vi.fn();
    const save = debounce(fn, 300);
    save("a");
    save.flush();
    save("b");
    vi.advanceTimersByTime(299);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenLastCalledWith("b");
  });
});
