export interface ParsedID3Tags {
  title?: string;
  artist?: string;
  album?: string;
  coverDataUrl?: string;
  embeddedLyrics?: string;
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function removeUnsynchronization(bytes: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i++) {
    out.push(bytes[i]);
    if (bytes[i] === 0xff && i + 1 < bytes.length && bytes[i + 1] === 0x00) {
      i++;
    }
  }
  return new Uint8Array(out);
}

function decodeTextBytes(encodingByte: number, raw: Uint8Array): string {
  if (raw.length === 0) return '';

  let text = '';
  try {
    if (encodingByte === 0) {
      // ISO-8859-1
      text = new TextDecoder('latin1').decode(raw);
    } else if (encodingByte === 1) {
      // UTF-16 with BOM
      if (raw.length >= 2 && raw[0] === 0xfe && raw[1] === 0xff) {
        text = new TextDecoder('utf-16be').decode(raw.subarray(2));
      } else if (raw.length >= 2 && raw[0] === 0xff && raw[1] === 0xfe) {
        text = new TextDecoder('utf-16le').decode(raw.subarray(2));
      } else {
        text = new TextDecoder('utf-16le').decode(raw);
      }
    } else if (encodingByte === 2) {
      text = new TextDecoder('utf-16be').decode(raw);
    } else {
      text = new TextDecoder('utf-8').decode(raw);
    }
  } catch {
    text = new TextDecoder('utf-8', { fatal: false }).decode(raw);
  }

  return text.replace(/\0+$/g, '').replace(/\0/g, ' ').trim();
}

function findNullTerminator(bytes: Uint8Array, start: number, encodingByte: number): number {
  const isTwoByte = encodingByte === 1 || encodingByte === 2;
  if (isTwoByte) {
    for (let i = start; i + 1 < bytes.length; i += 2) {
      if (bytes[i] === 0 && bytes[i + 1] === 0) {
        return i;
      }
    }
    return bytes.length;
  }
  for (let i = start; i < bytes.length; i++) {
    if (bytes[i] === 0) return i;
  }
  return bytes.length;
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: safeMime,
    });
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : undefined);
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(blob);
  });
}

function parseAPICFrame(data: Uint8Array, version: number): { mime: string; pictureType: number; imageBytes: Uint8Array } | null {
  if (data.length < 4) return null;
  const encoding = data[0];
  let offset = 1;
  let mime = 'image/jpeg';

  if (version === 2) {
    // ID3v2.2 PIC frame has 3-byte image format ("JPG" / "PNG")
    const fmt = String.fromCharCode(data[1], data[2], data[3]).toUpperCase();
    mime = fmt === 'PNG' ? 'image/png' : 'image/jpeg';
    offset = 4;
  } else {
    const mimeEnd = findNullTerminator(data, offset, 0);
    mime = new TextDecoder('latin1').decode(data.subarray(offset, mimeEnd)).trim() || 'image/jpeg';
    if (mime === '-->') return null; // external URL reference, skip
    if (!mime.includes('/')) {
      mime = mime.toLowerCase() === 'png' ? 'image/png' : 'image/jpeg';
    }
    offset = mimeEnd + 1;
  }

  if (offset >= data.length) return null;
  const pictureType = data[offset];
  offset += 1;

  // Description terminated by encoding null
  const descEnd = findNullTerminator(data, offset, encoding);
  const step = encoding === 1 || encoding === 2 ? 2 : 1;
  offset = Math.min(data.length, descEnd + step);

  if (offset >= data.length) return null;
  const imageBytes = data.subarray(offset);
  if (imageBytes.length < 16) return null;

  return { mime, pictureType, imageBytes };
}

function parseUSLTFrame(data: Uint8Array): string | undefined {
  if (data.length < 5) return undefined;
  const encoding = data[0];
  // 3 bytes language
  let offset = 4;
  const descEnd = findNullTerminator(data, offset, encoding);
  const step = encoding === 1 || encoding === 2 ? 2 : 1;
  offset = Math.min(data.length, descEnd + step);
  if (offset >= data.length) return undefined;
  const lyrics = decodeTextBytes(encoding, data.subarray(offset));
  return lyrics || undefined;
}

function parseID3v1(tailBytes: Uint8Array): ParsedID3Tags {
  if (tailBytes.length < 128) return {};
  const tagOffset = tailBytes.length - 128;
  const header = String.fromCharCode(tailBytes[tagOffset], tailBytes[tagOffset + 1], tailBytes[tagOffset + 2]);
  if (header !== 'TAG') return {};

  const decoder = new TextDecoder('latin1');
  const clean = (start: number, len: number) =>
    decoder.decode(tailBytes.subarray(tagOffset + start, tagOffset + start + len)).replace(/\0+$/g, '').trim();

  const title = clean(3, 30);
  const artist = clean(33, 30);
  const album = clean(63, 30);

  return {
    title: title || undefined,
    artist: artist || undefined,
    album: album || undefined,
  };
}

