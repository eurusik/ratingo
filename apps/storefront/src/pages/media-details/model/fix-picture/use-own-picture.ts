'use client';

import { useEffect, useRef, useState } from 'react';
import { readApiError } from '@ratingo/web-core/api';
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

export type RefusedOwnPicture = Extract<OwnPicture, { status: 'wrongFile' | 'wrongShape' }>;

type ReadyPicture = Extract<OwnPicture, { status: 'ready' }>;

export function isRefused(own: OwnPicture | undefined): own is RefusedOwnPicture {
  return own?.status === 'wrongFile' || own?.status === 'wrongShape';
}

function urlOf(own: OwnPicture | undefined): string | undefined {
  return own && 'url' in own ? own.url : undefined;
}

function sameUrlAtEverySize(url: string): ImageUrls {
  return { thumb: url, small: url, medium: url, large: url, original: url };
}

interface MeasuredFile {
  file: File;
  url: string;
  size: PictureSize | null;
}

function checkPicture(kind: ImageKind, { file, url, size }: MeasuredFile): OwnPicture {
  if (!size) return { status: 'wrongFile', problem: 'not_image' };
  const picture = { image: sameUrlAtEverySize(url), ...size };
  const shape = checkShape(kind, size);
  return shape.problem
    ? { status: 'wrongShape', url, problem: shape.problem, picture }
    : { status: 'ready', url, file, picture, isCropped: shape.isCropped };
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

  const choose = async (file: File): Promise<OwnPicture | undefined> => {
    const fileProblem = problemOfFile(file);
    if (fileProblem) {
      const refused: OwnPicture = { status: 'wrongFile', problem: fileProblem };
      start(refused, null);
      return refused;
    }
    const fileUrl = URL.createObjectURL(file);
    const choice = start({ status: 'checking', url: fileUrl }, null);
    const size = await measurePicture(fileUrl);
    if (choice !== lastChoice.current) return undefined;
    const checked = checkPicture(kind, { file, url: fileUrl, size });
    setOwn(checked);
    return checked;
  };

  const send = async (ready: ReadyPicture) => {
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
    open: (picture: TitleImage) => start({ status: 'saved', picture }, picture.language),
    changeLanguage: setLanguage,
    cancelSending: () => sending.current?.abort(),
    forget: () => {
      lastChoice.current += 1;
      sending.current?.abort();
      setOwn(undefined);
    },
    send,
    prepare,
  };
}
