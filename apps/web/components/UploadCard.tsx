"use client";
import { useEffect, useState } from "react";
import { Camera, ImagePlus, LoaderCircle, RefreshCw } from "lucide-react";
import ExampleGallery from "@/components/ExampleGallery";

type Status = "idle" | "reading" | "ready" | "error";

export default function UploadCard({ file, status, error, onPick, onDropFile, onCamera, onExample }: {
  file: File | null; status: Status; error: string; onPick: () => void; onDropFile: (f: File) => void;
  onCamera: () => void; onExample: (f: File) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const drop = (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) onDropFile(f);
  };
  const dragProps = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop: drop,
  };

  return (
    <div className="space-y-2">
      {!file ? (
        <button onClick={onPick} {...dragProps}
                className={`flex w-full flex-col items-center gap-3 rounded-3xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  over ? "border-wine-400 bg-rose-50" : "border-sage-300 bg-sage-50/70 hover:border-sage-500 hover:bg-sage-50"}`}>
          <span className="grid h-14 w-14 place-items-center rounded-full bg-sage-200 text-sage-800">
            <ImagePlus className="h-7 w-7" aria-hidden="true" />
          </span>
          <span className="font-display text-xl text-sage-900">Drop an image here, or choose one</span>
          <span className="max-w-[46ch] text-sm leading-relaxed text-slate-600">
            A diagram, a board photo, a chart or a page of notes works best. JPEG, PNG or WebP, up to 8 MB.
          </span>
        </button>
      ) : (
        <div {...dragProps}
             className={`flex items-center gap-4 rounded-2xl border p-3 transition-colors ${over ? "border-wine-400 bg-rose-50" : "bg-ivory-50/80"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url && <img src={url} alt="Your uploaded image" className="h-16 w-16 shrink-0 rounded-xl object-cover ring-1 ring-sage-200" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-sage-900">{file.name}</p>
            <p className="flex items-center gap-2 text-sm text-slate-600" role="status">
              {status === "reading" && <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> Reading your diagram…</>}
              {status === "ready" && "Ready. Choose a view from the menu."}
              {status === "error" && "Could not read this diagram."}
              {status === "idle" && `${(file.size / 1024).toFixed(0)} KB`}
            </p>
          </div>
          <button className="btn-quiet shrink-0 !px-4 !py-2" onClick={onPick}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Replace image</span>
            <span className="sr-only sm:hidden">Replace image</span>
          </button>
          <button className="btn-quiet shrink-0 !px-3 !py-2 sm:hidden" onClick={onCamera} aria-label="Take a new photo">
            <Camera className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {!file && (
        <div className="space-y-4 pt-2">
          <button type="button" onClick={onCamera} className="btn-primary w-full sm:hidden">
            <Camera className="h-4 w-4" aria-hidden="true" /> Take a photo
          </button>
          <div className="space-y-2">
            <h2 className="font-display text-xl text-sage-900">Or try an example</h2>
            <ExampleGallery onExample={onExample} compact />
          </div>
        </div>
      )}
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</p>}
    </div>
  );
}
