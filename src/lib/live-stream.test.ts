import assert from "node:assert/strict";
import test from "node:test";
import { buildAudioDiagnosticsSnapshot } from "./live-stream-audio-diagnostics.ts";

import {
  AdaptiveFrameRateController,
  attemptVideoPlayback,
  buildLiveStreamParticipants,
  calculatePacketLossRate,
  closePeerConnection,
  hasDisplayAudio,
  LIVE_QUALITY_COOLDOWN_MS,
  preferStereoOpus,
  stopMediaStream,
} from "./live-stream.ts";

test("monta participantes conectados com host, nome e avatar", () => {
  const participants = buildLiveStreamParticipants({
    presences: [
      { id: "viewer", joinedAt: "2026-08-25T12:01:00Z" },
      { id: "host", joinedAt: "2026-08-25T12:00:00Z" },
      { id: "fallback", joinedAt: "2026-08-25T12:02:00Z" },
    ],
    profiles: [
      { id: "host", name: "Gabriel", avatar_url: "https://example.test/gabriel.webp" },
      { id: "viewer", name: "Dani", avatar_url: null },
    ],
    hostUserId: "host",
    hostName: "Host original",
    currentUserId: "viewer",
  });

  assert.deepEqual(participants.map(({ id, name, avatarUrl, isHost, isCurrentUser }) => ({ id, name, avatarUrl, isHost, isCurrentUser })), [
    { id: "host", name: "Gabriel", avatarUrl: "https://example.test/gabriel.webp", isHost: true, isCurrentUser: false },
    { id: "viewer", name: "Dani", avatarUrl: null, isHost: false, isCurrentUser: true },
    { id: "fallback", name: "Membro", avatarUrl: null, isHost: false, isCurrentUser: false },
  ]);
});

test("calcula perda usando deltas da janela recente", () => {
  assert.equal(calculatePacketLossRate(undefined, { sent: 100, lost: 5 }), null);
  assert.equal(
    calculatePacketLossRate(
      { sent: 100, lost: 5 },
      { sent: 190, lost: 15 },
    ),
    0.1,
  );
  assert.equal(
    calculatePacketLossRate(
      { sent: 100, lost: 5 },
      { sent: 100, lost: 5 },
    ),
    0,
  );
});

test("reduz para 30 fps somente após três amostras degradadas", () => {
  const controller = new AdaptiveFrameRateController();
  assert.equal(controller.observe(0.05, 0), null);
  assert.equal(controller.observe(0.08, 3_000), null);
  assert.equal(controller.observe(0.06, 6_000), 30);
  assert.equal(controller.currentFrameRate, 30);
});

test("retorna para 60 fps após estabilidade e cooldown", () => {
  const controller = new AdaptiveFrameRateController();
  controller.observe(0.05, 0);
  controller.observe(0.05, 3_000);
  controller.observe(0.05, 6_000);
  for (let index = 0; index < 9; index += 1) {
    assert.equal(controller.observe(0.01, 9_000 + index * 3_000), null);
  }
  assert.equal(
    controller.observe(0.01, 6_000 + LIVE_QUALITY_COOLDOWN_MS + 3_000),
    60,
  );
});

test("uma amostra neutra interrompe a sequência de degradação", () => {
  const controller = new AdaptiveFrameRateController();
  controller.observe(0.08, 0);
  controller.observe(0.01, 3_000);
  controller.observe(0.08, 6_000);
  controller.observe(0.08, 9_000);
  assert.equal(controller.observe(0.08, 12_000), 30);
});

test("trata autoplay bloqueado sem propagar erro", async () => {
  assert.equal(await attemptVideoPlayback({ play: async () => undefined }), true);
  assert.equal(
    await attemptVideoPlayback({ play: async () => Promise.reject(new Error("blocked")) }),
    false,
  );
});

test("continua sem áudio quando o navegador retorna somente vídeo", () => {
  assert.equal(hasDisplayAudio({ getAudioTracks: () => [] }), false);
  assert.equal(
    hasDisplayAudio({ getAudioTracks: () => [{} as MediaStreamTrack] }),
    true,
  );
});

test("cleanup encerra tracks e peer connection", () => {
  let stopped = 0;
  let closed = 0;
  stopMediaStream({
    getTracks: () => [
      { stop: () => { stopped += 1; } },
      { stop: () => { stopped += 1; } },
    ] as MediaStreamTrack[],
  });
  closePeerConnection({ close: () => { closed += 1; } });
  assert.equal(stopped, 2);
  assert.equal(closed, 1);
});

