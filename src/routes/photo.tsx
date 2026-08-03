import { useNavigate, useParams } from "react-router-dom";
import { lazy, Suspense, useEffect, useState, cloneElement, MouseEvent } from "react";
import { Photo, Response } from "../models/gallery.ts";
import axios from "axios";
import {
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Divider,
  Image,
  Link,
  Switch,
  Tooltip
} from "@heroui/react";
import moment from "moment/moment";
import useMediaQuery from "../hooks/useMediaQuery.tsx";
import ManufactureIcon from "../components/manufacture_icon.tsx";
import DialogMap from "../components/dialog_map.tsx";
import { MdOutlineOpenInNew } from "react-icons/md";
import { IoCalendarOutline, IoLocationOutline } from "react-icons/io5";
import { PiMountains } from "react-icons/pi";
import { useTranslation } from "react-i18next";
import CameraName from "../components/camera_name.tsx";
import PanoramaLoadingFallback from "../components/panorama_loading_fallback.tsx";
import { RxQuestionMarkCircled } from "react-icons/rx";
import { TbPencil } from "react-icons/tb";
import Zoom from 'react-medium-image-zoom'
import useAuth from "../hooks/useAuth.ts";
import { geoAddressParts } from "../utils/geo_i18n.ts";
import usePageMetadata from "../hooks/usePageMetadata.ts";

const PanoramaViewer = lazy(() => import("../components/panorama_viewer.tsx"));

