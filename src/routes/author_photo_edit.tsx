import axios from "axios";
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Chip,
  Image,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Progress,
  Spinner,
  Tab,
  Tabs,
  Textarea,
} from "@heroui/react";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  TbArrowLeft,
  TbCloudUpload,
  TbPanoramaHorizontal,
  TbPhoto,
  TbSparkles,
  TbTrash,
} from "react-icons/tb";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import useAuth from "../hooks/useAuth.ts";
import type { Photo, PhotoType, Response } from "../models/gallery.ts";
import {
  buildPhotoUpdateInput,
  deletePhoto,
  deletePhotoHdr,
  getPhoto,
  updatePhoto,
} from "../services/photo.ts";
import {
  HdrImageTooLargeError,
  ObjectUploadError,
  type UploadProgress,
  uploadPhotoHdr,
  validateHdrFile,
} from "../services/photo_upload.ts";
import usePageMetadata from "../hooks/usePageMetadata.ts";

type LoadStatus = "loading" | "ready" | "error" | "not-owner" | "not-found";

function responseStatus(error: unknown) {
  return axios.isAxiosError<Response<string>>(error) ? error.response?.status : undefined;
}

// GET /photos/get surfaces a missing photo as 500 with this payload, not 404
function isRecordNotFound(error: unknown) {
  if (!axios.isAxiosError<Response<string>>(error)) return false;
  const { response } = error;
  return response?.status === 404 ||
    (response?.status === 500 && response.data?.payload === "record not found");
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isAvif(file: File) {
  return file.type === "image/avif" || file.name.toLowerCase().endsWith(".avif");
}

export default function AuthorPhotoEdit() {
  const { id } = useParams();
  const photoId = Number(id);
  const hasValidPhotoId = Number.isSafeInteger(photoId) && photoId > 0;
  const editPath = hasValidPhotoId ? `/photo/${photoId}/edit` : "/";
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { session, logout } = useAuth();
  const hdrInputRef = useRef<HTMLInputElement>(null);
  const hdrUploadButtonRef = useRef<HTMLButtonElement>(null);
  const hdrStatusRef = useRef<HTMLDivElement>(null);
  const activePhotoIdRef = useRef(photoId);
  const asyncOperationIdRef = useRef(0);
  activePhotoIdRef.current = photoId;
  const [photo, setPhoto] = useState<Photo>();
  const [loadStatus, setLoadStatus] = useState<LoadStatus>("loading");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [photoType, setPhotoType] = useState<PhotoType>("normal");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<number>();
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [hdr, setHdr] = useState<File>();
  const [isReadingHdr, setIsReadingHdr] = useState(false);
  const [hdrProgress, setHdrProgress] = useState<UploadProgress>();
  const [hdrError, setHdrError] = useState("");
  const [hdrNotice, setHdrNotice] = useState("");
  const [localHdrPreviewUrl, setLocalHdrPreviewUrl] = useState("");
  const [isHdrDeleteOpen, setIsHdrDeleteOpen] = useState(false);
  const [hdrDeleteTargetId, setHdrDeleteTargetId] = useState<number>();
  const [isDeletingHdr, setIsDeletingHdr] = useState(false);
  const [hdrDeleteError, setHdrDeleteError] = useState("");
  usePageMetadata(
    t("photo.manage.title", { id: hasValidPhotoId ? photoId : (id ?? "—") }),
    t("photo.manage.description"),
  );

  useEffect(() => () => {
    if (localHdrPreviewUrl) URL.revokeObjectURL(localHdrPreviewUrl);
  }, [localHdrPreviewUrl]);

  useEffect(() => {
    if (hdrNotice) hdrStatusRef.current?.focus();
  }, [hdrNotice]);

  useEffect(() => {
    if (hdr && !isReadingHdr) hdrUploadButtonRef.current?.focus();
  }, [hdr, isReadingHdr]);

  useEffect(() => {
    if (!session) return;
    if (!hasValidPhotoId) {
      setLoadStatus("error");
      return;
    }

    const controller = new AbortController();
    const loadOperationId = ++asyncOperationIdRef.current;
    setLoadStatus("loading");
    setPhoto(undefined);
    setIsSaving(false);
    setSaveError("");
    setIsDeleting(false);
    setDeleteError("");
    setIsDeleteOpen(false);
    setDeleteTargetId(undefined);
    setHdr(undefined);
    setIsReadingHdr(false);
    setHdrProgress(undefined);
    setHdrError("");
    setHdrNotice("");
    setIsDeletingHdr(false);
    setHdrDeleteError("");
    setIsHdrDeleteOpen(false);
    setHdrDeleteTargetId(undefined);
    setLocalHdrPreviewUrl("");

    void getPhoto(photoId, controller.signal)
      .then((loadedPhoto) => {
        if (
          asyncOperationIdRef.current !== loadOperationId ||
          activePhotoIdRef.current !== photoId
        ) {
          return;
        }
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
        if (
          asyncOperationIdRef.current !== loadOperationId ||
          activePhotoIdRef.current !== photoId
        ) {
          return;
        }
        setLoadStatus(isRecordNotFound(error) ? "not-found" : "error");
      });

    return () => {
      asyncOperationIdRef.current += 1;
      controller.abort();
    };
  }, [hasValidPhotoId, photoId, session]);

  if (!session) {
    return <Navigate to={`/author-login?next=${encodeURIComponent(editPath)}`} replace/>;
  }

  const isHdrUploading = hdrProgress !== undefined;
  const isBusy = isSaving || isDeleting || isReadingHdr || isHdrUploading || isDeletingHdr;
  const isCurrentOperation = (operationId: number, targetPhotoId: number) =>
    asyncOperationIdRef.current === operationId &&
    activePhotoIdRef.current === targetPhotoId;

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!photo || isBusy || hdr) return;

    const targetPhotoId = photo.id;
    const operationId = ++asyncOperationIdRef.current;
    setIsSaving(true);
    setSaveError("");
    try {
      await updatePhoto(
        targetPhotoId,
        buildPhotoUpdateInput(title, description, photoType),
        session.token,
      );
      if (!isCurrentOperation(operationId, targetPhotoId)) return;
      navigate(`/photo/${targetPhotoId}`, { replace: true });
    } catch (error) {
      if (!isCurrentOperation(operationId, targetPhotoId)) return;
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
      if (isCurrentOperation(operationId, targetPhotoId)) setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (
      !photo ||
      deleteTargetId !== photo.id ||
      deleteTargetId !== activePhotoIdRef.current ||
      isBusy
    ) {
      return;
    }

    const targetPhotoId = deleteTargetId;
    const operationId = ++asyncOperationIdRef.current;
    setIsDeleting(true);
    setDeleteError("");
    try {
      await deletePhoto(targetPhotoId, session.token);
      if (!isCurrentOperation(operationId, targetPhotoId)) return;
      navigate("/", { replace: true });
    } catch (error) {
      if (!isCurrentOperation(operationId, targetPhotoId)) return;
      const status = responseStatus(error);
      if (status === 401) {
        logout();
        return;
      }
      setDeleteError(t(status === 404 ? "photo.manage.error.not_owner" : "photo.manage.error.delete"));
    } finally {
      if (isCurrentOperation(operationId, targetPhotoId)) setIsDeleting(false);
    }
  };

  const selectPhotoType = (nextType: PhotoType) => {
    if (isBusy || nextType === photoType) return;
    setPhotoType(nextType);
    setHdrError("");
    setHdrNotice("");
    if (nextType === "panorama") setHdr(undefined);
  };

  const handleHdrChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !photo || photo.hdr_file || isBusy) return;
    if (!isAvif(file)) {
      setHdr(undefined);
      setHdrError(t("upload.error.invalid_hdr"));
      return;
    }

    const targetPhotoId = photo.id;
    const operationId = ++asyncOperationIdRef.current;
    setHdrError("");
    setHdrNotice("");
    setIsReadingHdr(true);
    void validateHdrFile(file)
      .then(() => {
        if (isCurrentOperation(operationId, targetPhotoId)) setHdr(file);
      })
      .catch((error: unknown) => {
        if (!isCurrentOperation(operationId, targetPhotoId)) return;
        setHdr(undefined);
        setHdrError(t(
          error instanceof HdrImageTooLargeError
            ? "upload.error.hdr_too_large"
            : "upload.error.invalid_hdr",
        ));
      })
      .finally(() => {
        if (isCurrentOperation(operationId, targetPhotoId)) setIsReadingHdr(false);
      });
  };

  const handleHdrUpload = async () => {
    if (
      !photo ||
      !hdr ||
      photo.hdr_file ||
      photo.type !== "normal" ||
      photoType !== "normal" ||
      isBusy
    ) {
      return;
    }

    const targetPhotoId = photo.id;
    const selectedHdr = hdr;
    const operationId = ++asyncOperationIdRef.current;
    setHdrError("");
    setHdrNotice("");
    setHdrProgress({ stage: "processing", percent: 1 });
    try {
      const result = await uploadPhotoHdr({
        photoId: targetPhotoId,
        photoDatetime: photo.metadata.datetime,
        photoTimezone: photo.metadata.timezone,
        source: selectedHdr,
        token: session.token,
        onProgress: (progress) => {
          if (isCurrentOperation(operationId, targetPhotoId)) setHdrProgress(progress);
        },
      });
      if (!isCurrentOperation(operationId, targetPhotoId)) return;
      const previewUrl = URL.createObjectURL(selectedHdr);
      setLocalHdrPreviewUrl(previewUrl);
      setPhoto((current) => current?.id === targetPhotoId ? {
        ...current,
        hdr_file: {
          url: previewUrl,
          width: result.file.width,
          height: result.file.height,
        },
      } : current);
      setHdr(undefined);
      setHdrNotice(t("photo.manage.hdr.added"));
    } catch (error) {
      if (!isCurrentOperation(operationId, targetPhotoId)) return;
      const status = responseStatus(error);
      if (status === 401) {
        logout();
        return;
      }
      if (status === 404) {
        setHdrError(t("photo.manage.error.not_owner"));
      } else if (status === 409) {
        setHdrError(t("photo.manage.error.hdr_conflict"));
      } else if (error instanceof HdrImageTooLargeError) {
        setHdrError(t("upload.error.hdr_too_large"));
      } else if (error instanceof ObjectUploadError) {
        setHdrError(t("upload.error.storage"));
      } else {
        setHdrError(t("photo.manage.error.hdr_add"));
      }
    } finally {
      if (isCurrentOperation(operationId, targetPhotoId)) setHdrProgress(undefined);
    }
  };

  const handleHdrDelete = async () => {
    if (
      !photo?.hdr_file ||
      hdrDeleteTargetId !== photo.id ||
      hdrDeleteTargetId !== activePhotoIdRef.current ||
      isBusy
    ) {
      return;
    }

    const targetPhotoId = hdrDeleteTargetId;
    const operationId = ++asyncOperationIdRef.current;
    setIsDeletingHdr(true);
    setHdrDeleteError("");
    try {
      await deletePhotoHdr(targetPhotoId, session.token);
      if (!isCurrentOperation(operationId, targetPhotoId)) return;
      setPhoto((current) => current?.id === targetPhotoId
        ? { ...current, hdr_file: undefined }
        : current);
      setLocalHdrPreviewUrl("");
      setIsHdrDeleteOpen(false);
      setHdrDeleteTargetId(undefined);
      setHdrNotice(t("photo.manage.hdr.deleted"));
    } catch (error) {
      if (!isCurrentOperation(operationId, targetPhotoId)) return;
      const status = responseStatus(error);
      if (status === 401) {
        logout();
        return;
      }
      setHdrDeleteError(t(
        status === 404
          ? "photo.manage.error.not_owner"
          : "photo.manage.error.hdr_delete",
      ));
    } finally {
      if (isCurrentOperation(operationId, targetPhotoId)) setIsDeletingHdr(false);
    }
  };

  const backToPhoto = () => navigate(hasValidPhotoId ? `/photo/${photoId}` : "/");

  return (
    <div className="mx-auto max-w-3xl px-4 pb-20 pt-6 sm:px-6 sm:pt-10">
      <Button
        className="mb-5 -ml-2"
        variant="light"
        startContent={<TbArrowLeft size={19}/>}
        isDisabled={isBusy}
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
              {t(loadStatus === "not-owner"
                ? "photo.manage.error.not_owner"
                : loadStatus === "not-found"
                  ? "photo.manage.error.not_found"
                  : "photo.manage.error.load")}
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
                isDisabled={isBusy}
                onValueChange={setTitle}
              />
              <Textarea
                label={t("photo.manage.field.description")}
                placeholder={t("photo.manage.field.description_placeholder")}
                labelPlacement="outside"
                variant="bordered"
                minRows={4}
                value={description}
                isDisabled={isBusy}
                onValueChange={setDescription}
              />

              <div>
                <p className="mb-3 text-small font-medium">{t("upload.type.title")}</p>
                <Tabs
                  fullWidth
                  aria-label={t("upload.type.title")}
                  selectedKey={photoType}
                  isDisabled={isBusy}
                  onSelectionChange={(key) => selectPhotoType(key as PhotoType)}
                >
                  <Tab
                    key="normal"
                    title={
                      <div className="flex items-center gap-2">
                        <TbPhoto size={18}/>
                        <span>{t("upload.type.normal")}</span>
                      </div>
                    }
                  />
                  <Tab
                    key="panorama"
                    title={
                      <div className="flex items-center gap-2">
                        <TbPanoramaHorizontal size={18}/>
                        <span>{t("upload.type.panorama")}</span>
                      </div>
                    }
                  />
                </Tabs>
                <p className="mt-3 text-tiny text-default-500">{t("photo.manage.type_hint")}</p>
              </div>

              {saveError ? <Alert color="danger" description={saveError}/> : null}
            </CardBody>
            <CardFooter className="justify-end border-t border-default-100 px-5 py-4 sm:px-6">
              <Button
                color="primary"
                type="submit"
                isLoading={isSaving}
                isDisabled={(isBusy && !isSaving) || Boolean(hdr)}
              >
                {t("photo.manage.save")}
              </Button>
            </CardFooter>
          </Card>

          {photo.hdr_file || photoType === "normal" ? (
            <Card shadow="sm">
              <CardHeader className="flex-col items-start px-5 pb-2 pt-5 sm:px-6">
                <div className="flex items-center gap-2">
                  <TbSparkles className="text-warning" size={22}/>
                  <h2 className="text-xl font-bold">{t("upload.hdr.title")}</h2>
                </div>
                <p className="mt-1 text-small text-default-500">{t("upload.hdr.description")}</p>
              </CardHeader>
              <CardBody className="gap-4 px-5 pb-6 sm:px-6">
                <input
                  ref={hdrInputRef}
                  type="file"
                  accept="image/avif,.avif"
                  className="hidden"
                  disabled={isBusy}
                  onChange={handleHdrChange}
                />

                {photo.hdr_file ? (
                  <>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <Image
                        alt={t("photo.manage.hdr.current")}
                        className="h-24 w-24 object-cover"
                        height={96}
                        radius="lg"
                        src={photo.hdr_file.url}
                        width={96}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{t("photo.manage.hdr.current")}</p>
                        <p className="text-small text-default-500">
                          {t("photo.manage.hdr.dimensions", {
                            width: photo.hdr_file.width,
                            height: photo.hdr_file.height,
                          })}
                        </p>
                      </div>
                      <Button
                        color="danger"
                        variant="flat"
                        type="button"
                        startContent={<TbTrash size={18}/>}
                        isDisabled={isBusy}
                        onPress={() => {
                          setHdrDeleteError("");
                          setHdrDeleteTargetId(photo.id);
                          setIsHdrDeleteOpen(true);
                        }}
                      >
                        {t("photo.manage.hdr.delete_action")}
                      </Button>
                    </div>
                    {photoType === "panorama" ? (
                      <Alert
                        color="warning"
                        description={t("photo.manage.hdr.panorama_hint")}
                      />
                    ) : null}
                  </>
                ) : photo.type !== "normal" ? (
                  <Alert
                    color="warning"
                    description={t("photo.manage.hdr.save_type_first")}
                  />
                ) : (
                  <>
                    {hdr ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <Chip
                            className="max-w-full min-w-0"
                            classNames={{ content: "truncate" }}
                            color="warning"
                            variant="flat"
                            onClose={isBusy ? undefined : () => setHdr(undefined)}
                          >
                            {hdr.name} · {formatBytes(hdr.size)}
                          </Chip>
                          <Button
                            ref={hdrUploadButtonRef}
                            color="primary"
                            type="button"
                            startContent={<TbCloudUpload size={18}/>}
                            isLoading={isHdrUploading}
                            isDisabled={isBusy && !isHdrUploading}
                            onPress={() => void handleHdrUpload()}
                          >
                            {t("photo.manage.hdr.add_action")}
                          </Button>
                        </div>
                        <p className="text-tiny text-default-500">
                          {t("photo.manage.hdr.pending_hint")}
                        </p>
                      </div>
                    ) : (
                      <Button
                        className="self-start"
                        variant="flat"
                        type="button"
                        startContent={<TbSparkles size={18}/>}
                        isLoading={isReadingHdr}
                        isDisabled={isBusy && !isReadingHdr}
                        onPress={() => hdrInputRef.current?.click()}
                      >
                        {t("upload.hdr.choose")}
                      </Button>
                    )}
                  </>
                )}

                {hdrProgress ? (
                  <Progress
                    color="primary"
                    label={t(`upload.stage.${hdrProgress.stage}`)}
                    showValueLabel
                    value={hdrProgress.percent}
                  />
                ) : null}
                {hdrError ? <Alert color="danger" description={hdrError}/> : null}
              </CardBody>
            </Card>
          ) : null}

          {hdrNotice ? (
            <div ref={hdrStatusRef} role="status" tabIndex={-1}>
              <Alert color="success" description={hdrNotice}/>
            </div>
          ) : null}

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
                isDisabled={isBusy}
                onPress={() => {
                  setDeleteError("");
                  setDeleteTargetId(photo.id);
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
        isOpen={isDeleteOpen && deleteTargetId === photoId}
        onOpenChange={(open) => {
          if (!isDeleting) {
            setIsDeleteOpen(open);
            if (!open) setDeleteTargetId(undefined);
          }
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
            {deleteError ? <Alert color="danger" description={deleteError}/> : null}
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={isDeleting}
              onPress={() => {
                setIsDeleteOpen(false);
                setDeleteTargetId(undefined);
              }}
            >
              {t("auth.cancel")}
            </Button>
            <Button color="danger" isLoading={isDeleting} onPress={() => void handleDelete()}>
              {t("photo.manage.delete_confirm_action")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={isHdrDeleteOpen && hdrDeleteTargetId === photoId}
        onOpenChange={(open) => {
          if (!isDeletingHdr) {
            setIsHdrDeleteOpen(open);
            if (!open) setHdrDeleteTargetId(undefined);
          }
        }}
        isDismissable={!isDeletingHdr}
        isKeyboardDismissDisabled={isDeletingHdr}
        placement="center"
        backdrop="blur"
        classNames={{ base: "mx-4" }}
      >
        <ModalContent>
          <ModalHeader>{t("photo.manage.hdr.delete_confirm_title")}</ModalHeader>
          <ModalBody>
            <p className="text-default-600">
              {t("photo.manage.hdr.delete_confirm_description")}
            </p>
            {hdrDeleteError ? <Alert color="danger" description={hdrDeleteError}/> : null}
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={isDeletingHdr}
              onPress={() => {
                setIsHdrDeleteOpen(false);
                setHdrDeleteTargetId(undefined);
              }}
            >
              {t("auth.cancel")}
            </Button>
            <Button
              color="danger"
              isLoading={isDeletingHdr}
              onPress={() => void handleHdrDelete()}
            >
              {t("photo.manage.hdr.delete_confirm_action")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
