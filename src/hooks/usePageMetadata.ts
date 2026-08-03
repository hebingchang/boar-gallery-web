import { useEffect } from "react";

const SITE_NAME = "Boar Gallery";

export default function usePageMetadata(
  title: string | undefined,
  description: string,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled) return;

    document.title = title ? `${title} | ${SITE_NAME}` : SITE_NAME;

    let descriptionElement = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!descriptionElement) {
      descriptionElement = document.createElement("meta");
      descriptionElement.name = "description";
      document.head.appendChild(descriptionElement);
    }
    descriptionElement.content = description;
  }, [description, enabled, title]);
}
