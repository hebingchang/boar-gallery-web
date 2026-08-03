import PhotoMasonry from "../components/photo_masonry.tsx";
import { useNavigate, useOutletContext, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import axios from "axios";
import { Prefecture, Response } from "../models/gallery.ts";
import { Button, Chip, Select, SelectItem } from "@heroui/react";
import { TbMap } from "react-icons/tb";
import { useTranslation } from "react-i18next";
import { geoName } from "../utils/geo_i18n.ts";
import usePageMetadata from "../hooks/usePageMetadata.ts";

export default function PrefecturePage() {
  const params = useParams()
  const [prefecture, setPrefecture] = useState<Prefecture>()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate();
  // set when this page is the overlay riding on the map route; navigation then
  // stays under /map so the map keeps living underneath
  const overlay = useOutletContext<{ inMap?: boolean } | undefined>()
  const base = overlay?.inMap ? '/map' : ''

  useEffect(() => {
    const controller = new AbortController();
    setPrefecture(undefined);

    void axios.get<Response<Prefecture>>('https://api.gallery.boar.ac.cn/geo/prefecture', {
      params: {
        id: params.prefectureId,
        with_cities: true
      },
      signal: controller.signal,
    }).then((res) => {
      if (res.data.payload.id.toString() === params.prefectureId) setPrefecture(res.data.payload)
    }).catch(() => {
      if (!controller.signal.aborted) setPrefecture(undefined)
    })

    return () => controller.abort();
  }, [params.prefectureId]);

  const currentPrefecture = prefecture?.id.toString() === params.prefectureId
    ? prefecture
    : undefined
  const locale = i18n.resolvedLanguage ?? i18n.language
  const countryCode = currentPrefecture?.country.code ?? ""
  const prefectureName = currentPrefecture && countryCode
    ? geoName(currentPrefecture, locale, { countryCode, level: "prefecture" })
    : t("meta.prefecture.title")
  const selectedCity = params.cityId
    ? currentPrefecture?.cities?.find((city) => city.id.toString() === params.cityId)
    : undefined
  const areaName = selectedCity && countryCode
    ? geoName(selectedCity, locale, { countryCode, level: "city" })
    : prefectureName
  usePageMetadata(areaName, t("meta.prefecture.description", { name: areaName }));

  if (!currentPrefecture) return null;
  const cities = currentPrefecture.cities ?? []
  const areas = [{
    id: 0,
    name: t('prefecture.all_area', { name: prefectureName }),
    photos_count: cities.reduce((sum, city) => sum + city.photos_count, 0)
  }, ...cities.map((city) => ({
    id: city.id,
    name: geoName(city, locale, { countryCode, level: "city" }),
    photos_count: city.photos_count,
  }))]

  return <div className='px-2 pt-4 pb-12'>
    {
      overlay?.inMap &&
      <Button
        size='sm'
        variant='flat'
        className='ml-2 mt-1 mb-2'
        startContent={<TbMap size={16}/>}
        onPress={() => navigate('/map')}
      >
        {t('map.back_to_map')}
      </Button>
    }

    <div className='text-5xl mb-4 md:mb-6 ml-2 pt-2'>
      {prefectureName}
    </div>

    <div className='mb-8 md:mb-12'>
      <Select label={t('prefecture.city')} selectedKeys={[params.cityId ?? '0']} onChange={(e) => {
        if (e.target.value === '0') {
          navigate(`${base}/prefecture/${params.prefectureId}`)
        } else {
          navigate(`${base}/prefecture/${params.prefectureId}/city/${e.target.value}`)
        }
      }}>
        {areas.map((c) => (
          <SelectItem key={c.id} textValue={c.name} endContent={<Chip>{c.photos_count}</Chip>}>
            {c.name}
          </SelectItem>
        ))}
      </Select>
    </div>

    <div>
      {
        !params.cityId ?
          <PhotoMasonry prefectureId={params.prefectureId} key={'0'}/>
          :
          <PhotoMasonry cityId={params.cityId} key={params.cityId}/>
      }
    </div>
  </div>
}
