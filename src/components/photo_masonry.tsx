import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Photo, Response } from "../models/gallery.ts";
import { Card, CardFooter, CardBody, useDisclosure } from "@heroui/react";
import useMediaQuery from "../hooks/useMediaQuery.tsx";
import PhotoModal from "../components/photo_modal.tsx";
import MasonryImage from "./masonry_image.tsx";
import useMasonryPositioner, { masonryImageHeight } from "../hooks/useMasonryPositioner.ts";
import { useWindowSize } from "@react-hook/window-size";
import {
  useContainerPosition,
  useInfiniteLoader,
  useMasonry,
  useResizeObserver,
  useScroller
} from "masonic";
import { useNavigate, useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { TbPanoramaHorizontal } from "react-icons/tb";
import { geoAddress, geoName } from "../utils/geo_i18n.ts";


export default function PhotoMasonry(props: { prefectureId?: string, cityId?: string }) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [selectedPhoto, setSelectedPhoto] = useState<Photo | null>(null)
  const isDesktop = useMediaQuery('(min-width: 960px)');
  const loadedIndex = useRef<{ startIndex: number, stopIndex: number }[]>([]);
  const { isOpen, onOpen, onClose } = useDisclosure();
  const navigate = useNavigate()
  // present when this masonry renders inside the /map photo-list overlay:
  // place links must then stay under /map so the map keeps living underneath
  const overlay = useOutletContext<{ inMap?: boolean } | undefined>()

  const containerRef = useRef(null);
  const [windowWidth, height] = useWindowSize();
  const { offset, width } = useContainerPosition(containerRef, [
    windowWidth,
    height
  ]);
  const positioner = useMasonryPositioner(
    { width, columnGutter: 8, columnCount: isDesktop ? 3 : 2 },
    photos,
    (photo, columnWidth) => masonryImageHeight(photo.thumb_file, columnWidth),
  );
  const resizeObserver = useResizeObserver(positioner);
  const { scrollTop, isScrolling } = useScroller(offset);
  const query = useMemo(() => ({
    prefecture_id: props.prefectureId && props.prefectureId !== '0' ? props.prefectureId : undefined,
    city_id: props.cityId && props.cityId !== '0' ? props.cityId : undefined,
  }), [props.cityId, props.prefectureId])

  useEffect(() => {
    // a superseded first page (StrictMode's second mount in dev) must not land
    // after more pages were appended: it would shrink the list under masonic
    const controller = new AbortController()
    axios.get<Response<Photo[]>>('https://api.gallery.boar.ac.cn/photos/all', {
      params: {
        ...query,
        page_size: 20
      },
      signal: controller.signal,
    }).then(res => {
      setPhotos(res.data.payload)
    }).catch((err) => {
      if (!axios.isCancel(err)) throw err
    })
    return () => controller.abort()
  }, [query])

  const maybeLoadMore = useInfiniteLoader((startIndex, stopIndex, items) => {
    if (loadedIndex.current.find((e) => e.startIndex === startIndex && e.stopIndex === stopIndex)) {
      return;
    }
    loadedIndex.current.push({ startIndex, stopIndex })

    const lastDate = (items[items.length - 1] as Photo).metadata.datetime
    axios.get<Response<Photo[]>>('https://api.gallery.boar.ac.cn/photos/all', {
      params: {
        ...query,
        page_size: stopIndex - startIndex,
        last_datetime: lastDate,
      }
    }).then((res) => {
      if (res.data.payload.length > 0) {
        setPhotos((current) => [...current, ...res.data.payload]);
      }
    })
  }, {
    isItemLoaded: (index, items) => !!items[index],
  });

  const openPhotoModal = useCallback((photo: Photo) => {
    history.pushState({}, '', `/photo/${photo.id}`)
    setSelectedPhoto(photo)
    onOpen()
  }, [onOpen])

  const renderMasonryCard = useCallback(({ data }: { data: Photo }) => (
    <MasonryCard data={data} onOpenPhoto={openPhotoModal}/>
  ), [openPhotoModal])

  const handlePhotoModalOpenChange = useCallback((nextIsOpen: boolean, path?: string) => {
    if (nextIsOpen) return

    onClose()
    if (path) {
      navigate(overlay?.inMap && path.startsWith('/prefecture') ? `/map${path}` : path)
    } else {
      history.back()
    }
  }, [navigate, onClose, overlay])

  const masonry = useMasonry({
    positioner,
    resizeObserver,
    scrollTop,
    isScrolling,
    height,
    containerRef,
    items: photos,
    overscanBy: 3,
    itemHeightEstimate: 0,
    onRender: maybeLoadMore,
    render: renderMasonryCard,
    itemKey: (item) => item.id,
  })

  return <>
    {masonry}
    {selectedPhoto ? (
      <PhotoModal
        key={selectedPhoto.id}
        photo={selectedPhoto}
        isOpen={isOpen}
        onOpenChange={handlePhotoModalOpenChange}
      />
    ) : null}
  </>
}

const MasonryCard = ({ data, onOpenPhoto }: { data: Photo, onOpenPhoto: (photo: Photo) => void }) => {
  const isDesktop = useMediaQuery('(min-width: 960px)');
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language

  const openPhotoModal = () => onOpenPhoto(data)

  return <Card
    radius="lg"
    className="border-none"
    isPressable={isDesktop}
    onPress={isDesktop ? openPhotoModal : undefined}
  >
    <CardBody className="relative overflow-visible p-0" onClick={isDesktop ? undefined : openPhotoModal}>
      <MasonryImage src={data.thumb_file.url} width={data.thumb_file.width} height={data.thumb_file.height}/>
      {data.type === "panorama" ? (
        <span
          role="img"
          aria-label={t("upload.type.panorama")}
          title={t("upload.type.panorama")}
          className="pointer-events-none absolute right-2 top-2 z-20 flex items-center justify-center rounded-full bg-black/40 p-1.5 text-white/90 backdrop-blur-sm"
        >
          <TbPanoramaHorizontal size={15}/>
        </span>
      ) : null}
    </CardBody>
    {
      data.metadata.city ?
        <CardFooter className="text-small justify-between flex-wrap">
          <b>
            {geoAddress(data.metadata.city, locale, false)}
          </b>
          <p className="text-default-500">
            {geoName(data.metadata.city.prefecture.country, locale, {
              countryCode: data.metadata.city.prefecture.country.code,
              level: "country",
            })}
          </p>
        </CardFooter>
        :
        null
    }

  </Card>
};
