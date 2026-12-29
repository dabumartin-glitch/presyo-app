const WAIT = 3 * 60 * 1000;
const IDLE = 60 * 1000;
let worker = null;
let resting;
let lastId = 0;

function stop() {
  worker?.terminate();
  worker = null;
}

// Resolves to { photo, sure }. The first use needs internet, to fetch about 19 MB once.
export function cutOut(photo) {
  clearTimeout(resting);
  worker ??= new Worker(new URL('./cutout/worker.js', import.meta.url), { type: 'module' });
  const using = worker;
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    const finish = (act, value) => {
      clearTimeout(limit);
      using.removeEventListener('message', onMessage);
      using.removeEventListener('error', onError);
      clearTimeout(resting);
      resting = setTimeout(stop, IDLE);
      act(value);
    };
    const onMessage = ({ data }) => {
      if (data.id !== id) return;
      if (data.error) finish(reject, new Error(data.error));
      else finish(resolve, { photo: data.photo, sure: data.sure });
    };
    const onError = () => { finish(reject, new Error('Background removal could not start')); if (worker === using) stop(); };
    const limit = setTimeout(onError, WAIT);
    using.addEventListener('message', onMessage);
    using.addEventListener('error', onError);
    using.postMessage({ id, photo });
  });
}
