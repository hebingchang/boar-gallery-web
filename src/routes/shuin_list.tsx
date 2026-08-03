import ShuinMasonry from "../components/shuin_masonry.tsx";
import { useTranslation } from "react-i18next";
import usePageMetadata from "../hooks/usePageMetadata.ts";

export default function ShuinList() {
  const { t } = useTranslation()
  usePageMetadata(t("sidebar.shuin"), t("meta.shuin_list.description"));

  return <div className='px-2 pt-4 pb-12'>
    <div className='text-4xl md:text-5xl mb-6 md:mb-8 ml-2 pt-2'>
      {t('sidebar.shuin')}
    </div>

    <ShuinMasonry/>
  </div>
}
