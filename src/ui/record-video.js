const WIDEST = 1920, TALLEST = 1080;
const FRAMES_PER_SECOND = 30, BITS_PER_SECOND = 12e6;
const SHARING_BAR_SETTLES = 600;
const FORMATS_FOR_X = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2'];

export const findVideoFormat = () => navigator.mediaDevices?.getDisplayMedia && FORMATS_FOR_X.find((format) => globalThis.MediaRecorder?.isTypeSupported(format));

export async function recordTab({ format, soundTracks }) {
  const tab = await navigator.mediaDevices.getDisplayMedia({
    video: { width: { max: WIDEST }, height: { max: TALLEST }, frameRate: { max: FRAMES_PER_SECOND } },
    audio: false, preferCurrentTab: true, selfBrowserSurface: 'include',
  });
  const [pictures] = tab.getVideoTracks();
  try {
    await new Promise((resolve) => setTimeout(resolve, SHARING_BAR_SETTLES));
    const recorder = new MediaRecorder(new MediaStream([pictures, ...soundTracks]), { mimeType: format, videoBitsPerSecond: BITS_PER_SECOND });
    const stop = () => recorder.state === 'recording' && recorder.stop();
    const finished = new Promise((resolve, reject) => {
      recorder.ondataavailable = ({ data: video }) => (video.size ? resolve(video) : reject(new Error('empty video')));
      recorder.onerror = ({ error }) => reject(error);
    });
    pictures.onended = stop;
    recorder.start();
    return { stop, finished: finished.finally(() => pictures.stop()) };
  } catch (error) {
    pictures.stop();
    throw error;
  }
}
