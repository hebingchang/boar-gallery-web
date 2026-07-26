import axios from "axios";
import {
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Image,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Spinner,
  Textarea,
} from "@heroui/react";
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { TbArrowLeft, TbPanoramaHorizontal, TbPhoto, TbTrash } from "react-icons/tb";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import useAuth from "../hooks/useAuth.ts";
import type { Photo, PhotoType, Response } from "../models/gallery.ts";
import { buildPhotoUpdateInput, deletePhoto, getPhoto, updatePhoto } from "../services/photo.ts";

type LoadStatus = "loading" | "ready" | "error" | "not-owner";

function responseStatus(error: unknown) {
  return axios.isAxiosError<Response<string>>(error) ? error.response?.status : undefined;
}

export default function AuthorPhotoEdit() {
  const { id } = useParams();
  const photoId = Number(id);
  const hasValidPhotoId = Number.isSafeInteger(photoId) && photoId > 0;
  const editPath = hasValidPhotoId ? `/photo/${photoId}/edit` : "/";
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { session, logout } = useAuth();
  const [photo, setPhoto] = useState<Photo>();
  const [loadStatus, setLoadStatus] = useState<LoadStatus>("loading");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [photoType, setPhotoType] = useState<PhotoType>("normal");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    if (!session) return;
    if (!hasValidPhotoId) {
      setLoadStatus("error");
      return;
    }

    const controller = new AbortController();
    setLoadStatus("loading");
    setPhoto(undefined);

    void getPhoto(photoId, controller.signal)
      .then((loadedPhoto) => {
        if (loadedPhoto.author?.id !== session.author.id) {
          setLoadStatus("not-owner");
          return;
        }
        setPhoto(loadedPhoto);
        setTitle(loadedPhoto.title ?? "");
        setDescription(loadedPhoto.description ?? "");
        setPhotoType(loadedPhoto.type);
        setLoadStatus("ready");
      })
      .catch((error: unknown) => {
        if (axios.isCancel(error)) return;
        setLoadStatus(responseStatus(error) === 404 ? "not-owner" : "error");
      });

    return () => controller.abort();
  }, [hasValidPhotoId, photoId, session]);

  if (!session) {
    return <Navigate to={`/author-login?next=${encodeURIComponent(editPath)}`} replace/>;
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!photo || isSaving || isDeleting) return;

    setIsSaving(true);
    setSaveError("");
    try {
      await updatePhoto(
        photo.id,
        buildPhotoUpdateInput(title, description, photoType),
        session.token,
      );
      navigate(`/photo/${photo.id}`, { replace: true });
    } catch (error) {
      const status = responseStatus(error);
      if (status === 401) {
        logout();
        return;
      }
      if (status === 404) {
        setSaveError(t("photo.manage.error.not_owner"));
      } else if (status === 400) {
        setSaveError(t("photo.manage.error.invalid"));
      } else {
        setSaveError(t("photo.manage.error.save"));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!photo || isDeleting || isSaving) return;

    setIsDeleting(true);
    setDeleteError("");
    try {
      await deletePhoto(photo.id, session.token);
      navigate("/", { replace: true });
    } catch (error) {
      const status = responseStatus(error);
      if (status === 401) {
        logout();
        return;
      }
      setDeleteError(t(status === 404 ? "photo.manage.error.not_owner" : "photo.manage.error.delete"));
    } finally {
      setIsDeleting(false);
    }
  };

  const backToPhoto = () => navigate(hasValidPhotoId ? `/photo/${photoId}` : "/");

  return (
    <div className="mx-auto max-w-3xl px-4 pb-20 pt-6 sm:px-6 sm:pt-10">
      <Button
        className="mb-5 -ml-2"
        variant="light"
        startContent={<TbArrowLeft size={19}/>}
        onPress={backToPhoto}
      >
        {t("photo.manage.back")}
      </Button>

      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("photo.manage.title", { id: hasValidPhotoId ? photoId : (id ?? "—") })}
        </h1>
        <p className="mt-2 text-default-500">{t("photo.manage.description")}</p>
      </div>

      {loadStatus === "loading" ? (
        <div className="flex min-h-64 items-center justify-center">
          <Spinner/>
        </div>
      ) : loadStatus !== "ready" || !photo ? (
        <Card shadow="sm">
          <CardBody className="items-center gap-4 px-6 py-12 text-center">
            <p className="text-default-600" role="alert">
              {t(loadStatus === "not-owner" ? "photo.manage.error.not_owner" : "photo.manage.error.load")}
            </p>
            <Button variant="bordered" onPress={backToPhoto}>{t("photo.manage.back")}</Button>
          </CardBody>
        </Card>
      ) : (
        <form className="space-y-5" onSubmit={handleSave}>
          <Card shadow="sm">
            <CardHeader className="gap-4 px-5 pt-5 sm:px-6">
              <Image
                alt={photo.title ?? `#${photo.id}`}
                className="h-20 w-20 object-cover"
                height={80}
                radius="lg"
                src={photo.thumb_file.url}
                width={80}
              />
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">{photo.title?.trim() || `#${photo.id}`}</p>
                <p className="text-small text-default-500">{photo.author?.name}</p>
              </div>
            </CardHeader>
            <CardBody className="gap-5 px-5 py-6 sm:px-6">
              <Input
                label={t("photo.manage.field.title")}
                placeholder={t("photo.manage.field.title_placeholder")}
                labelPlacement="outside"
                variant="bordered"
                value={title}
                isDisabled={isSaving || isDeleting}
                onValueChange={setTitle}
              />
              <Textarea
                label={t("photo.manage.field.description")}
                placeholder={t("photo.manage.field.description_placeholder")}
                labelPlacement="outside"
                variant="bordered"
                minRows={4}
                value={description}
                isDisabled={isSaving || isDeleting}
                onValueChange={setDescription}
              />

              <fieldset disabled={isSaving || isDeleting}>
                <legend className="mb-3 text-small font-medium">{t("upload.type.title")}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <PhotoTypeButton
                    isSelected={photoType === "normal"}
                    icon={<TbPhoto size={19}/>}
                    label={t("upload.type.normal")}
                    onPress={() => setPhotoType("normal")}
                  />
                  <PhotoTypeButton
                    isSelected={photoType === "panorama"}
                    icon={<TbPanoramaHorizontal size={20}/>}
                    label={t("upload.type.panorama")}
                    onPress={() => setPhotoType("panorama")}
                  />
                </div>
                <p className="mt-3 text-tiny text-default-500">{t("photo.manage.type_hint")}</p>
              </fieldset>

              {saveError ? <p className="text-small text-danger" role="alert">{saveError}</p> : null}
            </CardBody>
            <CardFooter className="justify-end border-t border-default-100 px-5 py-4 sm:px-6">
              <Button color="primary" type="submit" isLoading={isSaving} isDisabled={isDeleting}>
                {t("photo.manage.save")}
              </Button>
            </CardFooter>
          </Card>

          <Card className="border border-danger-200" shadow="sm">
            <CardHeader className="flex-col items-start px-5 pb-2 pt-5 sm:px-6">
              <h2 className="text-xl font-bold text-danger">{t("photo.manage.delete_title")}</h2>
              <p className="mt-1 text-small text-default-500">{t("photo.manage.delete_description")}</p>
            </CardHeader>
            <CardFooter className="justify-end px-5 pb-5 sm:px-6">
              <Button
                color="danger"
                variant="flat"
                type="button"
                startContent={<TbTrash size={18}/>}
                isDisabled={isSaving}
                onPress={() => {
                  setDeleteError("");
                  setIsDeleteOpen(true);
                }}
              >
                {t("photo.manage.delete_action")}
              </Button>
            </CardFooter>
          </Card>
        </form>
      )}

      <Modal
        isOpen={isDeleteOpen}
        onOpenChange={(open) => {
          if (!isDeleting) setIsDeleteOpen(open);
        }}
        isDismissable={!isDeleting}
        isKeyboardDismissDisabled={isDeleting}
        placement="center"
        backdrop="blur"
        classNames={{ base: "mx-4" }}
      >
        <ModalContent>
          <ModalHeader>{t("photo.manage.delete_confirm_title")}</ModalHeader>
          <ModalBody>
            <p className="text-default-600">{t("photo.manage.delete_confirm_description")}</p>
            {deleteError ? <p className="text-small text-danger" role="alert">{deleteError}</p> : null}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" isDisabled={isDeleting} onPress={() => setIsDeleteOpen(false)}>
              {t("auth.cancel")}
            </Button>
            <Button color="danger" isLoading={isDeleting} onPress={() => void handleDelete()}>
              {t("photo.manage.delete_confirm_action")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}

interface PhotoTypeButtonProps {
  icon: ReactNode;
  isSelected: boolean;
  label: string;
  onPress: () => void;
}

function PhotoTypeButton({ icon, isSelected, label, onPress }: PhotoTypeButtonProps) {
  return (
    <button
      type="button"
      className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        isSelected
          ? "border-primary bg-primary-50/70 dark:bg-primary-100/10"
          : "border-default-200 hover:border-default-400 hover:bg-default-50"
      }`}
      aria-pressed={isSelected}
      onClick={onPress}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
        isSelected ? "bg-primary text-primary-foreground" : "bg-default-100 text-default-600"
      }`}>
        {icon}
      </span>
      <span className="font-semibold">{label}</span>
    </button>
  );
}
