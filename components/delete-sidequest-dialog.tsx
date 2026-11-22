
"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import {
  AlertTriangle,
  Trash2,
  X,
} from "lucide-react";

type DeleteSidequestDialogProps = {
  sidequestId: string;
  sidequestTitle: string;
  deleteAction: (
    formData: FormData
  ) => Promise<void>;
};

function DeleteSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#A75E49] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-[#884735] disabled:cursor-not-allowed disabled:opacity-60"
    >
      <Trash2 size={14} />
      {pending
        ? "Deleting..."
        : "Delete Permanently"}
    </button>
  );
}

export default function DeleteSidequestDialog({
  sidequestId,
  sidequestTitle,
  deleteAction,
}: DeleteSidequestDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  function openDialog() {
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  return (
    <>
      {/* DELETE BUTTON */}
      <button
        type="button"
        onClick={openDialog}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#E5B7A8] bg-[#FFF7F1] px-4 text-[12px] font-semibold text-[#A65D48] transition-colors hover:bg-[#FCEAE2]"
      >
        <Trash2 size={15} />
        Delete Sidequest
      </button>

      {/* CENTERED CONFIRMATION DIALOG */}
      <dialog
        ref={dialogRef}
        aria-labelledby="delete-sidequest-title"
        aria-describedby="delete-sidequest-description"
        onClick={(event) => {
          if (
            event.target === event.currentTarget
          ) {
            closeDialog();
          }
        }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-[440px] rounded-[20px] border border-[#E6D9C9] bg-[#FFFCF7] p-0 text-[#352D28] shadow-2xl backdrop:bg-[#2D241F]/55"
      >
        <div className="p-6 sm:p-7">

          {/* HEADER */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F9E8E0] text-[#A65D48]">
              <AlertTriangle size={22} />
            </div>

            <button
              type="button"
              onClick={closeDialog}
              aria-label="Close confirmation"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8C7E72] transition-colors hover:bg-[#F3E9DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C58469] focus-visible:ring-offset-2"
            >
              <X size={18} />
            </button>
          </div>

          {/* MESSAGE */}
          <h2
            id="delete-sidequest-title"
            className="mt-5 text-[21px] font-bold tracking-[-0.03em] text-[#352D28]"
          >
            Delete this Sidequest?
          </h2>

          <p
            id="delete-sidequest-description"
            className="mt-2 text-[13px] leading-6 text-[#81766D]"
          >
            Are you sure you want to permanently
            delete{" "}
            <span className="font-semibold text-[#352D28]">
              {sidequestTitle}
            </span>
            ?  This action cannot be undone.
          </p>

          {/* CONFIRMATION ACTION */}
          <form
            action={deleteAction}
            className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EAE0D3] pt-5"
          >
            <input
              type="hidden"
              name="sidequestId"
              value={sidequestId}
            />

            <input
              type="hidden"
              name="confirmDelete"
              value="DELETE"
            />

            <button
              type="button"
              onClick={closeDialog}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-4 text-[12px] font-medium text-[#352D28] transition-colors hover:border-[#C58469]"
            >
              Cancel
            </button>

            <DeleteSubmitButton />
          </form>
        </div>
      </dialog>
    </>
  );
}
