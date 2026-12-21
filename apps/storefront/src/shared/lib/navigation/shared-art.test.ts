import {
  nameArtLinkingTo,
  nameArtOfLink,
  pendingArtImageFor,
  pendingTitleFor,
  rememberArrivingTitle,
} from './shared-art';

function renderCardLink(href: string, imageUrl: string): HTMLAnchorElement {
  document.body.innerHTML = `
    <div data-shared-art-scope>
      <span data-shared-art><img alt="" /></span>
      <a href="${href}">Title</a>
    </div>
  `;
  const image = document.querySelector('img');
  Object.defineProperty(image, 'currentSrc', { value: imageUrl });
  return document.querySelector('a') as HTMLAnchorElement;
}

describe('pendingArtImageFor', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('hands the clicked poster to the page the link opens', () => {
    nameArtOfLink(renderCardLink('/movies/a', 'https://img.test/a.jpg'));

    expect(pendingArtImageFor('/movies/a')).toBe('https://img.test/a.jpg');
  });

  it('hands the poster over when the link carries a query', () => {
    nameArtOfLink(renderCardLink('/shows/a?season=2', 'https://img.test/a.jpg'));

    expect(pendingArtImageFor('/shows/a')).toBe('https://img.test/a.jpg');
  });

  it('keeps a stale poster away from a page opened another way', () => {
    nameArtOfLink(renderCardLink('/movies/a', 'https://img.test/a.jpg'));

    expect(pendingArtImageFor('/shows/b')).toBeNull();
  });
});

describe('pendingTitleFor', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('hands the clicked title to the page the link opens', () => {
    nameArtOfLink(renderCardLink('/movies/a', 'https://img.test/a.jpg'), '  Шрек ');

    expect(pendingTitleFor('/movies/a')).toEqual({ title: 'Шрек' });
    expect(pendingTitleFor('/shows/b')).toBeNull();
  });

  it('keeps the title when the card has no poster', () => {
    document.body.innerHTML = '<a href="/shows/a">A</a>';

    nameArtOfLink(document.querySelector('a') as HTMLAnchorElement, 'Король Талси');

    expect(pendingTitleFor('/shows/a')).toEqual({ title: 'Король Талси' });
    expect(pendingArtImageFor('/shows/a')).toBeNull();
  });

  it('takes a title opened without a card, such as from search', () => {
    rememberArrivingTitle('/shows/a', { title: ' Зрадники ', originalTitle: null });

    expect(pendingTitleFor('/shows/a')).toEqual({ title: 'Зрадники', originalTitle: null });
    expect(pendingArtImageFor('/shows/a')).toBeNull();
  });

  it('forgets the previous title when a link without one is clicked', () => {
    nameArtOfLink(renderCardLink('/movies/a', 'https://img.test/a.jpg'), 'Шрек');
    nameArtOfLink(renderCardLink('/movies/a', 'https://img.test/a.jpg'));

    expect(pendingTitleFor('/movies/a')).toBeNull();
  });
});

describe('person art', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('hands the avatar inside a person link to the person page', () => {
    document.body.innerHTML = `
      <a href="/people/1-judy"><span data-shared-art="person"><img alt="" /></span>Judy</a>
    `;
    const image = document.querySelector('img');
    Object.defineProperty(image, 'currentSrc', { value: 'https://img.test/judy.jpg' });

    const art = nameArtOfLink(document.querySelector('a') as HTMLAnchorElement);

    expect(art).toHaveAttribute('data-shared-art', 'person');
    expect(art).toHaveAttribute('data-shared-art-active');
    expect(pendingArtImageFor('/people/1-judy')).toBe('https://img.test/judy.jpg');
  });
});

describe('nameArtLinkingTo', () => {
  beforeEach(() => {
    jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 40,
      height: 60,
      top: 100,
      bottom: 160,
      left: 10,
      right: 50,
    } as DOMRect);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('finds the poster of a link that opened the page with a query', () => {
    document.body.innerHTML = `
      <a href="/shows/a?season=2"><span data-shared-art><img alt="" /></span>A</a>
    `;

    expect(nameArtLinkingTo('/shows/a')).toHaveAttribute('data-shared-art-active');
  });

  it('leaves a page whose path only starts the same way', () => {
    document.body.innerHTML = `
      <a href="/shows/ab"><span data-shared-art><img alt="" /></span>AB</a>
    `;

    expect(nameArtLinkingTo('/shows/a')).toBeNull();
  });
});