export default function PhotoPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [photo, setPhoto] = useState<Photo>()
  const isDesktop = useMediaQuery('(min-width: 960px)');
  const { t, i18n } = useTranslation()
  const { session } = useAuth();
  const [showHDR, setShowHDR] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setPhoto(undefined);

    void axios.get<Response<Photo>>('https://api.gallery.boar.ac.cn/photos/get', {
      params: { id },
      signal: controller.signal,
    }).then((res) => {
      if (res.data.payload.id.toString() === id) setPhoto(res.data.payload)
    }).catch(() => {
      if (!controller.signal.aborted) setPhoto(undefined)
    })

    return () => controller.abort();
  }, [id])

  const currentPhoto = photo?.id.toString() === id ? photo : undefined;
  const fallbackTitle = t("meta.photo.title", { id });
  const pageTitle = currentPhoto?.title?.trim()
    ? `${currentPhoto.title.trim()} · #${id}`
    : fallbackTitle;
  const pageDescription = currentPhoto?.description?.trim() || t("meta.photo.description", { id });
  usePageMetadata(pageTitle, pageDescription);

  if (!photo || photo.id.toString() !== id) return null;

  const locale = i18n.resolvedLanguage ?? i18n.language
  const city = photo.metadata.city
  const locationParts = city ? geoAddressParts(city, locale) : []
  const isPanorama = photo.type === "panorama";
  const copyrightText = `© ${moment(photo.metadata.datetime).year()} ${photo.author?.name ?? ""}`.trim();

  return (
    <div className='scrollbar-hide px-[10px] md:px-[20px] box-content pt-4 pb-12'>
      <div className='mb-8 md:mb-12 ml-2 pt-2 flex items-center justify-between gap-4'>
        <div className='text-5xl'>#{id}</div>
        {session && photo.author && session.author.id === photo.author.id ? (
          <Button
            variant="flat"
            startContent={<TbPencil size={18}/>}
            onPress={() => navigate(`/photo/${photo.id}/edit`)}
          >
            {t('photo.edit')}
          </Button>
        ) : null}
      </div>

      <Card
        isFooterBlurred
        radius="lg"
        className={`border-none ${isPanorama ? "aspect-video" : ""}`}
      >
        {
          isPanorama ?
            (photo.medium_file ?
              <Suspense
                fallback={
                  <PanoramaLoadingFallback/>
                }
              >
                <PanoramaViewer
                  mediumSrc={photo.medium_file.url}
                  largeSrc={photo.large_file?.url}
                  copyrightText={copyrightText}
                  height="100%"
                />
              </Suspense>
              : null)
            :
            <Zoom
              ZoomContent={({ buttonUnzoom, img, }) => <>
                {buttonUnzoom}
                {img ? cloneElement(img, {
                  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
                  // @ts-expect-error
                  draggable: false,
                  onContextMenu: (e: MouseEvent<HTMLImageElement>) => e.preventDefault()
                }) : null}
              </>}
            >
              <Image
                isBlurred
                className={`object-contain ${isDesktop ? 'max-h-128' : ''}`}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                src={showHDR ? photo.hdr_file!.url : photo.large_file!.url}
                width={showHDR ? photo.hdr_file!.width : photo.large_file!.width}
                height={showHDR ? photo.hdr_file!.height : photo.large_file!.height}
                style={{ height: 'auto' }}
              />
            </Zoom>
        }
        {!isPanorama ? (
          <CardFooter
            className="absolute bottom-1 right-1 z-10 w-auto justify-between overflow-hidden rounded-large border-1 border-white/20 py-1 font-normal shadow-small before:rounded-xl before:bg-white/10">
            <div className='text-tiny md:text-small text-white/80'>
              {copyrightText}
            </div>
          </CardFooter>
        ) : null}
      </Card>

      {
        !isPanorama && photo.hdr_file ?
          <div className='mt-4 flex justify-end'>
            <div className='flex justify-center items-center gap-2'>
              <Switch isSelected={showHDR} onValueChange={setShowHDR}>
                {t('photo.enable_hdr')}
              </Switch>
              <Tooltip
                content={t('photo.hdr_tooltip')}
                showArrow
              >
                <div>
                  <RxQuestionMarkCircled/>
                </div>
              </Tooltip>
            </div>
          </div>
          :
          null
      }

      <div className='gap-4 grid grid-cols-1 md:grid-cols-2 mt-4 pb-4'>
        <div>
          <Card>
            <CardBody>
              <div className='flex flex-col gap-1'>
                {
                  city ?
                    <div className='flex items-center text-default-500 gap-2'>
                      <IoLocationOutline className='shrink-0' size={20}/>
                      <div className='flex flex-wrap gap-x-3'>
                        <div className='flex gap-1'>
                          {locationParts.map((part, index) => {
                            const href = part.level === "prefecture"
                              ? `/prefecture/${city.prefecture.id}`
                              : part.level === "city"
                                ? `/prefecture/${city.prefecture.id}/city/${city.id}`
                                : undefined
                            return <Link key={part.level} color='foreground' className="font-bold" href={href}>
                              {part.name}{locale === "en" && index < locationParts.length - 1 ? "," : ""}
                            </Link>
                          })}
                        </div>
                        {
                          photo.metadata.place ?
                            <div className='flex items-center'>
                              <Link color='foreground'>{photo.metadata.place.name}</Link>
                            </div>
                            :
                            null
                        }
                      </div>
                    </div>
                    :
                    null
                }

                <div className='flex items-center text-default-500 gap-2'>
                  <IoCalendarOutline size={20}/>
                  <div>
                    {moment(photo.metadata.datetime).utcOffset(`+${photo.metadata.timezone.split('+')[1]}`).format('M/D HH:mm ([GMT]Z)')}
                  </div>
                </div>

                {
                  photo.metadata.altitude ?
                    <div className='flex items-center text-default-500 gap-2'>
                      <PiMountains size={20}/>
                      <div>
                        {parseFloat(photo.metadata.altitude.toFixed(2))}m
                      </div>
                    </div>
                    :
                    null
                }
              </div>
            </CardBody>
          </Card>

          <Card className='overflow-visible mt-4'>
            <CardHeader className='text-small font-semibold bg-default-100 py-2'>
              <ManufactureIcon name={photo.metadata.camera?.manufacture.name}/>
              <CameraName camera={photo.metadata.camera}/>
            </CardHeader>
            <CardBody className='text-small text-default-500 py-2 overflow-y-visible'>
              {photo.metadata.lens ?
                `${photo.metadata.lens.manufacture.name} ${photo.metadata.lens.model}`
                :
                t('unknown_lens')
              }
            </CardBody>
            <Divider className='bg-default-100'/>
            <CardFooter className='py-2 flex justify-around text-default-500'>
              <code className='text-small'>ISO {photo.metadata.photographic_sensitivity}</code>
              <code className='text-small text-default-300 font-extralight'>|</code>
              <code className='text-small'>ƒ{photo.metadata.f_number}</code>
              <code className='text-small text-default-300 font-extralight'>|</code>
              <code className='text-small'>{photo.metadata.exposure_time_rat} s</code>
              <code className='text-small text-default-300 font-extralight'>|</code>
              <code className='text-small'>{photo.metadata.focal_length} mm</code>
            </CardFooter>
          </Card>
        </div>

        {
          photo.metadata.location &&
            <Card className='overflow-hidden min-h-[200px] md:min-h-0' isFooterBlurred>
                <DialogMap coordinate={photo.metadata.location}/>
                <CardFooter
                    className="justify-between before:bg-white/10 border-white/20 border-1 overflow-hidden p-0 absolute before:rounded-xl rounded-large bottom-1 shadow-small right-1 z-10 w-auto font-normal">
                    <Button
                        className="text-tiny text-white bg-black/20"
                        variant="flat"
                        color="default"
                        radius="lg"
                        size="sm"
                        isIconOnly
                        onPress={() => {
                          window.open(`https://maps.google.com/?q=${photo.metadata.location!.latitude},${photo.metadata.location!.longitude}`)
                        }}
                    >
                        <MdOutlineOpenInNew size={16}/>
                    </Button>
                </CardFooter>
            </Card>
        }
      </div>
    </div>
  );
}
