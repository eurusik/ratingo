'use client';

import { useEffect, useRef, useState } from 'react';
import { readApiError } from '@ratingo/web-core/api';
import { NO_TEXT_LANGUAGE } from '@/entities/fix';
import {
  moderationApi,
  type ImageKind,
  type ImageUrls,
  type TitleImage,
  type UploadedImage,
} from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';
import {
  checkShape,
  isFileProblem,
  isShapeProblem,
  measurePicture,
  problemOfFile,
  type FileProblem,
  type PictureSize,
  type ShapeProblem,
} from './picture-file';

export interface LocalPicture extends PictureSize {
  image: ImageUrls;
}

export type OwnPicture =
  | { status: 'checking'; url: string }
  | { status: 'wrongFile'; problem: FileProblem }
  | { status: 'wrongShape'; url: string; problem: ShapeProblem; picture: LocalPicture }
  | { status: 'ready'; url: string; file: File; picture: LocalPicture; isCropped: boolean }
  | { status: 'saved'; picture: TitleImage };

const LANGUAGE_AT_FIRST: Record<ImageKind, string | null> = {
  poster: null,
  backdrop: NO_TEXT_LANGUAGE,
};

function urlOf(own: OwnPicture | undefined): string | undefined {
  return own && 'url' in own ? own.url : undefined;
}

function sameUrlAtEverySize(url: string): ImageUrls {
  return { thumb: url, small: url, medium: url, large: url, original: url };
}

async function readRefusal(error: unknown): Promise<unknown> {
  const failure = await readApiError(error);
  return (failure?.details as { problem?: unknown } | undefined)?.problem;
}

interface OwnPictureOptions {
  mediaItemId: string;
  kind: ImageKind;
}

export function useOwnPicture({ mediaItemId, kind }: OwnPictureOptions) {
  const asModerator = useModeratorRequest();
  const [own, setOwn] = useState<OwnPicture>();
  const [language, setLanguage] = useState<string | null>(null);
  const [sentPercent, setSentPercent] = useState<number>();
  const [hasUploadFailed, setHasUploadFailed] = useState(false);
  const lastChoice = useRef(0);
  const sending = useRef<AbortController>(undefined);
  const uploaded = useRef<{ url: string; image: UploadedImage }>(undefined);
  const url = urlOf(own);

  useEffect(() => {
    if (!url) return undefined;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  useEffect(() => () => sending.current?.abort(), []);

  const start = (next: OwnPicture, nextLanguage: string | null) => {
    lastChoice.current += 1;
    setHasUploadFailed(false);
    setLanguage(nextLanguage);
    setOwn(next);
    return lastChoice.current;
  };

  const choose = async (file: File) => {
    const fileProblem = problemOfFile(file);
    if (fileProblem) {
      start({ status: 'wrongFile', problem: fileProblem }, null);
      return;
    }
    const fileUrl = URL.createObjectURL(file);
    const choice = start({ status: 'checking', url: fileUrl }, LANGUAGE_AT_FIRST[kind]);
    const size = await measurePicture(fileUrl);
    if (choice !== lastChoice.current) return;
    if (!size) {
      setOwn({ status: 'wrongFile', problem: 'not_image' });
      return;
    }
    const picture = { image: sameUrlAtEverySize(fileUrl), ...size };
    const shape = checkShape(kind, size);
    setOwn(
      shape.problem
        ? { status: 'wrongShape', url: fileUrl, problem: shape.problem, picture }
        : { status: 'ready', url: fileUrl, file, picture, isCropped: shape.isCropped },
    );
  };

  const send = async (ready: Extract<OwnPicture, { status: 'ready' }>) => {
    if (uploaded.current?.url === ready.url) return uploaded.current.image;
    const controller = new AbortController();
    sending.current = controller;
    setHasUploadFailed(false);
    setSentPercent(0);
    try {
      const image = await asModerator(() =>
        moderationApi.uploadImage(
          { mediaItemId, kind, file: ready.file },
          {
            signal: controller.signal,
            onProgress: (share) => setSentPercent(Math.floor(share * 100)),
          },
        ),
      );
      uploaded.current = { url: ready.url, image };
      return image;
    } catch (error) {
      if (controller.signal.aborted) return null;
      const problem = await readRefusal(error);
      if (isShapeProblem(problem)) {
        setOwn({ status: 'wrongShape', url: ready.url, problem, picture: ready.picture });
        return null;
      }
      if (isFileProblem(problem)) {
        setOwn({ status: 'wrongFile', problem });
        return null;
      }
      console.error('Uploading a picture failed', { mediaItemId, kind, error });
      setHasUploadFailed(true);
      throw error;
    } finally {
      setSentPercent(undefined);
    }
  };

  const prepare = async (): Promise<TitleImage | null> => {
    if (own?.status === 'saved') return { ...own.picture, language };
    if (own?.status !== 'ready') return null;
    const image = await send(own);
    return image && { ...image, language };
  };

  return {
    own,
    language,
    sentPercent,
    hasUploadFailed,
    choose,
    open: (picture: TitleImage) =>
      start({ status: 'saved', picture }, picture.language ?? LANGUAGE_AT_FIRST[kind]),
    changeLanguage: setLanguage,
    cancelSending: () => sending.current?.abort(),
    prepare,
  };
}
