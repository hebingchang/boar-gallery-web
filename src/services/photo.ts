import axios from "axios";
import type { Photo, PhotoClusterItem, PhotoType, Response } from "../models/gallery.ts";

const API_ORIGIN = "https://api.gallery.boar.ac.cn";

export type UpdatedPhotoInfo = Pick<Photo, "id" | "title" | "description" | "type">;

export interface UpdatePhotoInput {
  title: string | null;
  description: string | null;
  type: PhotoType;
}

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

export async function getPhotoClusters(countryId: number, signal?: AbortSignal): Promise<PhotoClusterItem[]> {
  const response = await axios.get<Response<PhotoClusterItem[]>>(`${API_ORIGIN}/photos/cluster`, {
    params: { country_id: countryId },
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

export async function deletePhoto(id: number, token: string): Promise<void> {
  await axios.delete(`${API_ORIGIN}/photos/${id}`, {
    headers: authorizationHeader(token),
  });
}
