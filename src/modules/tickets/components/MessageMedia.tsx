import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Download, FileText } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { Message } from "../types";
import { isAudioMedia } from "../audio-format";
import { isDownloaded, markDownloaded } from "../downloaded-media";
import { displayFileName, downloadFile, fileNameFromUrl } from "../media-file";
import { resolveConversationMediaUrl } from "../conversation-media-url";
import { VoiceNotePlayer } from "./VoiceNotePlayer";

export function isImage(m: Pick<Message, "mediaType" | "mediaUrl">) {
  return m.mediaType === "image" || /\.(png|jpe?g|gif|webp)(\?|$)/i.test(m.mediaUrl ?? "");
}

function hasGifPlayback(message: Message): boolean {
  if (/(?:^|\/)klipy-[^/]+\.mp4(?:\?|$)/i.test(message.mediaUrl ?? "")) return true;
  if (!message.dataJson) return false;
  try {
    const payload = JSON.parse(message.dataJson) as {
      message?: {
        videoMessage?: { gifPlayback?: boolean };
        ephemeralMessage?: { message?: { videoMessage?: { gifPlayback?: boolean } } };
      };
    };
    return Boolean(
      payload.message?.videoMessage?.gifPlayback ||
      payload.message?.ephemeralMessage?.message?.videoMessage?.gifPlayback,
    );
  } catch {
    return false;
  }
}

export function MessageMedia({ message }: { message: Message }) {
  const { t } = useTranslation("tickets");
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = message.mediaUrl ? resolveConversationMediaUrl(message.mediaUrl) : null;
  const [downloaded, setDownloaded] = useState(() => isDownloaded(url ?? ""));
  if (!url) return null;

  if (isImage(message)) {
    const download = () =>
      void downloadFile(url, fileNameFromUrl(url)).then(() => {
        markDownloaded(url);
        setDownloaded(true);
      });
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mb-1 block max-w-full overflow-hidden rounded-lg"
          aria-label={t("media.open")}
        >
          <img
            src={url}
            alt={message.body || t("media.image")}
            loading="lazy"
            className="max-h-64 w-full max-w-xs object-contain"
          />
        </button>
        <div className="mb-1 flex items-center gap-1">
          {downloaded ? (
            <span
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-emerald-600 dark:text-emerald-400"
              title={t("media.imageSaved")}
            >
              <Check className="size-3.5" strokeWidth={3} aria-hidden />
              {t("media.imageSaved")}
            </span>
          ) : (
            <button
              type="button"
              onClick={download}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label={t("media.downloadImage")}
            >
              <Download className="size-3.5" aria-hidden />
              {t("media.downloadImage")}
            </button>
          )}
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-3xl p-2">
            <DialogTitle className="sr-only">{message.body || t("media.image")}</DialogTitle>
            <img
              src={url}
              alt={message.body || t("media.image")}
              className="max-h-[75vh] w-full rounded object-contain"
            />
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={download}
                className="flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm transition-colors hover:bg-muted"
                aria-label={t("media.downloadImage")}
              >
                <Download className="size-4" aria-hidden />
                {t("media.downloadImage")}
              </button>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  if (isAudioMedia(message.mediaType, url)) {
    if (failed) {
      return (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          download
          className="mb-1 block text-sm underline"
        >
          {t("media.audioError")}
        </a>
      );
    }
    return (
      <VoiceNotePlayer
        url={url}
        fromMe={message.fromMe}
        sender={message.fromMe ? (message.ticket?.user ?? null) : null}
        onError={() => setFailed(true)}
      />
    );
  }
  if (message.mediaType === "video") {
    const isGifVideo = hasGifPlayback(message);
    return (
      <video
        controls={!isGifVideo}
        autoPlay={isGifVideo}
        loop={isGifVideo}
        muted={isGifVideo}
        playsInline
        preload={isGifVideo ? "auto" : "metadata"}
        src={url}
        aria-label={t(isGifVideo ? "media.gif" : "media.video")}
        className="max-h-64 max-w-full rounded-lg"
      />
    );
  }

  // Sempre o nome real do arquivo; a legenda (body) é exibida à parte na bolha.
  const downloadName = fileNameFromUrl(url);
  const name = displayFileName(downloadName);
  const extension = name.split(".").pop()?.toUpperCase() || t("media.file");
  const isPdf = extension === "PDF";
  return (
    <button
      type="button"
      onClick={() =>
        void downloadFile(url, downloadName).then(() => {
          markDownloaded(url);
          setDownloaded(true);
        })
      }
      className={cn(
        "message-document mb-1 flex min-h-16 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
        message.fromMe
          ? "bg-black/[0.045] hover:bg-black/[0.075] dark:bg-white/[0.06] dark:hover:bg-white/[0.1]"
          : "bg-black/[0.035] hover:bg-black/[0.065] dark:bg-white/[0.06] dark:hover:bg-white/[0.1]",
      )}
      aria-label={t("media.download")}
    >
      <span
        className={cn(
          "relative flex size-10 shrink-0 items-center justify-center rounded-md text-white shadow-sm",
          isPdf ? "bg-[#e40046]" : "bg-[#667781]",
        )}
        aria-hidden
      >
        <FileText className="size-6" strokeWidth={2.2} />
        <span className="absolute bottom-0.5 text-[7px] font-extrabold leading-none">
          {extension}
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-[13px] font-semibold leading-5 [overflow-wrap:anywhere]">
          {name}
        </span>
        <span className="text-[11px] text-muted-foreground">{extension}</span>
      </span>
      {downloaded ? (
        <span
          className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white"
          title={t("media.downloaded")}
          aria-label={t("media.downloaded")}
        >
          <Check className="size-3.5" strokeWidth={3} aria-hidden />
        </span>
      ) : (
        <Download className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      )}
    </button>
  );
}
