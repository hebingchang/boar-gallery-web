export interface PhotoHdrFileInfo {
  size: number;
  digest: string;
  width: number;
  height: number;
}

export interface PhotoHdrUpdate {
  upload_token: string;
  original_name: string;
  file: PhotoHdrFileInfo;
}

export interface AddPhotoHdrInput {
  hdr: PhotoHdrUpdate;
}

export interface DeletePhotoHdrInput {
  delete_hdr: true;
}

export interface PhotoHdrPresignRequest {
  type: "photo_hdr";
  storage: "jcloud";
  naming_date: string;
  source_digest: string;
  has_hdr: false;
}

const MAX_FILE_TYPE_BOX_SIZE = 64 * 1024;

function fourCharacters(bytes: Uint8Array, offset: number) {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

export async function hasAvifFileSignature(file: Blob) {
  if (file.size < 16) return false;

  const header = new Uint8Array(await file.slice(0, 24).arrayBuffer());
  if (header.length < 16 || fourCharacters(header, 4) !== "ftyp") return false;

  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  let boxSize = view.getUint32(0);
  let brandOffset = 8;
  if (boxSize === 1) {
    if (header.length < 24 || view.getUint32(8) !== 0) return false;
    boxSize = view.getUint32(12);
    brandOffset = 16;
  } else if (boxSize === 0) {
    boxSize = file.size;
  }

  const compatibleBrandsOffset = brandOffset + 8;
  if (
    boxSize < compatibleBrandsOffset ||
    boxSize > file.size ||
    boxSize > MAX_FILE_TYPE_BOX_SIZE ||
    (boxSize - compatibleBrandsOffset) % 4 !== 0
  ) {
    return false;
  }

  const box = boxSize <= header.length
    ? header.subarray(0, boxSize)
    : new Uint8Array(await file.slice(0, boxSize).arrayBuffer());
  const majorBrand = fourCharacters(box, brandOffset);
  if (majorBrand === "avif" || majorBrand === "avis") return true;

  for (let offset = compatibleBrandsOffset; offset + 4 <= box.length; offset += 4) {
    const brand = fourCharacters(box, offset);
    if (brand === "avif" || brand === "avis") return true;
  }
  return false;
}

function namingDateFromDatetime(datetime: string, timezone: string) {
  const timestamp = Date.parse(datetime);
  const timezoneMatch = timezone.match(/^(?:UTC)?([+-])(\d{2}):(\d{2})$/);
  if (!Number.isFinite(timestamp) || !timezoneMatch) {
    throw new Error("Photo datetime and timezone must be valid");
  }

  const hours = Number(timezoneMatch[2]);
  const minutes = Number(timezoneMatch[3]);
  if (hours > 23 || minutes > 59) throw new Error("Photo datetime and timezone must be valid");

  const direction = timezoneMatch[1] === "+" ? 1 : -1;
  const offsetMilliseconds = direction * (hours * 60 + minutes) * 60_000;
  return new Date(timestamp + offsetMilliseconds).toISOString().slice(0, 10);
}

export function buildPhotoHdrPresignRequest(
  photoDatetime: string,
  photoTimezone: string,
  sourceDigest: string,
): PhotoHdrPresignRequest {
  if (!/^[0-9a-f]{32}$/.test(sourceDigest)) {
    throw new Error("HDR source digest must be a lowercase MD5 hash");
  }

  return {
    type: "photo_hdr",
    storage: "jcloud",
    naming_date: namingDateFromDatetime(photoDatetime, photoTimezone),
    source_digest: sourceDigest,
    has_hdr: false,
  };
}

export function buildPhotoHdrUpdateInput(
  uploadToken: string,
  originalName: string,
  file: PhotoHdrFileInfo,
): AddPhotoHdrInput {
  if (!uploadToken.trim()) throw new Error("HDR upload token is required");
  if (!originalName.trim()) throw new Error("HDR original name is required");

  return {
    hdr: {
      upload_token: uploadToken,
      original_name: originalName,
      file,
    },
  };
}

export function buildDeletePhotoHdrInput(): DeletePhotoHdrInput {
  return { delete_hdr: true };
}
