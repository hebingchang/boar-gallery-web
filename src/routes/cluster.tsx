import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Country, Photo, PhotoClusterItem } from "../models/gallery.ts";
import axios from "axios";
import { MapTokenContext, MapType } from "../contexts/map_token.tsx";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { mapkitLanguage } from "../components/mapkit_loader.ts";
import PhotoModal from "../components/photo_modal.tsx";
import AppleClusterMap from "../components/apple_cluster_map.tsx";
import MapboxClusterMap from "../components/mapbox_cluster_map.tsx";
import { getPhoto, getPhotoClusters } from "../services/photo.ts";
import { getCountries } from "../services/geo.ts";

export default function ClusterPage() {
  const navigate = useNavigate()
  const { i18n } = useTranslation()
  const [clusterItems, setClusterItems] = useState<PhotoClusterItem[]>([])
  const [country, setCountry] = useState<Country>()
  const [selectedPhoto, setSelectedPhoto] = useState<Photo>()
  const [photoModalOpen, setPhotoModalOpen] = useState(false)
  const token = useContext(MapTokenContext)

  useEffect(() => {
    const aborter = new AbortController()
    getCountries(aborter.signal)
      .then((countries) => setCountry(countries[0]))
      .catch((error) => { if (!axios.isCancel(error)) throw error })
    return () => aborter.abort()
  }, []);

  useEffect(() => {
    if (!country) return;
    const aborter = new AbortController()
    getPhotoClusters(country.id, aborter.signal)
      .then(setClusterItems)
      .catch((error) => { if (!axios.isCancel(error)) throw error })
    return () => aborter.abort()
  }, [country])

  // The photo modal needs a full Photo (it reads metadata on first render),
  // while the cluster feed only carries id + thumb — fetch, then open. Same
  // pushState pattern as PhotoMasonry so closing goes back to /cluster. The
  // in-flight guard keeps a double-click's second click event from pushing a
  // second history entry.
  const openingPhotoRef = useRef(false)
  const openPhoto = useCallback((item: PhotoClusterItem) => {
    if (openingPhotoRef.current) return
    if (selectedPhoto?.id === item.id) {
      // Reopening the same photo needs no refetch — the modal refreshes itself.
      history.pushState({}, '', `/photo/${item.id}`)
      setPhotoModalOpen(true)
      return
    }
    openingPhotoRef.current = true
    getPhoto(item.id).then((photo) => {
      history.pushState({}, '', `/photo/${item.id}`)
      setSelectedPhoto(photo)
      setPhotoModalOpen(true)
    }).finally(() => {
      openingPhotoRef.current = false
    })
  }, [selectedPhoto])

  const handlePhotoModalOpenChange = useCallback((nextIsOpen: boolean, path?: string) => {
    if (nextIsOpen) return
    setPhotoModalOpen(false)
    if (path) navigate(path)
    else history.back()
  }, [navigate])

  if (!token?.token) return;
  if (!country) return;

  const mapProps = {
    token: token.token.token,
    country,
    items: clusterItems,
    onPhotoTap: openPhoto,
  }

  return <>
    <div className='fixed inset-0 z-0 scrollbar-hide box-border'>
      {
        token.token.type === MapType.Apple ?
          // MapKit only reads mapkit.language at map creation — remount on
          // switch (the unmount cleanup destroys the old map instance)
          <AppleClusterMap key={mapkitLanguage(i18n.resolvedLanguage ?? i18n.language)} {...mapProps}/>
          :
          <MapboxClusterMap {...mapProps}/>
      }
    </div>
    {selectedPhoto ? (
      <PhotoModal
        key={selectedPhoto.id}
        photo={selectedPhoto}
        isOpen={photoModalOpen}
        onOpenChange={handlePhotoModalOpenChange}
      />
    ) : null}
  </>
}
