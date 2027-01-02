import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import * as sharpLoader from '@/common/utils/load-sharp';
import { PICTURE_SHAPE } from '@/modules/ingestion/domain/ports/picture-reader.port';

import { TmdbPictureReaderAdapter } from './tmdb-picture-reader.adapter';

const CONFIG = { apiUrl: 'http://tmdb', imageUrl: 'http://pictures/t/p', apiKey: 'key' };
const BACKDROP = { path: '/a.jpg', shape: PICTURE_SHAPE.BACKDROP };

async function drawFile(background: string): Promise<Buffer> {
  const sharp = await sharpLoader.loadSharp();
  return sharp({ create: { width: 300, height: 169, channels: 4, background } })
    .png()
    .toBuffer();
}

describe('TmdbPictureReaderAdapter', () => {
  const fetchMock = jest.spyOn(global, 'fetch');
  let reader: TmdbPictureReaderAdapter;

  const answerWith = (file: Buffer) =>
    fetchMock.mockResolvedValue(new Response(Uint8Array.from(file)));

  beforeEach(async () => {
    Logger.overrideLogger(false);
    fetchMock.mockReset();
    reader = new TmdbPictureReaderAdapter(CONFIG);
    await reader.onModuleInit();
  });

  afterAll(() => fetchMock.mockRestore());

  it('reads a small gray copy of a backdrop', async () => {
    answerWith(await drawFile('#ffffff'));

    const picture = await reader.read(BACKDROP);

    expect(fetchMock.mock.calls[0][0]).toBe('http://pictures/t/p/w300/a.jpg');
    expect(picture).toMatchObject({ width: 160, height: 90 });
    expect(picture?.luma).toHaveLength(160 * 90);
    expect(picture?.luma[0]).toBe(255);
  });

  it('reads a poster in its own size', async () => {
    answerWith(await drawFile('#000000'));

    const picture = await reader.read({ path: '/p.jpg', shape: PICTURE_SHAPE.POSTER });

    expect(fetchMock.mock.calls[0][0]).toBe('http://pictures/t/p/w185/p.jpg');
    expect(picture).toMatchObject({ width: 120, height: 180 });
  });

  it('has no picture when TMDB lost the file', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));

    await expect(reader.read(BACKDROP)).resolves.toBeNull();
  });

  it('has no picture when the file is not a picture', async () => {
    answerWith(Buffer.from('<html>'));

    await expect(reader.read(BACKDROP)).resolves.toBeNull();
  });

  it('fails when TMDB refuses the file, so the caller does not count it as lost', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

    await expect(reader.read(BACKDROP)).rejects.toMatchObject({
      code: ErrorCode.TMDB_API_ERROR,
    });
  });

  it('says that it cannot read pictures when sharp does not load', async () => {
    const load = jest.spyOn(sharpLoader, 'loadSharp').mockRejectedValue(new Error('no CPU'));
    const withoutSharp = new TmdbPictureReaderAdapter(CONFIG);

    await withoutSharp.onModuleInit();

    expect(withoutSharp.isAvailable()).toBe(false);
    expect(reader.isAvailable()).toBe(true);
    load.mockRestore();
  });
});