export async function parseID3FromFile(file: File): Promise<ParsedID3Tags> {
  const result: ParsedID3Tags = {};

  try {
    // Read first 10 bytes to inspect ID3v2 header
    const headerBuf = await file.slice(0, Math.min(10, file.size)).arrayBuffer();
    const headerView = new DataView(headerBuf);

    let bestPicture: { mime: string; pictureType: number; imageBytes: Uint8Array } | null = null;

    if (
      headerBuf.byteLength >= 10 &&
      headerView.getUint8(0) === 0x49 && // 'I'
      headerView.getUint8(1) === 0x44 && // 'D'
      headerView.getUint8(2) === 0x33 // '3'
    ) {
      const majorVersion = headerView.getUint8(3);
      const flags = headerView.getUint8(5);
      const tagSize = readSynchsafeInt(headerView, 6);
      // Cap tag read at 12 MB for safety
      const readSize = Math.min(file.size, 10 + tagSize, 12 * 1024 * 1024);
      const tagBuf = await file.slice(10, readSize).arrayBuffer();
      let tagBytes: Uint8Array = new Uint8Array(tagBuf);

      const hasGlobalUnsync = (flags & 0x80) !== 0;
      const hasExtendedHeader = (flags & 0x40) !== 0;

      if (hasGlobalUnsync && majorVersion <= 3) {
        tagBytes = removeUnsynchronization(tagBytes);
      }

      let offset = 0;
      if (hasExtendedHeader && tagBytes.length >= 4) {
        const extView = new DataView(tagBytes.buffer, tagBytes.byteOffset, tagBytes.byteLength);
        const extSize = majorVersion === 4 ? readSynchsafeInt(extView, 0) : extView.getUint32(0, false);
        offset += majorVersion === 4 ? extSize : extSize + 4;
      }

      const view = new DataView(tagBytes.buffer, tagBytes.byteOffset, tagBytes.byteLength);

      while (offset < tagBytes.length) {
        if (tagBytes[offset] === 0) break; // Padding reached

        let frameId = '';
        let frameSize = 0;
        let frameFlags = 0;
        let frameHeaderLen = 10;

        if (majorVersion === 2) {
          if (offset + 6 > tagBytes.length) break;
          frameId = String.fromCharCode(tagBytes[offset], tagBytes[offset + 1], tagBytes[offset + 2]);
          frameSize = (tagBytes[offset + 3] << 16) | (tagBytes[offset + 4] << 8) | tagBytes[offset + 5];
          frameHeaderLen = 6;
        } else {
          if (offset + 10 > tagBytes.length) break;
          frameId = String.fromCharCode(
            tagBytes[offset],
            tagBytes[offset + 1],
            tagBytes[offset + 2],
            tagBytes[offset + 3]
          );
          frameSize =
            majorVersion === 4
              ? readSynchsafeInt(view, offset + 4)
              : view.getUint32(offset + 4, false);
          frameFlags = view.getUint16(offset + 8, false);
        }

        if (!/^[A-Z0-9]{3,4}$/.test(frameId) || frameSize <= 0) break;
        const dataStart = offset + frameHeaderLen;
        const dataEnd = Math.min(tagBytes.length, dataStart + frameSize);
        let frameData: Uint8Array = tagBytes.subarray(dataStart, dataEnd);

        // Handle ID3v2.4 per-frame unsync or data length indicator
        if (majorVersion === 4) {
          const hasDataLen = (frameFlags & 0x0001) !== 0;
          const hasFrameUnsync = (frameFlags & 0x0002) !== 0;
          if (hasDataLen && frameData.length > 4) {
            frameData = frameData.subarray(4);
          }
          if (hasFrameUnsync) {
            frameData = removeUnsynchronization(frameData);
          }
        }

        if ((frameId === 'TIT2' || frameId === 'TT2') && frameData.length > 1) {
          const val = decodeTextBytes(frameData[0], frameData.subarray(1));
          if (val) result.title = val;
        } else if ((frameId === 'TPE1' || frameId === 'TP1') && frameData.length > 1) {
          const val = decodeTextBytes(frameData[0], frameData.subarray(1));
          if (val) result.artist = val;
        } else if ((frameId === 'TPE2' || frameId === 'TP2') && !result.artist && frameData.length > 1) {
          const val = decodeTextBytes(frameData[0], frameData.subarray(1));
          if (val) result.artist = val;
        } else if ((frameId === 'TALB' || frameId === 'TAL') && frameData.length > 1) {
          const val = decodeTextBytes(frameData[0], frameData.subarray(1));
          if (val) result.album = val;
        } else if (frameId === 'APIC' || frameId === 'PIC') {
          const pic = parseAPICFrame(frameData, majorVersion);
          if (pic) {
            // Prefer Front Cover (0x03) over other picture types
            if (!bestPicture || (pic.pictureType === 3 && bestPicture.pictureType !== 3)) {
              bestPicture = pic;
            }
          }
        } else if ((frameId === 'USLT' || frameId === 'ULT') && !result.embeddedLyrics) {
          const lyr = parseUSLTFrame(frameData);
          if (lyr) result.embeddedLyrics = lyr;
        }

        offset = dataStart + frameSize;
      }

      if (bestPicture) {
        result.coverDataUrl = await bytesToDataUrl(bestPicture.imageBytes, bestPicture.mime);
      }
    }

    // Fallback to ID3v1 if title/artist/album missing
    if ((!result.title || !result.artist || !result.album) && file.size >= 128) {
      const tailBuf = await file.slice(file.size - 128, file.size).arrayBuffer();
      const v1 = parseID3v1(new Uint8Array(tailBuf));
      if (!result.title && v1.title) result.title = v1.title;
      if (!result.artist && v1.artist) result.artist = v1.artist;
      if (!result.album && v1.album) result.album = v1.album;
    }
  } catch {
    // Ignore malformed tag bytes and fall back to filename parsing
  }

  return result;
}
