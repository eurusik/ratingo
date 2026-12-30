export interface FoundVideo {
  name: string;
}

export interface IVideoLookupPort {
  findVideo(key: string): Promise<FoundVideo | null>;
}

export const VIDEO_LOOKUP_PORT = Symbol('VIDEO_LOOKUP_PORT');
