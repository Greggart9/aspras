"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/forms/form-error";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { FileUpload } from "@/components/shared/file-upload";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { useRemoveProfilePhoto, useUploadProfilePhoto } from "@/features/profile/hooks/use-profile";
import { PROFILE_PHOTO_ACCEPT, PROFILE_PHOTO_MAX_BYTES } from "@/features/profile/schemas";
import { ApiError } from "@/services/api-client";

export interface ProfilePhotoEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  displayName: string;
  currentPhotoUrl: string | null;
  hasPhoto: boolean;
  onUploadFile?: (file: File) => Promise<void>;
  onRemoveFile?: () => Promise<void>;
}

export function ProfilePhotoEditor({
  open,
  onOpenChange,
  displayName,
  currentPhotoUrl,
  hasPhoto,
  onUploadFile,
  onRemoveFile
}: ProfilePhotoEditorProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [customUploading, setCustomUploading] = useState(false);
  const [customRemoving, setCustomRemoving] = useState(false);

  const uploadMutation = useUploadProfilePhoto();
  const removeMutation = useRemoveProfilePhoto();
  const isUploading = uploadMutation.isPending || customUploading;
  const isRemoving = removeMutation.isPending || customRemoving;
  const isBusy = isUploading || isRemoving;

  const selectedFile = files[0] ?? null;

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  function resetState() {
    setFiles([]);
    setServerError(null);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (isBusy) return;
    if (!nextOpen) resetState();
    onOpenChange(nextOpen);
  }

  async function handleUpload() {
    if (!selectedFile) return;
    setServerError(null);
    try {
      if (onUploadFile) {
        setCustomUploading(true);
        await onUploadFile(selectedFile);
      } else {
        await uploadMutation.mutateAsync(selectedFile);
      }
      toast.success("Profile photograph updated.");
      resetState();
      onOpenChange(false);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : "Unable to upload the photograph. Please try again.";
      setServerError(message);
    } finally {
      setCustomUploading(false);
    }
  }

  async function handleRemove() {
    setServerError(null);
    try {
      if (onRemoveFile) {
        setCustomRemoving(true);
        await onRemoveFile();
      } else {
        await removeMutation.mutateAsync();
      }
      toast.success("Profile photograph removed.");
      resetState();
      onOpenChange(false);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : "Unable to remove the photograph right now.";
      setServerError(message);
      throw error;
    } finally {
      setCustomRemoving(false);
    }
  }

  const effectivePreview = previewUrl ?? currentPhotoUrl;

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{hasPhoto ? "Update profile photograph" : "Upload profile photograph"}</DialogTitle>
            <DialogDescription>
              Upload a JPG, PNG, or WebP image up to 2 MB. Images are cropped to a square and metadata is stripped automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-center gap-4 rounded-lg border border-border bg-muted/40 p-4">
              <UserAvatar
                name={displayName}
                src={effectivePreview}
                className="size-16 shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <p className="text-body-sm font-medium text-foreground">
                  {selectedFile ? "Selected photograph preview" : hasPhoto ? "Current photograph" : "No photograph uploaded"}
                </p>
                <p className="text-caption text-muted-foreground">
                  {selectedFile
                    ? `${selectedFile.name} — ready to upload.`
                    : "Your initials are displayed whenever no photograph is set."}
                </p>
              </div>
            </div>

            <FileUpload
              label="Choose image file"
              description="Supported formats: JPG, PNG, WebP (maximum 2 MB)."
              accept={PROFILE_PHOTO_ACCEPT}
              maxSizeBytes={PROFILE_PHOTO_MAX_BYTES}
              files={files}
              onFilesChange={(nextFiles) => {
                setServerError(null);
                setFiles(nextFiles);
              }}
              allowDrop
              disabled={isBusy}
            />

            {serverError && <FormError>{serverError}</FormError>}
          </div>

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <div>
              {hasPhoto && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => setConfirmRemoveOpen(true)}
                >
                  Remove photograph
                </Button>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={() => handleOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!selectedFile || isRemoving}
                isLoading={isUploading}
                onClick={handleUpload}
              >
                Upload photograph
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title="Remove profile photograph?"
        description="Your uploaded photograph will be deleted and your initials will be displayed instead."
        confirmLabel="Remove photograph"
        variant="destructive"
        onConfirm={handleRemove}
      />
    </>
  );
}
