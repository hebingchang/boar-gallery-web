import PhotoMasonry from "../components/photo_masonry.tsx";
import { useTranslation } from "react-i18next";
import usePageMetadata from "../hooks/usePageMetadata.ts";

interface IndexProps {
  metadata?: boolean;
}

export default function Index({ metadata = true }: IndexProps) {
  const { t } = useTranslation();
  usePageMetadata(undefined, t("meta.home.description"), metadata);

  return <div className='px-2 pt-4 pb-12'>
    <PhotoMasonry/>
  </div>
}
