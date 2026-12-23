// One microphone for the whole visit: the phone asks for permission once, not at every recitation.
// Between recitations the track is only muted; after a long pause it is let go.
let stream: MediaStream | null = null;
let idle = 0;

export async function getMic(): Promise<MediaStream> {
  clearTimeout(idle);
  if (stream && stream.getAudioTracks().some((t) => t.readyState === "live")) {
    stream.getAudioTracks().forEach((t) => (t.enabled = true));
    return stream;
  }
  stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  return stream;
}

export function releaseMic() {
  stream?.getAudioTracks().forEach((t) => (t.enabled = false));
  clearTimeout(idle);
  idle = window.setTimeout(() => {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  }, 20 * 60_000);
}
