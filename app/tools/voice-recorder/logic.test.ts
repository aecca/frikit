import { describe, expect, it } from "vitest";
import { defaultMic, type DeviceLike, levelOf, micChoices, micProblem, voiceRecipe } from "./logic";

function failure(name: string, message = "") {
  const error = new Error(message);
  error.name = name;
  return error;
}

describe("levelOf", () => {
  it("maps loudness to a 0 to 1 scale", () => {
    expect(levelOf(new Float32Array(0))).toBe(0);
    expect(levelOf(new Float32Array(128))).toBe(0);
    expect(levelOf(new Float32Array(128).fill(1))).toBe(1);
    expect(levelOf(new Float32Array(128).fill(0.1))).toBeCloseTo(2 / 3, 5);
    expect(levelOf(new Float32Array(128).fill(0.0001))).toBe(0);
  });
});

describe("micProblem", () => {
  it("tells denied permission apart from a blocked system", () => {
    expect(micProblem(failure("NotAllowedError", "Permission denied"))).toBe("denied");
    expect(micProblem(failure("NotAllowedError", "Permission denied by system"))).toBe("system");
    expect(micProblem(failure("SecurityError"))).toBe("denied");
  });

  it("recognizes missing and busy microphones", () => {
    expect(micProblem(failure("NotFoundError"))).toBe("missing");
    expect(micProblem(failure("OverconstrainedError"))).toBe("missing");
    expect(micProblem(failure("NotReadableError"))).toBe("busy");
    expect(micProblem(failure("AbortError"))).toBe("busy");
  });

  it("falls back for anything else", () => {
    expect(micProblem(failure("TypeError"))).toBe("failed");
    expect(micProblem("nope")).toBe("failed");
  });
});

describe("micChoices", () => {
  const devices: DeviceLike[] = [
    { deviceId: "default", groupId: "g2", kind: "audioinput", label: "Predeterminado - USB" },
    { deviceId: "communications", groupId: "g2", kind: "audioinput", label: "Comunicaciones - USB" },
    { deviceId: "a", groupId: "g1", kind: "audioinput", label: "Micrófono interno" },
    { deviceId: "b", groupId: "g2", kind: "audioinput", label: "USB" },
    { deviceId: "c", groupId: "g3", kind: "audiooutput", label: "Parlantes" },
    { deviceId: "d", groupId: "g4", kind: "videoinput", label: "Cámara" },
  ];

  it("lists real microphones only", () => {
    expect(micChoices(devices, (index) => `Micrófono ${index}`)).toEqual([
      { id: "a", label: "Micrófono interno" },
      { id: "b", label: "USB" },
    ]);
  });

  it("names microphones without a label", () => {
    const hidden = devices.map((device) => ({ ...device, label: "" }));
    expect(micChoices(hidden, (index) => `Mic ${index}`).map((choice) => choice.label)).toEqual(["Mic 1", "Mic 2"]);
  });

  it("starts with the system's microphone", () => {
    expect(defaultMic(devices, micChoices(devices, String))).toBe("b");
    const plain = devices.filter((device) => !["default", "communications"].includes(device.deviceId));
    expect(defaultMic(plain, micChoices(plain, String))).toBe("a");
    expect(defaultMic([], [])).toBe("");
  });
});

describe("voiceRecipe", () => {
  it("makes a mono MP3", () => {
    expect(voiceRecipe("mp3", "audio/webm;codecs=opus")).toEqual({
      container: "mp3",
      audio: { codec: "mp3", bitrate: 96_000, channels: 1 },
    });
  });

  it("encodes to AAC for M4A", () => {
    expect(voiceRecipe("m4a", "audio/webm;codecs=opus")).toEqual({
      container: "m4a",
      audio: { codec: "aac", bitrate: 96_000, channels: 1 },
    });
  });

  it("only rewraps a recording that is already AAC", () => {
    expect(voiceRecipe("m4a", "audio/mp4")).toEqual({ container: "m4a", audio: {} });
  });
});
