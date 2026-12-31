import type { OwnImageFile } from '@/modules/fixes/domain/entities/own-image-file.entity';
import type { IImageStorePort } from '@/modules/fixes/domain/ports/image-store.port';

import { OwnImagesService } from './own-images.service';

const BACKDROP = `b${'0a'.repeat(16)}.jpg`;

function serviceWith(storedSizes: readonly string[]): OwnImagesService {
  const store: IImageStorePort = {
    isEnabled: true,
    read: ({ size }: OwnImageFile) =>
      Promise.resolve(storedSizes.includes(size) ? Buffer.from(size) : null),
    put: jest.fn(),
    remove: jest.fn(),
  };
  return new OwnImagesService(store);
}

describe('OwnImagesService', () => {
  it('sends the asked size', async () => {
    const service = serviceWith(['w1920', 'original']);

    expect(await service.read('w1920', BACKDROP)).toEqual(Buffer.from('w1920'));
  });

  it('sends the largest file for a backdrop uploaded before the wide size appeared', async () => {
    const service = serviceWith(['w1280', 'original']);

    expect(await service.read('w1920', BACKDROP)).toEqual(Buffer.from('original'));
  });

  it.each([
    ['w1280', BACKDROP],
    ['w100', BACKDROP],
    ['w1920', 'b.jpg'],
  ])('finds nothing for %s of %s', async (size, name) => {
    expect(await serviceWith(['original']).read(size, name)).toBeNull();
  });
});
