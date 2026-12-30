const UPLOAD_TIMEOUT_MS = 3 * 60 * 1000;

export interface UploadOptions {
  onProgress?: (sentShare: number) => void;
  signal?: AbortSignal;
}

interface FileRequest extends UploadOptions {
  url: string;
  headers: Readonly<Record<string, string>>;
  file: File;
}

export interface UploadResponse {
  status: number;
  body: unknown;
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function sendFile({
  url,
  headers,
  file,
  onProgress,
  signal,
}: FileRequest): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const abort = () => request.abort();
    const refuse = (error: Error) => () => reject(error);

    request.open('POST', url);
    request.timeout = UPLOAD_TIMEOUT_MS;
    Object.entries(headers).forEach(([name, value]) => request.setRequestHeader(name, value));
    request.upload.onprogress = ({ loaded, total }) => {
      if (total > 0) onProgress?.(loaded / total);
    };
    request.onload = () =>
      resolve({ status: request.status, body: parseBody(request.responseText) });
    request.onerror = refuse(new TypeError('Failed to fetch'));
    request.ontimeout = refuse(new DOMException('The upload took too long', 'TimeoutError'));
    request.onabort = refuse(new DOMException('The upload was cancelled', 'AbortError'));
    request.onloadend = () => signal?.removeEventListener('abort', abort);

    if (signal?.aborted) {
      reject(new DOMException('The upload was cancelled', 'AbortError'));
      return;
    }
    signal?.addEventListener('abort', abort);
    const form = new FormData();
    form.append('file', file);
    request.send(form);
  });
}
