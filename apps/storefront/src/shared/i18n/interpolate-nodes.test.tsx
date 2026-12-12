import { render, screen } from '@testing-library/react';
import { interpolateNodes } from './interpolate-nodes';

describe('interpolateNodes', () => {
  it('puts elements in place of placeholders and keeps unknown ones', () => {
    render(<p>{interpolateNodes('Open {link} or {other}', { link: <a href="/x">site</a> })}</p>);
    expect(screen.getByRole('link', { name: 'site' })).toBeInTheDocument();
    expect(screen.getByRole('paragraph')).toHaveTextContent('Open site or {other}');
  });

  it('gives a template that starts with a placeholder unique keys', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<p>{interpolateNodes('{count} робіт', { count: <b>13</b> })}</p>);

    expect(screen.getByRole('paragraph')).toHaveTextContent('13 робіт');
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
