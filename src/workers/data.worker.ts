import { convertData } from '../lib/dataFormats';

self.onmessage = ({ data }: MessageEvent<Parameters<typeof convertData>>) => {
  self.postMessage(convertData(...data));
};
