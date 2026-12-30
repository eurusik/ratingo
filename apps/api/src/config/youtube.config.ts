import { registerAs } from '@nestjs/config';

export const YOUTUBE_DEFAULT_URL = 'https://www.youtube.com';

export default registerAs('youtube', () => ({
  url: process.env.YOUTUBE_URL || YOUTUBE_DEFAULT_URL,
}));
