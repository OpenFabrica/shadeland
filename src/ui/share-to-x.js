const SITE = 'https://openfabrica.github.io/shadeland/';
const LONGEST_SIDE = 1600;

function shrink(canvas) {
  const scale = Math.min(1, LONGEST_SIDE / Math.max(canvas.width, canvas.height)), small = document.createElement('canvas');
  small.width = Math.round(canvas.width * scale);
  small.height = Math.round(canvas.height * scale);
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
  return small;
}

export const writePost = ({ text, seed, wild }) => `${text}\n${SITE}?${new URLSearchParams({ seed, wild })}`;

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function copyPost(post, takePicture) {
  const picture = new Promise((resolve, reject) => takePicture((canvas) => shrink(canvas).toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png')));
  await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([post], { type: 'text/plain' }), 'image/png': picture })]);
}
