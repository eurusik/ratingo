import { type GrayPicture } from '../picture-match';

export const PICTURE_SHAPE = { BACKDROP: 'backdrop', POSTER: 'poster' } as const;
export type PictureShape = (typeof PICTURE_SHAPE)[keyof typeof PICTURE_SHAPE];

export interface PictureToRead {
  path: string;
  shape: PictureShape;
}

export interface IPictureReaderPort {
  isAvailable(): boolean;
  read(picture: PictureToRead): Promise<GrayPicture | null>;
}

export const PICTURE_READER_PORT = Symbol('PICTURE_READER_PORT');
