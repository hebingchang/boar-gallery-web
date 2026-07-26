import axios from "axios";
import type { Country, Response } from "../models/gallery.ts";

const API_ORIGIN = "https://api.gallery.boar.ac.cn";

export async function getCountries(signal?: AbortSignal): Promise<Country[]> {
  const response = await axios.get<Response<Country[]>>(`${API_ORIGIN}/geo/countries`, { signal });
  return response.data.payload;
}
