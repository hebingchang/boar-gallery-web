import axios from "axios";
import type { Photo, PhotoClusterItem, PhotoType, Response } from "../models/gallery.ts";
import type { ClusterBounds } from "../utils/cluster_bounds.ts";
import {
  buildDeletePhotoHdrInput,
  type PhotoHdrUpdate,
} from "./photo_hdr_contract.ts";

const API_ORIGIN = "https://api.gallery.boar.ac.cn";

export interface UpdatedPhotoInfo {
  id: Photo["id"];
  title: string | null;
  description: string | null;
  type: PhotoType;
}

interface PhotoInfoUpdateFields {
  title?: string | null;
  description?: string | null;
  type?: PhotoType;
}

type AtLeastOnePhotoInfoUpdate = {
  [Key in keyof PhotoInfoUpdateFields]-?:
    Required<Pick<PhotoInfoUpdateFields, Key>> &
    Partial<Omit<PhotoInfoUpdateFields, Key>>
}[keyof PhotoInfoUpdateFields];

export type UpdatePhotoInput =
  | (AtLeastOnePhotoInfoUpdate & { hdr?: never; delete_hdr?: never })
  | (PhotoInfoUpdateFields & { hdr: PhotoHdrUpdate; delete_hdr?: never })
  | (PhotoInfoUpdateFields & { hdr?: never; delete_hdr: true });

export function buildPhotoUpdateInput(
  title: string,
  description: string,
  type: PhotoType,
): UpdatePhotoInput {
  return {
    title: title.trim() || null,
    description: description.trim() || null,
    type,
  };
}

function authorizationHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export async function getPhoto(id: number, signal?: AbortSignal) {
  const response = await axios.get<Response<Photo>>(`${API_ORIGIN}/photos/get`, {
    params: { id },
    signal,
  });
  return response.data.payload;
}

export async function getPhotoClusters(bounds: ClusterBounds, signal?: AbortSignal): Promise<PhotoClusterItem[]> {
  const response = await axios.get<Response<PhotoClusterItem[]>>(`${API_ORIGIN}/photos/cluster`, {
    params: {
      min_longitude: bounds.west,
      min_latitude: bounds.south,
      max_longitude: bounds.east,
      max_latitude: bounds.north,
    },
    signal,
  });
  return response.data.payload;
}

export async function updatePhoto(id: number, input: UpdatePhotoInput, token: string) {
  const response = await axios.patch<Response<UpdatedPhotoInfo>>(
    `${API_ORIGIN}/photos/${id}`,
    input,
    { headers: authorizationHeader(token) },
  );
  return response.data.payload;
}

export function deletePhotoHdr(id: number, token: string) {
  return updatePhoto(id, buildDeletePhotoHdrInput(), token);
}

export async function deletePhoto(id: number, token: string): Promise<void> {
  await axios.delete(`${API_ORIGIN}/photos/${id}`, {
    headers: authorizationHeader(token),
  });
}