test("diagnóstico identifica codec, perda e ocultação de áudio sem misturar vídeo", () => {
  const stats = new Map([
    ["codec", { id: "codec", type: "codec", mimeType: "audio/opus", clockRate: 48000, channels: 2, sdpFmtpLine: "minptime=10;useinbandfec=1;stereo=1;unknown=secret" }],
    ["audio", { id: "audio", type: "inbound-rtp", kind: "audio", codecId: "codec", packetsReceived: 100, packetsLost: 5, concealedSamples: 4800, totalSamplesReceived: 48000, jitter: 0.04 }],
    ["video", { id: "video", type: "inbound-rtp", kind: "video", packetsLost: 90 }],
    ["transport", { id: "transport", type: "transport", selectedCandidatePairId: "selected" }],
    ["selected", { id: "selected", type: "candidate-pair", currentRoundTripTime: 0.1, availableOutgoingBitrate: 250000 }],
    ["old-pair", { id: "old-pair", type: "candidate-pair", currentRoundTripTime: 10 }],
  ]) as unknown as RTCStatsReport;
  const snapshot = buildAudioDiagnosticsSnapshot(stats, null, null);
  assert.equal(snapshot.reports.length, 2);
  assert.equal(snapshot.reports[0].packetsLost, 5);
  assert.equal(snapshot.reports[0].concealedSamples, 4800);
  assert.deepEqual(snapshot.reports[0].codec, {
    mimeType: "audio/opus", clockRate: 48000, channels: 2,
    parameters: { minptime: 10, useinbandfec: 1, stereo: 1 },
  });
  assert.equal(snapshot.reports[1].currentRoundTripTime, 0.1);
  assert.equal(JSON.stringify(snapshot).includes("secret"), false);
});

test("diagnóstico preserva medidas ausentes e remove endereços, dispositivos e dados privados", () => {
  const stats = new Map([
    ["audio", { id: "audio", type: "media-source", kind: "audio", audioLevel: 0.9, totalAudioEnergy: NaN, address: "private-ip", trackIdentifier: "private-track", sdp: "private-sdp" }],
    ["candidate", { id: "candidate", type: "local-candidate", address: "private-ip" }],
  ]) as unknown as RTCStatsReport;
  const stream = {
    getAudioTracks: () => [{
      enabled: true, muted: false, readyState: "live", contentHint: "music", label: "private-label",
      getSettings: () => ({ sampleRate: 48000, channelCount: 2, autoGainControl: false, deviceId: "private-device", groupId: "private-group" }),
    }],
  } as unknown as MediaStream;
  const video = { volume: 0.5, muted: false, paused: false, playbackRate: 1, readyState: 4, currentTime: 5 } as HTMLVideoElement;
  const snapshot = buildAudioDiagnosticsSnapshot(stats, stream, video);
  assert.equal(snapshot.audioTracks[0].settings.sampleRate, 48000);
  assert.equal(snapshot.audioTracks[0].settings.autoGainControl, false);
  assert.equal(snapshot.playback?.playbackRate, 1);
  assert.equal(snapshot.reports[0].audioLevel, 0.9);
  assert.equal("packetsLost" in snapshot.reports[0], false);
  assert.equal("totalAudioEnergy" in snapshot.reports[0], false);
  assert.equal(JSON.stringify(snapshot).includes("private-"), false);
});

test("diagnóstico aceita transmissão sem áudio nem estatísticas disponíveis", () => {
  const snapshot = buildAudioDiagnosticsSnapshot(new Map() as unknown as RTCStatsReport, null, null);
  assert.deepEqual(snapshot, { audioTracks: [], playback: null, reports: [] });
});

test("negocia estéreo Opus preservando FEC, transporte e codecs das outras mídias", () => {
  const sdp = [
    "v=0", "a=group:BUNDLE 0 1", "m=audio 9 UDP/TLS/RTP/SAVPF 109 0",
    "a=mid:0", "a=ice-ufrag:unchanged", "a=rtpmap:109 opus/48000/2",
    "a=fmtp:109 minptime=10;useinbandfec=1;stereo=0;sprop-stereo=0",
    "a=rtpmap:0 PCMU/8000", "m=video 9 UDP/TLS/RTP/SAVPF 109",
    "a=mid:1", "a=rtpmap:109 VP8/90000", "a=fmtp:109 stereo=0", "",
  ].join("\r\n");
  const result = preferStereoOpus({ type: "offer", sdp }, true);
  assert.equal(result.type, "offer");
  assert.ok(result.sdp?.includes("a=fmtp:109 minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1\r\n"));
  assert.ok(result.sdp?.includes("a=ice-ufrag:unchanged\r\n"));
  assert.equal(result.sdp?.split("m=video")[1], sdp.split("m=video")[1]);
  assert.deepEqual(preferStereoOpus(result, true), result);
});

test("receptor pede estéreo sem declarar envio e aceita Opus sem fmtp", () => {
  const result = preferStereoOpus({ type: "answer", sdp: "v=0\nm=audio 9 UDP/TLS/RTP/SAVPF 111\na=rtpmap:111 opus/48000/2\n" });
  assert.equal(result.sdp, "v=0\nm=audio 9 UDP/TLS/RTP/SAVPF 111\na=rtpmap:111 opus/48000/2\na=fmtp:111 stereo=1\n");
});

test("não inventa suporte estéreo para outros codecs ou seções de áudio rejeitadas", () => {
  for (const sdp of [
    "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 0\r\na=rtpmap:0 PCMU/8000\r\n",
    "v=0\r\nm=audio 0 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\n",
    "v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 VP8/90000\r\n",
  ]) assert.equal(preferStereoOpus({ type: "offer", sdp }, true).sdp, sdp);
  const empty = { type: "offer" as const };
  assert.deepEqual(preferStereoOpus(empty), empty);
});
