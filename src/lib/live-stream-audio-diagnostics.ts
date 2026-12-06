// Export only media settings and numeric measurements. Never include SDP,
// candidate addresses, device identifiers, track labels or authentication data.
const measurementFields = [
  "timestamp", "bytesSent", "bytesReceived", "packetsSent", "packetsReceived",
  "packetsLost", "fractionLost", "jitter", "roundTripTime", "totalRoundTripTime",
  "roundTripTimeMeasurements", "audioLevel", "totalAudioEnergy",
  "totalSamplesDuration", "totalSamplesReceived", "concealedSamples",
  "silentConcealedSamples", "concealmentEvents", "jitterBufferDelay",
  "jitterBufferEmittedCount", "insertedSamplesForDeceleration",
  "removedSamplesForAcceleration", "nackCount", "retransmittedPacketsSent",
  "retransmittedBytesSent", "availableOutgoingBitrate", "availableIncomingBitrate",
  "currentRoundTripTime", "totalPacketSendDelay", "packetsDiscarded",
] as const;

function numericMeasurements(report: Record<string, unknown>) {
  return Object.fromEntries(measurementFields.flatMap((key) => {
    const value = report[key];
    return typeof value === "number" && Number.isFinite(value) ? [[key, value]] : [];
  }));
}

function codecDetails(codec: Record<string, unknown> | undefined) {
  if (!codec) return null;
  const allowedParameters = new Set([
    "stereo", "sprop-stereo", "useinbandfec", "usedtx", "minptime",
    "maxplaybackrate", "sprop-maxcapturerate", "maxaveragebitrate", "cbr",
  ]);
  return {
    mimeType: codec.mimeType,
    clockRate: codec.clockRate,
    channels: codec.channels,
    parameters: Object.fromEntries(String(codec.sdpFmtpLine ?? "").split(";").flatMap((entry) => {
      const [key, value] = entry.trim().split("=");
      return allowedParameters.has(key) && /^\d+$/.test(value ?? "") ? [[key, Number(value)]] : [];
    })),
  };
}

export function buildAudioDiagnosticsSnapshot(
  stats: RTCStatsReport,
  stream: MediaStream | null,
  video: HTMLVideoElement | null,
) {
  const reports: Array<Record<string, unknown>> = [];
  stats.forEach((report) => {
    if ((report.kind ?? report.mediaType) !== "audio") return;
    if (!["inbound-rtp", "outbound-rtp", "remote-inbound-rtp", "remote-outbound-rtp", "media-source"].includes(report.type)) return;
    reports.push({
      id: report.id,
      type: report.type,
      codec: codecDetails(stats.get(report.codecId)),
      ...numericMeasurements(report),
    });
  });

  // Follow the selected transport, not a potentially obsolete candidate pair.
  stats.forEach((report) => {
    if (report.type !== "transport" || !report.selectedCandidatePairId) return;
    const pair = stats.get(report.selectedCandidatePairId);
    if (pair) reports.push({ type: "selected-candidate-pair", ...numericMeasurements(pair) });
  });

  return {
    audioTracks: (stream?.getAudioTracks() ?? []).map((track) => {
      const settings = track.getSettings();
      return {
        enabled: track.enabled,
        muted: track.muted,
        readyState: track.readyState,
        contentHint: track.contentHint,
        settings: {
          sampleRate: settings.sampleRate,
          sampleSize: settings.sampleSize,
          channelCount: settings.channelCount,
          echoCancellation: settings.echoCancellation,
          noiseSuppression: settings.noiseSuppression,
          autoGainControl: settings.autoGainControl,
        },
      };
    }),
    playback: video ? {
      volume: video.volume,
      muted: video.muted,
      paused: video.paused,
      playbackRate: video.playbackRate,
      readyState: video.readyState,
      currentTime: video.currentTime,
    } : null,
    reports,
  };
}
