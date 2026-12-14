import { detectImageFileExtension } from '../../../../../../../shared/file-content/image-file-signature'

/** `pages`: a multi-page TIFF, which one JPEG can't carry. */
export type AgentImageConvertResponse =
  | { ok: true; jpeg: ArrayBuffer }
  | { ok: false; reason: 'pages' | 'failed'; error: string }

self.onmessage = ({ data }: MessageEvent<ArrayBuffer>): void => {
  const kind = detectImageFileExtension(new Uint8Array(data, 0, Math.min(16, data.byteLength)))
  self.postMessage({
    ok: false,
    reason: 'failed',
    error:
      kind === 'heic' || kind === 'heif' || kind === 'tiff'
        ? 'HEIC, HEIF and TIFF conversion is disabled in hard-slim builds'
        : 'Not a HEIC, HEIF or TIFF image'
  } satisfies AgentImageConvertResponse)
}
